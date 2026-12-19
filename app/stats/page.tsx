"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, Check, ChevronDown, Copy, RotateCw, Search, X } from "lucide-react";
import { type Event } from "nostr-tools";
import { createPool } from "@/lib/relay-client";
import {
  ANALYTICS_KIND, DAY_MS, buildProviders, completedRange,
  dayKey, parseStatsEvent, reportWins, sanitizeStatsProviders, selectStats,
  type StatsDay, type StatsGrouping, type StatsProvider, type StatsReport, type WindowKey,
} from "@/lib/stats-reports";
import {
  PROVIDER_ANNOUNCEMENT_KIND, applyProviderLabels, providerLabelsFromAnnouncements,
  sanitizeProviderLabels,
} from "@/lib/provider-identity";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { SiteShell } from "@/components/layout/site-shell";
import { Mark } from "@/components/layout/Mark";
import { pulse } from "@/components/layout/Band";
import { companyIn } from "@/components/stats/model-company-icon";
import { providerShortId } from "@/components/stats/stats-chart-domain";
import { getDefaultRelays } from "@/lib/nostr";
import { fetchListData } from "@/lib/api/price-sources";
import { UsageChart, count, share } from "./usage-chart";
import { usageKey } from "@/lib/usage-count";
import "@/components/layout/pages.css";
import "./stats.css";

type RelayState = "connecting" | "active" | "done" | "no-data" | "timeout" | "error";
type ProviderTimeline = StatsProvider;
type RelayStatus = { url: string; state: RelayState };
type StatsQueryData = {
  timelines: ProviderTimeline[];
  relayStatuses: Record<string, RelayStatus>;
  emptyMessage: string | null;
  historyIncomplete: boolean;
  refreshedAt: number | null;
};
type CachedCoord = { lastObservedAtMs: number; report: StatsReport };
type StatsFetchData = { relayStatuses: Record<string, RelayStatus>; coords: Record<string, CachedCoord>; historyIncomplete: boolean };
/** Public key to display label, joined from the kind 38421 announcements. */
type ProviderLabels = Record<string, string>;

// relay.ditto.pub accepts 4 MB events, so it holds provider reports that the
// 128 KiB relays reject outright. Stats only, other features do not need it.
const configuredRelays = process.env.NEXT_PUBLIC_STATS_RELAYS?.split(",").map((url) => url.trim()).filter((url) => {
  try { return ["ws:", "wss:"].includes(new URL(url).protocol); } catch { return false; }
});
const RELAYS = Array.from(
  new Set(configuredRelays?.length ? configuredRelays : [
    ...getDefaultRelays(),
    "wss://relay.routstr.com",
    "wss://nos.lol",
    "wss://relay.ditto.pub",
  ]),
);

const STATS_CACHE_KEY = "stats_snapshots_cache_v3";
const LEGACY_STATS_CACHE_KEY = "stats_snapshots_cache_v2";
const PROVIDER_LABELS_CACHE_KEY = "stats_provider_labels_v1";
const STATS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const STATS_QUERY_KEY = ["stats-snapshots"] as const;
const STATS_REFETCH_MS = 15 * 60_000;
const STATS_EMPTY_RETRY_MS = 60_000;


function normalizeRelayUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const pathname = parsed.pathname.replace(/\/+$/, "");
    return `${parsed.protocol}//${parsed.host}${pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return url.replace(/\/+$/, "");
  }
}

const RELAY_STATE_META: Record<
  RelayState,
  { label: string; answered: boolean }
> = {
  connecting: { label: "connecting", answered: false },
  active: { label: "receiving", answered: true },
  done: { label: "received", answered: true },
  "no-data": { label: "no reports", answered: false },
  timeout: { label: "timed out", answered: false },
  error: { label: "failed", answered: false },
};

function createInitialRelayStatuses(): Record<string, RelayStatus> {
  const next: Record<string, RelayStatus> = {};
  for (const relay of RELAYS) {
    const key = normalizeRelayUrl(relay);
    next[key] = {
      url: relay,
      state: "connecting",
    };
  }
  return next;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatUpdatedAt(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  });
}

function mergeCachedCoords(
  current: Record<string, CachedCoord>, incoming: Record<string, CachedCoord>,
): Record<string, CachedCoord> {
  const merged = { ...current };
  for (const [key, candidate] of Object.entries(incoming)) {
    const existing = merged[key];
    merged[key] = !existing ? candidate : {
      report: reportWins(candidate.report, existing.report) ? candidate.report : existing.report,
      lastObservedAtMs: Math.max(candidate.lastObservedAtMs, existing.lastObservedAtMs),
    };
  }
  return merged;
}

function retainFreshCachedCoords(coords: Record<string, CachedCoord>, now = Date.now()) {
  return Object.fromEntries(Object.entries(coords).filter(([, coord]) => coord.lastObservedAtMs >= now - STATS_CACHE_TTL_MS));
}

async function readStatsCache(checked: Record<string, CachedCoord> = {}): Promise<Record<string, CachedCoord>> {
  if (typeof window === "undefined") return {};
  try {
    const raw = JSON.parse(window.localStorage.getItem(STATS_CACHE_KEY) ?? "null");
    if (!isRecord(raw) || !isRecord(raw.coords)) return {};
    const coords: Record<string, CachedCoord> = {};
    const scheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
    let slice = Date.now();
    for (const [key, value] of Object.entries(raw.coords)) {
      if (!isRecord(value) || typeof value.lastObservedAtMs !== "number" ||
          value.lastObservedAtMs < Date.now() - STATS_CACHE_TTL_MS || value.lastObservedAtMs > Date.now()) continue;
      // The merge under the browser lock may see other tabs' updates. Only
      // reuse a report from this refresh if the entire saved event matches.
      const known = checked[key]?.report;
      const report = known && JSON.stringify(known.event) === JSON.stringify(value.event)
        ? known : await parseStatsEvent(value.event);
      if (report?.coordinate === key) coords[key] = { report, lastObservedAtMs: value.lastObservedAtMs };
      // Signature checks are synchronous. Give input and paint a turn on long histories.
      if (Date.now() - slice >= 12) {
        await (scheduler?.yield?.() ?? new Promise((resolve) => setTimeout(resolve, 0)));
        slice = Date.now();
      }
    }
    return coords;
  } catch { return {}; }
}

async function updateStatsCache(coords: Record<string, CachedCoord>): Promise<Record<string, CachedCoord>> {
  if (typeof window === "undefined") return coords;
  const persist = async () => {
    const merged = retainFreshCachedCoords(mergeCachedCoords(await readStatsCache(coords), coords));
    try {
      window.localStorage.setItem(STATS_CACHE_KEY, JSON.stringify({ coords: Object.fromEntries(
        Object.entries(merged).map(([key, value]) => [key, { lastObservedAtMs: value.lastObservedAtMs, event: value.report.event }]),
      ) }));
      window.localStorage.removeItem(LEGACY_STATS_CACHE_KEY);
    } catch { /* Relay data remains usable when browser storage is full. */ }
    return merged;
  };
  try { return await window.navigator.locks.request(STATS_CACHE_KEY, persist); }
  catch { return persist(); }
}

/**
 * Display labels come from the kind 38421 announcement, read as one bounded
 * query per refresh. It is independent of the report walk below: a report hands
 * the page only its signed node id, which is usually the public key prefix, so
 * the name and the advertised host only exist in the announcement. The walk
 * keeps paginating on its own and does not wait for this, and a relay that
 * fails here costs labels, never numbers.
 *
 * This never rejects, not even on abort: it can outlive the report walk that
 * started it, and a rejected promise nobody is left awaiting would surface as an
 * unhandled rejection over a purely cosmetic read.
 */
async function fetchProviderLabels(): Promise<ProviderLabels> {
  const pool = createPool();
  try {
    const events = await pool.querySync(
      RELAYS, { kinds: [PROVIDER_ANNOUNCEMENT_KIND], limit: 200 }, { maxWait: 8000 },
    );
    return providerLabelsFromAnnouncements(events);
  } catch { return {}; }
  finally { pool.close(RELAYS); }
}

/** Announcement labels are cached small and unsigned on read, so re-validate them. */
function readProviderLabelsCache(): ProviderLabels {
  if (typeof window === "undefined") return {};
  try { return sanitizeProviderLabels(JSON.parse(window.localStorage.getItem(PROVIDER_LABELS_CACHE_KEY) ?? "null")); }
  catch { return {}; }
}

function writeProviderLabelsCache(labels: ProviderLabels) {
  if (typeof window === "undefined" || Object.keys(labels).length === 0) return;
  try { window.localStorage.setItem(PROVIDER_LABELS_CACHE_KEY, JSON.stringify(labels)); }
  catch { /* Relay data remains usable when browser storage is full. */ }
}

function buildTimelinesFromCoords(coords: CachedCoord[], labels: ProviderLabels = {}): ProviderTimeline[] {
  return applyProviderLabels(buildProviders(coords.map((coord) => coord.report)), labels);
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function createAbortError(): Error {
  if (typeof DOMException === "function") {
    return new DOMException("Query cancelled", "AbortError");
  }
  const error = new Error("Query cancelled");
  error.name = "AbortError";
  return error;
}

async function fetchStatsSnapshots(
  seedCoords: Record<string, CachedCoord>,
  signal?: AbortSignal,
  onProgress?: (data: StatsFetchData) => void,
): Promise<StatsFetchData> {
  if (signal?.aborted) throw createAbortError();
  const pool = createPool();
  const coords = { ...seedCoords };
  const relayStatuses = createInitialRelayStatuses();
  const seen = new Set<string>();
  let historyIncomplete = false;
  let preview: ReturnType<typeof setTimeout> | undefined;
  // Give slow pages a chance to paint, without rebuilding the whole chart
  // on every receipt or waiting for a relay to finish a page.
  const schedulePreview = () => {
    if (!onProgress || preview !== undefined) return;
    preview = setTimeout(() => {
      preview = undefined;
      if (!signal?.aborted) onProgress({ coords: { ...coords }, relayStatuses: { ...relayStatuses }, historyIncomplete });
    }, 250);
  };
  const now = Math.floor(Date.now() / 1000);
  const oldest = Math.floor(completedRange("365d").start / 1000) - 7 * DAY_MS / 1000;
  type Page = { count: number; fresh: number; oldest: number; failure?: "error" | "timeout" };
  const fetchPage = (url: string, until: number, known: Set<string>) => new Promise<Page>((resolve, reject) => {
    const key = normalizeRelayUrl(url);
    const page: Page = { count: 0, fresh: 0, oldest: until };
    const parsing: Promise<void>[] = [];
    let finished = false;
    const finish = async (failure?: Page["failure"]) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      clearTimeout(cap);
      signal?.removeEventListener("abort", abort);
      subscription.close();
      await Promise.all(parsing);
      if (signal?.aborted) reject(createAbortError());
      else resolve({ ...page, failure });
    };
    const abort = () => { void finish(); };
    signal?.addEventListener("abort", abort, { once: true });
    const timeout = () => { void finish("timeout"); };
    // 7s of silence ends a page; a relay still sending gets up to 30s.
    let timer = setTimeout(timeout, 7000);
    const cap = setTimeout(timeout, 30_000);
    const subscription = pool.subscribeMany([url], { kinds: [ANALYTICS_KIND], since: oldest, until, limit: 1000 }, {
      // Our deadline must run before the SDK synthesizes EOSE on its own timeout.
      maxWait: 31_000,
      receivedEvent(_relay, id) {
        if (finished) return;
        clearTimeout(timer);
        timer = setTimeout(timeout, 7000);
        page.count++;
        if (!known.has(id)) page.fresh++;
        known.add(id);
        relayStatuses[key] = { url, state: "active" };
      },
      onevent(event: Event) {
        if (finished) return;
        page.oldest = Math.min(page.oldest, event.created_at);
        if (seen.has(event.id)) return;
        seen.add(event.id);
        parsing.push(parseStatsEvent(event).then((report) => {
          if (!report) return;
          const candidate = { report, lastObservedAtMs: Date.now() };
          const current = coords[report.coordinate];
          if (current && !reportWins(report, current.report)) {
            coords[report.coordinate] = { ...current, lastObservedAtMs: candidate.lastObservedAtMs };
          } else {
            coords[report.coordinate] = candidate;
            schedulePreview();
          }
        }));
      },
      oneose() {
        // Defer completion so callbacks can finish processing this response.
        void Promise.resolve().then(() => finish());
      },
      onclose(reasons) {
        const reason = reasons[0];
        if (reason && !reason.includes("closed by caller")) void finish(/timeout|timed out/i.test(reason) ? "timeout" : "error");
      },
    });
  });
  // A relay may return fewer reports than the limit asks for, so a short page
  // proves nothing. Walk back from the oldest report seen, keeping its second.
  const walkRelay = async (url: string) => {
    const key = normalizeRelayUrl(url);
    const known = new Set<string>();
    let until = now;
    let largest = 0;
    let steppedPastTies = false;
    for (let pages = 0; until >= oldest; pages++) {
      const page = pages < 50 ? await fetchPage(url, until, known) : null;
      if (!page || page.failure) {
        historyIncomplete = true;
        if (page?.failure) relayStatuses[key] = { url, state: page.failure };
        break;
      }
      // Older reports after a page that only repeated one second mean that page
      // was cut short, so more reports from that second may exist.
      if (steppedPastTies && page.count > 0) historyIncomplete = true;
      if (page.count === 0) break;
      steppedPastTies = page.fresh === 0;
      if (page.fresh > 0) {
        largest = Math.max(largest, page.count);
        until = page.oldest;
        continue;
      }
      // Nothing older may exist to reveal the cut, so a repeat as large as any
      // earlier page is already suspect.
      if (page.count > 1 && page.count >= largest) historyIncomplete = true;
      until -= 1;
    }
    const state = relayStatuses[key].state;
    if (state === "active" || state === "connecting") relayStatuses[key] = { url, state: state === "active" ? "done" : "no-data" };
  };
  try {
    await Promise.all(Object.values(relayStatuses).map((relay) => walkRelay(relay.url)));
    return { coords, relayStatuses, historyIncomplete };
  } finally {
    clearTimeout(preview);
    pool.close(RELAYS);
  }
}

function queryDataFromFetch(
  data: StatsFetchData, labels: ProviderLabels, refreshedAt: number | null,
): StatsQueryData {
  const timelines = buildTimelinesFromCoords(Object.values(data.coords), labels);
  const delivered = Object.values(data.relayStatuses).some((relay) => relay.state === "active" || relay.state === "done");
  return { timelines, relayStatuses: data.relayStatuses, historyIncomplete: data.historyIncomplete, refreshedAt,
    emptyMessage: timelines.length ? null : delivered ? "No supported analytics reports found yet." : "No relay returned analytics stats. Retrying shortly." };
}

async function fetchStatsSnapshotsWithFallback(
  signal?: AbortSignal,
  onProgress?: (data: StatsQueryData) => void,
): Promise<StatsQueryData> {
  const cachedCoords = await readStatsCache();
  // Labels are read in parallel with the report walk so the extra kind costs
  // one bounded query instead of another round of pagination. Cached names are
  // the floor: a relay that answers nothing this round must not downgrade a
  // named provider back to its node id.
  const cachedLabels = readProviderLabelsCache();
  if (Object.keys(cachedCoords).length) onProgress?.(queryDataFromFetch({ coords: cachedCoords, relayStatuses: createInitialRelayStatuses(), historyIncomplete: false }, cachedLabels, null));
  try {
    const publish = onProgress && ((data: StatsFetchData) => onProgress(queryDataFromFetch(data, cachedLabels, null)));
    const reports = fetchStatsSnapshots(cachedCoords, signal, publish);
    const labelsPromise = fetchProviderLabels();
    const live = await reports;
    if (signal?.aborted) throw createAbortError();
    // A label query can outlive an otherwise complete report walk.
    if (Object.keys(live.coords).length) publish?.(live);
    const [coords, announcements] = await Promise.all([updateStatsCache(live.coords), labelsPromise]);
    const labels = { ...cachedLabels, ...announcements };
    writeProviderLabelsCache(labels);
    return queryDataFromFetch({ ...live, coords }, labels, Date.now());
  } catch (error) {
    if (isAbortError(error)) throw error;
    // Cached reports keep their labels when the network half-fails.
    if (Object.keys(cachedCoords).length) return queryDataFromFetch({ coords: cachedCoords, relayStatuses: createInitialRelayStatuses(), historyIncomplete: true }, cachedLabels, null);
    throw error;
  }
}

type Mode = "requests" | "sats" | "tokens";
type Split = "models" | "makers" | "open";
const KINDS = { open: "Open models", closed: "Closed models", unknown: "Not known" } as const;
/** One row of a list: what it adds up to, and its value in each bar of the chart. */
type Totals = Record<Mode, number>;
type Row = Totals & { bars: number[][] };

const WINDOWS: { id: WindowKey; label: string }[] = [
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "90d", label: "90 days" },
  { id: "365d", label: "1 year" },
];
const MODES: { id: Mode; label: string; unit: string }[] = [
  { id: "requests", label: "Requests", unit: "requests" },
  { id: "sats", label: "Sats paid", unit: "sats" },
  { id: "tokens", label: "Tokens", unit: "tokens" },
];
const AT: Record<Mode, number> = { requests: 0, sats: 1, tokens: 2 };
/* The four largest parts of the chart each keep a colour of their own; the rest is one grey.
   These four stay apart for colour-blind readers too, and none is gold, which means sats here. */
const COLOURS = ["var(--st-blue)", "var(--st-teal)", "var(--st-violet)", "var(--st-orange)"];
const REST = "color-mix(in srgb, var(--foreground) 22%, transparent)";
const DIM = "color-mix(in srgb, var(--foreground) 13%, transparent)";
const PARTS = 4;
const PAGE_SIZE = 10;
const empty = (bars: number): Row => ({ requests: 0, sats: 0, tokens: 0, bars: Array.from({ length: bars }, () => [0, 0, 0]) });

/**
 * One name for a model on this page, however a node spells it. The reports name the same model
 * with a dash for the dot ("claude-opus-5-5") and with the date of a pinned release at the end
 * ("-20260921", "-1017"); here, where only use is counted, those are one row. Names that mean
 * another product ("-flash", "tinfoil-") are left alone.
 */
const family = (model: string) =>
  model
    .replace(/-20\d{2}-?(0[1-9]|1[0-2])-?(0[1-9]|[12]\d|3[01])$/, "")
    .replace(/-(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/, "")
    .replace(/(\d)-(\d)(?![\da-z.])/g, "$1.$2");

/** What the bars add up to, and the same split by model or by maker. */
function tally(metrics: StatsDay[], split: Split, open?: Map<string, boolean>) {
  const rows = new Map<string, Row>();
  // whose mark stands before a row: found from the model's name, and kept for the maker's row too
  const marks = new Map<string, ReturnType<typeof companyIn>>();
  const totals = empty(metrics.length);
  const companies = new Map<string, ReturnType<typeof companyIn>>();
  metrics.forEach((bar, index) => {
    const whole = [bar.total_successful, bar.total_revenue_msats / 1000, bar.total_tokens];
    totals.requests += whole[0];
    totals.sats += whole[1];
    totals.tokens += whole[2];
    totals.bars[index] = whole;
    const names = Array.from(new Set([...Object.keys(bar.model_counts ?? {}), ...Object.keys(bar.model_revenue_msats ?? {}), ...Object.keys(bar.model_tokens ?? {})]));
    const named = [0, 0, 0];
    for (const name of names) {
      const model = family(usageKey(name));
      if (!model || model === "unknown") continue;
      const known = open?.get(model);
      if (!companies.has(model)) companies.set(model, companyIn(model));
      const company = companies.get(model);
      const key = split === "models" ? model
        : split === "makers" ? (company?.name ?? "Other makers")
        : known === undefined ? KINDS.unknown : known ? KINDS.open : KINDS.closed;
      const row = rows.get(key) ?? empty(metrics.length);
      const values = [bar.model_counts?.[name] ?? 0, (bar.model_revenue_msats?.[name] ?? 0) / 1000, bar.model_tokens?.[name] ?? 0];
      row.requests += values[0];
      row.sats += values[1];
      row.tokens += values[2];
      values.forEach((value, at) => {
        row.bars[index][at] += value;
        named[at] += value;
      });
      rows.set(key, row);
      if (split !== "open") marks.set(key, company);
    }
    // open or closed is said of all use: what names no model is not known, so the parts add up to the day
    const rest = whole.map((value, at) => Math.max(0, value - named[at]));
    if (split === "open" && rest.some((value) => value > 0)) {
      const row = rows.get(KINDS.unknown) ?? empty(metrics.length);
      row.requests += rest[0];
      row.sats += rest[1];
      row.tokens += rest[2];
      rest.forEach((value, at) => (row.bars[index][at] += value));
      rows.set(KINDS.unknown, row);
    }
  });
  return { rows, totals, marks };
}

const SPLITS = [
  { id: "models", label: "Models", single: "Model" },
  { id: "makers", label: "Makers", single: "Maker" },
  { id: "open", label: "Weights", single: "Weights" },
] as const;
const stamp = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

type View = { period: WindowKey; show: Mode; by: Split; node: string | null; part: string | null };
const defaults: View = { period: "30d", show: "sats", by: "models", node: null, part: null };

function useStatsView() {
  const [view, setView] = useState(defaults);
  useEffect(() => {
    const read = () => {
      const params = new URLSearchParams(window.location.search);
      setView({
        period: WINDOWS.find((item) => item.id === params.get("period"))?.id ?? defaults.period,
        show: MODES.find((item) => item.id === params.get("show"))?.id ?? defaults.show,
        by: SPLITS.find((item) => item.id === params.get("by"))?.id ?? defaults.by,
        node: params.get("node") || null,
        part: params.get("part") || null,
      });
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  const change = (patch: Partial<View>) => {
    const next = { ...view, ...patch };
    const url = new URL(window.location.href);
    for (const key of Object.keys(defaults) as (keyof View)[]) {
      const value = next[key];
      if (value && value !== defaults[key]) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    window.history.replaceState(window.history.state, "", url);
    setView(next);
    pulse();
  };
  return { view, change };
}

function CopyView() {
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(""), 2500);
    return () => clearTimeout(timer);
  }, [status]);
  return (
    <button type="button" className="st-copy" data-idle={!status || undefined} aria-label="Copy link to this view" title="Copy link to this view"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(window.location.href);
          setStatus("Copied");
        } catch { setStatus("Copy the address from your browser"); }
      }}>
      {status === "Copied" ? <Check size={16} /> : <Copy size={16} />}
      <span role="status">{status || "Copy link"}</span>
    </button>
  );
}

type Ranking = { id: string; label: string; values: Totals; mark?: ReturnType<typeof companyIn>; color?: string };

function Rankings({ groups, nodes, groupTotal, split, mode, selected, nodeId, change }: {
  groups: Ranking[];
  groupTotal: number;
  nodes: Ranking[];
  split: Split;
  mode: Mode;
  selected: string | null;
  nodeId: string | null;
  change: (patch: Partial<View>) => void;
}) {
  const [byNode, setByNode] = useState(false);
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const group = SPLITS.find(({ id }) => id === split)!;
  const rows = byNode ? nodes : groups;
  const term = search.trim().toLowerCase();
  const filtered = rows.filter(({ label }) => label.toLowerCase().includes(term));
  const name = byNode ? "Node" : group.single;
  const heading = byNode ? "Nodes" : group.label;
  const select = (id: string) => {
    if (byNode) change({ node: nodeId === id ? null : id, part: null });
    else change({ part: selected === id ? null : id });
    const overview = document.getElementById("st-overview");
    overview?.focus({ preventScroll: true });
    overview?.scrollIntoView({ block: "start" });
  };
  const total = byNode ? nodes.reduce((sum, row) => sum + row.values[mode], 0) : groupTotal;
  const more = filtered.length - limit;
  return (
    <section className="st-rank" aria-label="Rankings">
      <div className="st-rank-head">
        <div role="group" aria-label="Rank by">
          {[group.label, "Nodes"].map((label) => (
            <button key={label} type="button" aria-pressed={heading === label} onClick={() => {
              setByNode(label === "Nodes"); setSearch(""); setLimit(PAGE_SIZE);
            }}>{label} <span>{label === "Nodes" ? nodes.length : groups.length}</span></button>
          ))}
        </div>
        <label className="st-search">
          <Search aria-hidden size={16} />
          <input type="search" aria-label={`Search ${heading.toLowerCase()}`} placeholder={`Search ${heading.toLowerCase()}`}
            value={search} onChange={(e) => { setSearch(e.target.value); setLimit(PAGE_SIZE); }} />
        </label>
      </div>
      <div className="st-grid st-columns">
        <span>{name}{byNode && nodeId ? " · full network" : ""}</span>
        {MODES.map(({ id, label }) => (
          <button type="button" key={id} aria-pressed={mode === id} onClick={() => change({ show: id })}>
            {mode === id && <ArrowDown size={13} />}{label}
          </button>
        ))}
        <span>Share</span>
      </div>
      {filtered.slice(0, limit).map(({ id, label, values, mark, color }) => (
        <button className="st-row st-grid" key={id} type="button" aria-pressed={(byNode ? nodeId : selected) === id}
          onClick={() => select(id)} title={byNode ? "Filter the chart by this node" : "Highlight this row in the chart"}>
          <span className="st-name">
            {!byNode && split !== "open" && <Mark company={mark} />}
            <span>{label}</span>
          </span>
          {MODES.map(({ id: metric, unit }) => (
            <span key={metric} data-by={mode === metric || undefined} title={values[metric].toLocaleString("en-US")}>
              {count(values[metric])}<span className="sr-only"> {unit}</span>
            </span>
          ))}
          <span className="st-share">
            <span><i style={{ width: total > 0 ? Math.min(100, 100 * values[mode] / total) + "%" : "0%", background: color }} /></span>
            <b>{share(values[mode], total)}</b>
          </span>
        </button>
      ))}
      {!filtered.length && <p className="st-message" role="status">{term ? "No matches for this search." : "No breakdown was reported."}</p>}
      <div className="st-more">
        <span>{Math.min(limit, filtered.length)} of {filtered.length} {heading.toLowerCase()}</span>
        {more > 0 && <button type="button" onClick={() => setLimit(limit + PAGE_SIZE)}>Show {Math.min(PAGE_SIZE, more)} more</button>}
        {limit > PAGE_SIZE && <button type="button" onClick={() => setLimit(PAGE_SIZE)}>Show fewer</button>}
      </div>
    </section>
  );
}

function StatsPageContent() {
  const { view, change } = useStatsView();
  const { period: selectedWindow, show: mode, by: split, node: nodeId, part: lit } = view;
  const queryClient = useQueryClient();
  const emptyTimelines = useMemo<ProviderTimeline[]>(() => [], []);
  const { data, error: queryError, isPending, isFetching, refetch } = useQuery({
    queryKey: STATS_QUERY_KEY,
    // A refresh keeps the last checked result on screen, not unchecked progress.
    queryFn: ({ signal }) => fetchStatsSnapshotsWithFallback(signal, queryClient.getQueryData(STATS_QUERY_KEY)
      ? undefined : (progress) => { queryClient.setQueryData(STATS_QUERY_KEY, progress); }),
    placeholderData: (previousData) => previousData,
    gcTime: STATS_CACHE_TTL_MS,
    refetchInterval: (query) => ((query.state.data?.timelines?.length ?? 0) > 0 ? STATS_REFETCH_MS : STATS_EMPTY_RETRY_MS),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
  });
  const timelines = data?.timelines ?? emptyTimelines;
  const loading = isPending && !data;
  const error = timelines.length > 0 ? null
    : (data?.emptyMessage ?? (loading ? null : queryError instanceof Error ? queryError.message : queryError ? "Unable to load analytics snapshots." : null));

  const coverage = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const outside = ({ target }: PointerEvent | FocusEvent) => {
      const panel = coverage.current;
      if (panel?.open && target instanceof Node && !panel.contains(target)) panel.open = false;
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, []);

  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    setToday(dayKey(Date.now()));
    const timer = window.setInterval(() => setToday(dayKey(Date.now())), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const range = useMemo(() => completedRange(selectedWindow, today ? Date.parse(`${today}T00:00:00Z`) : 0), [selectedWindow, today]);
  const grouping: StatsGrouping = selectedWindow === "365d" ? "weekly" : "daily";
  // Reports are signed but self-reported. Drop staging hosts, known test signers
  // and provider-days whose revenue is orders of magnitude off the window
  // median before anything is counted, so totals and shares agree.
  const { providers: visible, sanity } = useMemo(() => sanitizeStatsProviders(timelines, range), [timelines, range]);

  // A node's name comes with its report: the loader joins it from the node's announcement.
  // Two nodes can carry the same name, so those rows also show the start of their key.
  const nameOf = useMemo(() => new Map(visible.map((provider) => [provider.providerId, provider.providerLabel])), [visible]);
  const sameName = useMemo(() => {
    const seen = new Map<string, number>();
    for (const provider of visible) seen.set(provider.providerLabel, (seen.get(provider.providerLabel) ?? 0) + 1);
    return new Set(Array.from(seen.entries()).filter(([, count]) => count > 1).map(([label]) => label));
  }, [visible]);

  const node = nodeId ? (visible.find((provider) => provider.providerId === nodeId) ?? null) : null;
  const all = useMemo(() => selectStats(visible, range, grouping), [visible, range, grouping]);
  const mine = useMemo(() => (node ? selectStats([node], range, grouping) : null), [node, range, grouping]);
  const selection = mine ?? all;
  // Only the weights view needs the external model list.
  const weights = useQuery({
    queryKey: ["stats-weights"],
    enabled: split === "open",
    staleTime: STATS_REFETCH_MS,
    queryFn: async () => {
      const list = await fetchListData();
      const byName = new Map<string, boolean>();
      list.open.forEach((isOpen, id) => {
        const name = family(usageKey(id));
        byName.set(name, byName.get(name) || isOpen);
      });
      return byName;
    },
  });
  const { rows, totals, marks } = useMemo(() => tally(selection.metrics, split, weights.data), [selection.metrics, split, weights.data]);
  const at = AT[mode];
  const metric = MODES.find(({ id }) => id === mode)!;
  const ranked = Array.from(rows.entries()).sort(([a, left], [b, right]) => right[mode] - left[mode] || a.localeCompare(b));
  const nodes = Array.from(all.providerTotals, ([id, total]) => {
    const name = nameOf.get(id) ?? providerShortId(id);
    return {
      id, label: sameName.has(name) ? name + " · " + providerShortId(id) : name,
      values: { requests: total.requests, sats: total.msats / 1000, tokens: total.tokens },
    };
  }).sort((a, b) => b.values[mode] - a.values[mode] || a.label.localeCompare(b.label));

  const selected = lit && rows.has(lit) ? lit : null;
  const groups = ranked.map(([id, values], index) => ({
    id, label: id, values, mark: marks.get(id), color: COLOURS[index] ?? REST,
  }));
  const heights = totals.bars.map((bar) => bar[at]);
  const series = (selected ? groups.filter(({ id }) => id === selected) : groups.slice(0, PARTS))
    .map(({ id, values, color }) => ({
      name: id, total: values[mode], color: selected && color === REST ? "var(--gold)" : color,
      values: values.bars.map((bar) => bar[at]), rest: false,
    }));
  if (selected || split !== "open") {
    const rest = heights.map((v, i) => Math.max(0, v - series.reduce((sum, part) => sum + part.values[i], 0)));
    if (rest.some((v) => v > 0.00001)) series.push({
      name: selected ? "Everything else" : "Other " + split, color: selected ? DIM : REST, values: rest,
      total: rest.reduce((sum, v) => sum + v, 0), rest: true,
    });
  }
  // Yesterday on its own, whatever the period. The chart's lighter last bar says while it is still filling in.
  const lastDay = useMemo(() => selectStats(node ? [node] : visible,
    completedRange("1d", today ? Date.parse(`${today}T00:00:00Z`) : 0), "daily"), [node, visible, today]);
  const day = lastDay.metrics[0];
  const yesterday = lastDay.hasData ? { requests: day.total_successful, sats: day.total_revenue_msats / 1000, tokens: day.total_tokens } : null;
  const relays = Object.values(data?.relayStatuses ?? {});
  const partial = selection.reportedProviderDays < selection.expectedProviderDays || selection.completeProviderDays < selection.reportedProviderDays;
  const status = isFetching ? (data ? "Updating reports" : "Fetching reports")
    : queryError ? "Refresh failed" : data?.historyIncomplete ? "Incomplete history" :
      !selection.hasData ? "No reports" : partial ? "Partial coverage" : "Coverage";
  const scope = nodeId && nodes.find((n) => n.id === nodeId);
  const valid = selection.hasData && (!nodeId || node);
  const clearNode = () => change({ node: null, part: null });

  return (
    <SiteShell>
      <section className="pg st" aria-labelledby="st-title">
        <div className="st-header">
          <h1 id="st-title">Network activity</h1>
          <div className="st-tools">
            <div className="st-switch" role="group" aria-label="Period">
              {WINDOWS.map(({ id, label }) => (
                <button key={id} type="button" aria-pressed={selectedWindow === id}
                  onClick={() => change({ period: id })}>{label}</button>
              ))}
            </div>
            <CopyView />
          </div>
        </div>
        <div className="st-context">
          <span>{today ? stamp.formatRange(range.start, range.end - DAY_MS) + " UTC" : "Completed UTC days"}</span>
          <details className="st-how" ref={coverage} onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.currentTarget.open = false;
            event.currentTarget.querySelector("summary")?.focus();
          }}>
            <summary>
              {all.reportingProviders > 0 && <span>{all.reportingProviders} reporting {all.reportingProviders === 1 ? "node" : "nodes"}</span>}
              <span role="status">{status}</span><ChevronDown size={14} />
            </summary>
            <div>
              <p>Totals come from reports signed by independent nodes. Today is excluded. A missing report does not count as zero.</p>
              {partial && <p>Some nodes reported only part of this period. Averages use all {range.days} days.</p>}
              {grouping === "weekly" && <p>Weekly bars run Thursday through Wednesday. The first and last bars can cover fewer days.</p>}
              {sanity.hiddenProviders > 0 && <p>Excluded {sanity.hiddenProviders} test or staging nodes.</p>}
              {sanity.droppedBuckets > 0 && <p>Excluded {sanity.droppedBuckets} unusually high revenue reports.</p>}
              {data?.historyIncomplete && <p>Some relays did not return their full history.</p>}
              {relays.map(({ url, state }) => <div key={url}><span>{new URL(url).host}</span><span>{RELAY_STATE_META[state].label}</span></div>)}
              <p>{data?.refreshedAt ? `Checked ${formatUpdatedAt(data.refreshedAt / 1000)} UTC` : "These totals may change as more reports arrive."}</p>
              <button type="button" disabled={isFetching} onClick={() => void refetch()}><RotateCw size={14} /> Refresh reports</button>
            </div>
          </details>
        </div>

        <div id="st-overview" role="region" tabIndex={-1} aria-label="Activity overview">
          {nodeId && <div className="st-filter">
            <span>{scope ? scope.label : "Selected node"}</span>
            <button type="button" onClick={clearNode}>Show all nodes <X size={14} /></button>
          </div>}
          {loading ? (
            <div className="st-skeleton" role="status"><span>Loading signed reports…</span></div>
          ) : error || !valid ? (
            <div className="st-message" role="status">
              <p>{error ?? (nodeId ? "This node has no reports for this period." : "No reports cover this period yet.")}</p>
              <button type="button" disabled={isFetching} onClick={() => void refetch()}><RotateCw size={15} /> Try again</button>
            </div>
          ) : (
            <>
              <div className="st-nums" role="group" aria-label="Chart metric">
                {MODES.map(({ id, label }) => (
                  <button key={id} type="button" className="st-num" aria-pressed={mode === id}
                    title={totals[id].toLocaleString("en-US")} onClick={() => change({ show: id })}>
                    <span>{label}</span><b>{count(totals[id])}</b>
                    {yesterday && <small>yesterday {count(yesterday[id])}</small>}
                  </button>
                ))}
              </div>
              <div className="st-controls">
                <h2>{metric.label} per {grouping === "weekly" ? "week" : "day"}</h2>
                <div className="st-switch" role="group" aria-label="Group chart by">
                  {SPLITS.map(({ id, label }) => (
                    <button key={id} type="button" aria-pressed={split === id} onClick={() => change({ by: id, part: null })}>{label}</button>
                  ))}
                </div>
              </div>
              {split === "open" && <p className="st-info">{weights.isFetching ? "Checking model weights…" :
                weights.data?.size ? "Open and closed weights follow the OpenRouter catalog." : "Weight information is unavailable."}</p>}
              {lit && <div className="st-filter">
                <span>{selected ?? "No matching reports for this selection"}</span>
                <button type="button" onClick={() => change({ part: null })}>Clear highlight <X size={14} /></button>
              </div>}
              <UsageChart key={selectedWindow} periods={selection.metrics} reporting={selection.reportingByPeriod}
                heights={heights} total={totals[mode]} series={series} unit={metric.unit}
                selected={selected} onPick={(id) => change({ part: selected === id ? null : id })} />
              <Rankings key={split} groups={groups} nodes={nodes} groupTotal={totals[mode]} split={split} mode={mode}
                selected={selected} nodeId={nodeId} change={change} />
            </>
          )}
        </div>
      </section>
    </SiteShell>
  );
}

export default function StatsPage() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <StatsPageContent />
    </QueryClientProvider>
  );
}
