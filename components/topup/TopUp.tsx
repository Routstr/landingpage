"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "react-qr-code";
import { pulse } from "@/components/layout/Band";
import { getPrimaryHttpEndpoint, isProviderVisible } from "@/lib/api/providers";
import { useNodeLists } from "@/lib/use-node-lists";
import { NodePicker, type Listed } from "./NodePicker";
import {
  ask,
  balanceInfo,
  checkWithdrawal,
  claimWithdrawal,
  cleanNode,
  createInvoice,
  hostOf,
  invoiceMatches,
  invoiceState,
  keyOfToken,
  NodeError,
  paysAddresses,
  validKey,
  type Created,
  type InvoiceState,
  type InvoiceStatus,
  type Refund,
  type Topup,
} from "./node";

/** The node picked, and the key the visitor keeps for each node. */
const PICKS = "routstr_topup";
/** A key with no node yet: the old page's single key, or one from an ?apikey= link. */
const LOOSE = "routstr_api_key";
/** Where a key waits while it has no node: under no address at all. */
const NO_NODE = "";
/** What must outlive the tab: an invoice not yet paid, a token not yet saved, a new key. */
const KEPT = "routstr_topup_kept";
const AMOUNTS = [1000, 5000, 21000];
const MOST = 1_000_000;
/** How long after its hour a node still takes the payment of an expired invoice (routstr-core's grace). */
const GRACE = 86_400;

type Card =
  | {
      kind: "invoice";
      node: string;
      id: string;
      bolt11: string;
      sats: number;
      until: number;
      create: boolean;
      state: InvoiceState;
    }
  | {
      kind: "token";
      node: string;
      token: string;
      /** How much the token holds, in `unit` (sats when it says nothing). */
      sats: number | null;
      unit?: string;
      change: boolean;
      /** With change: what the node did add to the key (null when it did not say). */
      added?: number | null;
    }
  | { kind: "added"; sats: number | null; node?: string }
  | { kind: "key"; node: string; key: string }
  /** A take-out the node was asked for and whose answer has not come: kept, so it can be asked again. */
  | { kind: "out"; node: string; to: string | null; requestId?: string; unconfirmed?: boolean }
  | { kind: "sent"; sats: number; to: string };
type InvoiceCard = Extract<Card, { kind: "invoice" }>;
type Look =
  | { at: string; state: "ok"; msats: number; sats: number; spent: number }
  | { at: string; state: "unknown" | "down" | "old" };
type Busy = "invoice" | "paid" | "token" | "out" | null;

const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 3 });
const toSats = (msats: number) => Math.floor(msats / 1000);
/** Sats with their thousandths kept: for what a node just added or gave back, where less than one sat is still something. */
const inSats = (msats: number) => msats / 1000;

function load(name: string): string | null {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
}
/** Whether it was kept. */
function save(name: string, value: string | null): boolean {
  try {
    if (value) localStorage.setItem(name, value);
    else localStorage.removeItem(name);
    return true;
  } catch {
    // storage is off or full: the page still works, it just forgets on reload
    return false;
  }
}
function read<T>(name: string): T | null {
  try {
    return JSON.parse(load(name) ?? "null") as T | null;
  } catch {
    return null;
  }
}

type Kept = { node?: string; keys?: Record<string, string>; drafts?: Record<string, string> };
/** The keys the nodes know, and the drafts they do not know yet, each by its node's address. */
type Book = { keys: Record<string, string>; drafts: Record<string, string> };
const put = (all: Record<string, string>, at: string, value: string) => {
  const next = { ...all };
  if (value) next[at] = value;
  else delete next[at];
  return next;
};

function explain(error: unknown): string {
  if (!(error instanceof NodeError)) return "Something went wrong. Try again.";
  switch (error.code) {
    case "refund_new_id_required":
      return "This take-out failed. Your balance was restored. Check the amount before starting a new take-out.";
    case "refund_in_progress":
      return "A take-out for this key is already running. Try again in a minute.";
    case "refund_ongoing_requests":
      return "The key is in use right now. Try again when its requests are done.";
    case "no_balance_to_refund":
      return "There is nothing left to take out.";
    case "balance_too_small_to_refund":
      return "Less than one sat is left, too little to take out.";
  }
  return error.message;
}

/** The balance as shown: when sats land on the same key it counts up to them, and the band's gold lane lights once. */
function useCount(value: number | null, owner: string): [number | null, boolean] {
  const [tween, setTween] = useState<number | null>(null);
  const last = useRef({ owner, value });
  useLayoutEffect(() => {
    const before = last.current;
    last.current = { owner, value };
    if (value === null || before.value === null || before.owner !== owner || value <= before.value) return;
    pulse();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const from = before.value;
    const start = performance.now();
    setTween(from);
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / 900);
      setTween(t < 1 ? Math.round(from + (value - from) * (1 - Math.pow(1 - t, 3))) : null);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => {
      cancelAnimationFrame(frame);
      setTween(null);
    };
  }, [value, owner]);
  return [tween ?? value, tween !== null];
}

function Arrow() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 8h9.5M8.5 3.5 13 8l-4.5 4.5" />
    </svg>
  );
}

export function TopUp() {
  const { nodes: lists, loading } = useNodeLists();
  const [ready, setReady] = useState(false);
  const [node, setNode] = useState("");
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [look, setLook] = useState<Look | null>(null);
  const [tick, setTick] = useState(0);
  const [tab, setTab] = useState<"add" | "out">("add");
  const [preset, setPreset] = useState<number | null>(5000);
  const [other, setOther] = useState("");
  const [pasting, setPasting] = useState(false);
  const [token, setToken] = useState("");
  /** A Cashu token used as the key, and the key a node makes of it ("" where this browser cannot make it). */
  const [tokenKey, setTokenKey] = useState<{ token: string; key: string } | null>(null);
  const [address, setAddress] = useState("");
  /** A link's key for a node that already has another key here: kept aside until the visitor picks it. */
  const [offer, setOffer] = useState<{ node: string; key: string } | null>(null);
  const [card, setCard] = useState<Card | null>(null);
  /** Why the last check of an invoice failed, so a node that keeps failing does not look like a payment on its way. */
  const [heard, setHeard] = useState<{ id: string; text: string } | null>(null);
  /** The expired invoice whose day of grace is over: no longer watched. */
  const [over, setOver] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const [say, setSay] = useState("");
  const [copied, setCopied] = useState("");
  const copiedTimer = useRef(0);
  const cardBox = useRef<HTMLDivElement>(null);
  /** The keys and drafts as this tab last wrote or read them, the node it has picked, and whether that write was kept. */
  const book = useRef<Book>({ keys: {}, drafts: {} });
  const pickedNow = useRef("");
  const stored = useRef(true);
  /** The card as this tab last stored it: only that one is this tab's to take away. */
  const keptCard = useRef<string | null>(null);

  /* Every node of the live list that sells something and can be reached from a browser,
     one line per address, in the order of the alphabet. */
  const listed = useMemo(() => {
    const byUrl = new Map<string, Listed & { at: number }>();
    lists.forEach(({ provider, models }) => {
      const url = cleanNode(getPrimaryHttpEndpoint(provider));
      if (!url?.startsWith("https://") || models.length === 0 || !isProviderVisible(provider)) return;
      const had = byUrl.get(url);
      if (had && had.at >= provider.created_at) return;
      byUrl.set(url, {
        url,
        name: provider.name.trim() || hostOf(url),
        version: provider.version || null,
        models: models.length,
        at: provider.created_at,
      });
    });
    return Array.from(byUrl.values()).sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
  }, [lists]);

  /* A key belongs to a node once that node knows it. Until then it is a draft, and it stays
     with the node it was typed for: no other node is ever sent it. A key that came with no node
     (the old page's, a link's, or typed before a node was picked) waits for the first node
     picked, and then is that node's draft. */
  const own = node ? keys[node] : undefined;
  const key = own ?? drafts[node] ?? "";
  /* Every change to the keys and drafts is made here, in one step: on what the browser holds right
     now (another tab may have saved a key since this one last looked), written back at once, then
     shown. So a tab opened earlier can never write its old copy over a key saved elsewhere. With
     storage off or full, this tab's own copy is what is changed. */
  const change = useCallback((act: (now: Book) => Book) => {
    const held = stored.current ? read<Kept>(PICKS) : null;
    const next = act(held ? { keys: held.keys ?? {}, drafts: held.drafts ?? {} } : book.current);
    book.current = next;
    // the old page's key lives on in the drafts, and leaves its own place only once the drafts are kept
    stored.current = save(PICKS, JSON.stringify({ node: pickedNow.current, ...next }));
    if (stored.current) save(LOOSE, next.drafts[NO_NODE] ?? null);
    setKeys(next.keys);
    setDrafts(next.drafts);
  }, []);
  const setKey = (value: string) =>
    change((now) =>
      now.keys[node] === undefined ? { ...now, drafts: put(now.drafts, node, value) } : { ...now, keys: put(now.keys, node, value) }
    );
  /* A Cashu token used as a key, as the old page and the OpenClaw kit did, typed, kept by the old page or
     brought by a link: the node knows it by the key it made of it, so that key is the one asked about. The
     token is kept as it came until the node says it knows that key: it may be the only way to its sats. */
  // a token wrapped by a chat or mail app is read whole, as a pasted token is
  const spelled = key.replace(/\s+/g, "");
  const fromToken = spelled.startsWith("cashu");
  const nodeKey = !fromToken ? key : tokenKey?.token === spelled ? tokenKey.key : "";
  useEffect(() => {
    if (!fromToken) return;
    let live = true;
    // hashing needs https (or localhost): without it the token is "Not a key"
    keyOfToken(spelled).then(
      (made) => live && setTokenKey({ token: spelled, key: made }),
      () => live && setTokenKey({ token: spelled, key: "" })
    );
    return () => {
      live = false;
    };
  }, [fromToken, spelled]);
  const pickNode = (url: string) => {
    pickedNow.current = url;
    setNode(url);
    setSay("");
    // a key still without a node goes with the first node picked, unless that node has one already
    change((now) =>
      now.drafts[NO_NODE] && url && !now.keys[url] && !now.drafts[url]
        ? { ...now, drafts: put(put(now.drafts, url, now.drafts[NO_NODE]), NO_NODE, "") }
        : now
    );
  };
  /* The node said it does not know this key: let it go from here, to be asked of the next node picked. */
  const tryElsewhere = () => {
    if (!node || own !== undefined || !drafts[node] || drafts[NO_NODE]) return;
    pickedNow.current = "";
    setNode("");
    change((now) => (now.drafts[node] ? { ...now, drafts: put(put(now.drafts, NO_NODE, now.drafts[node]), node, "") } : now));
  };
  // a key the node just made: it stays on the card until saved, and fills an empty key field
  const gotKey = useCallback(
    (at: string, made: string) => {
      change((now) => (now.keys[at] ? now : { ...now, keys: { ...now.keys, [at]: made } }));
      setCard({ kind: "key", node: at, key: made });
    },
    [change]
  );

  // what this browser kept, and an old link's ?apikey=&provider_url= (taken out of the address at once)
  useEffect(() => {
    const picks = read<Kept>(PICKS) ?? {};
    const all = { ...picks.keys };
    const kept: Record<string, string> = { ...picks.drafts };
    const old = load(LOOSE);
    if (old && !kept[NO_NODE]) kept[NO_NODE] = old;
    let picked = picks.node ?? "";
    const params = new URLSearchParams(location.search);
    const linkNode = cleanNode(params.get("provider_url") ?? "");
    const linkKey = params.get("apikey")?.trim();
    // a link never replaces a different key kept here: that one may be the only way to its sats
    const slot = linkNode ? all : kept;
    const where = linkNode ?? NO_NODE;
    const here = linkNode ? all[linkNode] || kept[linkNode] : kept[NO_NODE];
    if (linkKey && here && here !== linkKey) setOffer({ node: where, key: linkKey });
    else if (linkKey) slot[where] = linkKey;
    // a link's key shows at once: on its node, or with none picked until its node is
    if (linkKey || linkNode) picked = linkNode ?? "";
    if (params.has("apikey") || params.has("provider_url")) history.replaceState(history.state, "", location.pathname);
    pickedNow.current = picked;
    setNode(picked);
    // what a link or the old page brought is written down with the rest, at once
    book.current = { keys: all, drafts: kept };
    change(() => ({ keys: all, drafts: kept }));
    keptCard.current = load(KEPT);
    setCard(read<Card>(KEPT));
    setReady(true);
  }, [change]);

  // what another tab saves shows here at once: its keys, and a card it must not lose
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === PICKS) {
        const held = read<Kept>(PICKS);
        if (!held) return;
        book.current = { keys: held.keys ?? {}, drafts: held.drafts ?? {} };
        setKeys(book.current.keys);
        setDrafts(book.current.drafts);
      }
      if (event.key === KEPT && event.newValue) {
        // taken up only where this tab holds nothing of its own to keep
        setCard((mine) => {
          if (mine && ["invoice", "token", "key", "out"].includes(mine.kind)) return mine;
          keptCard.current = event.newValue;
          return read<Card>(KEPT);
        });
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const keep =
      card?.kind === "invoice" ||
      card?.kind === "token" ||
      card?.kind === "key" ||
      card?.kind === "out";
    const text = keep ? JSON.stringify(card) : null;
    // nothing to keep: only this tab's own stored card is taken away, never one another tab stored since
    if (!text && load(KEPT) !== keptCard.current) return;
    if (save(KEPT, text)) keptCard.current = text;
  }, [ready, card]);

  useEffect(() => () => window.clearTimeout(copiedTimer.current), []);

  // the balance, asked of the picked node only, once the key looks like one
  const at = `${node} ${nodeKey}`;
  const keyShape = validKey(nodeKey);
  useEffect(() => {
    if (!node || !keyShape) return;
    let live = true;
    const timer = window.setTimeout(async () => {
      try {
        const info = await balanceInfo(node, nodeKey);
        if (!live) return;
        setLook({
          at,
          state: "ok",
          msats: info.balance,
          sats: inSats(info.balance),
          spent: toSats(info.total_spent),
        });
        // the node knows the key: from now on it is that node's key
        change((now) => ({
          keys: now.keys[node] && now.keys[node] !== key ? now.keys : { ...now.keys, [node]: nodeKey },
          drafts: now.drafts[node] === key ? put(now.drafts, node, "") : now.drafts,
        }));
      } catch (error) {
        const said = error instanceof NodeError ? error : null;
        if (live)
          setLook({
            at,
            state:
              said?.code === "missing" ? "old" : said && [401, 403, 404].includes(said.status) ? "unknown" : "down",
          });
      }
    }, 350);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [node, key, nodeKey, keyShape, at, tick, change]);
  const refresh = () => setTick((n) => n + 1);

  const status = !ready
    ? "wait"
    : !node
      ? "node"
      : !key
        ? "nokey"
        : !keyShape
          ? fromToken && tokenKey?.token !== spelled
            ? "checking"
            : "bad"
          : look?.at === at
            ? look.state
            : "checking";
  const known = status === "ok" && look?.state === "ok" ? look : null;
  // while it counts up, a screen reader waits and then reads the new balance once
  const [balance, counting] = useCount(known?.sats ?? null, at);

  /* What a node said about an invoice. Done once it is paid (a new key's only once the key comes with it);
     otherwise the card shows the state the node gave. Answers "paid", or that state. */
  const settle = useCallback(
    (invoice: InvoiceCard, found: InvoiceStatus): "paid" | InvoiceCard["state"] => {
      const state = invoiceState(invoice, found);
      if (state === "paid") {
        if (found.api_key && invoice.create) gotKey(invoice.node, found.api_key);
        else {
          setCard({ kind: "added", sats: invoice.sats, node: invoice.node });
          setTick((n) => n + 1);
        }
        return "paid";
      }
      if (state !== invoice.state) setCard({ ...invoice, state });
      return state;
    },
    [gotKey]
  );

  /* An invoice is watched until the node says it is paid; the node adds the sats even if this page is closed.
     One past its hour is still watched, seldom, for the day the node still takes a late payment. */
  const watched = card?.kind === "invoice" ? card : null;
  useEffect(() => {
    if (!watched || busy === "paid") return;
    let live = true;
    let timer = 0;
    const check = async () => {
      // past the day the node still takes a late payment, only "I paid it" asks again
      if (watched.state === "expired" && Date.now() / 1000 > watched.until + GRACE) return setOver(watched.id);
      try {
        const found = await ask<InvoiceStatus>(watched.node, `/v1/balance/lightning/invoice/${watched.id}/status`);
        if (!live) return;
        setHeard(null);
        // a new state makes a new card, and the watch starts again from it
        if (settle(watched, found) !== watched.state) return;
      } catch (error) {
        if (!live) return;
        const said = error instanceof NodeError && error.status ? error.message : `${hostOf(watched.node)} did not answer.`;
        setHeard({ id: watched.id, text: said });
      }
      const now = Date.now() / 1000;
      // long past its time and still no word: keep asking (a late payment must not be lost), but seldom;
      // one the operator has to finish is asked about seldom too, and an expired one at core's own pace
      const seldom = watched.state === "stuck" || now > watched.until + 60;
      if (live) timer = window.setTimeout(check, watched.state === "expired" ? 600_000 : seldom ? 30_000 : 3000);
    };
    timer = window.setTimeout(check, watched.state === "expired" ? 0 : 1500);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [watched, settle, busy]);

  /* "I paid it": the node looks for the payment of this invoice now, past its day too. */
  const recover = (invoice: InvoiceCard) =>
    run("paid", async () => {
      const found = await ask<InvoiceStatus>(invoice.node, "/v1/balance/lightning/recover", {
        body: { bolt11: invoice.bolt11 },
        wait: 60_000,
      });
      const state = settle(invoice, found);
      if (state === "expired") setSay(`${hostOf(invoice.node)} has no payment for this invoice yet.`);
    });

  const listedNode = listed.find((item) => item.url === node);
  const addresses = paysAddresses(listedNode?.version ?? null);
  // what is typed stays as typed: only whole sats in digits are an amount, anything else is none
  const otherOk = /^\d+$/.test(other);
  const amount = preset ?? (otherOk ? Number(other) : NaN);
  const amountOk = amount >= 1 && amount <= MOST;
  // what the card holds must be saved before anything replaces it
  const hold =
    card?.kind === "token"
      ? "Save the token first, then go on."
      : card?.kind === "key" && keys[card.node] !== card.key
        ? "Save the new key first, then go on."
        : card?.kind === "out"
          ? "A take-out is not finished. Ask the node again first."
          : card?.kind === "invoice"
            ? card.create
              ? card.state === "stuck"
                ? "Your new key comes with this invoice, once its node has finished it."
                : "Your new key comes with this invoice. Drop it to start again."
              : "Finish this invoice or close it before starting another payment."
            : "";
  const canAdd = (status === "ok" || status === "nokey") && !busy && !hold;
  const canOut = !!known && known.msats >= 1000 && !busy && !hold;

  const run = async (what: Busy, job: () => Promise<void>) => {
    setBusy(what);
    setSay("");
    try {
      await job();
    } catch (error) {
      setSay(explain(error));
    }
    setBusy(null);
  };

  const getInvoice = () =>
    run("invoice", async () => {
      const made = await createInvoice(node, nodeKey, amount);
      setCard({
        kind: "invoice",
        node,
        id: made.invoice_id,
        bolt11: made.bolt11,
        sats: made.amount_sats,
        until: made.expires_at,
        create: !nodeKey,
        state: "waiting",
      });
    });

  const addToken = () =>
    run("token", async () => {
      const cashu = token.replace(/\s+/g, "");
      if (nodeKey) {
        const added = await ask<Topup>(node, "/v1/balance/topup", {
          key: nodeKey,
          body: { cashu_token: cashu },
          wait: 60_000,
        }).finally(refresh);
        const change = typeof added.change_token === "string" ? added.change_token : null;
        if (!change && (!Number.isSafeInteger(added.msats) || added.msats < 0 || added.change_amount)) {
          throw new NodeError("Deposit amount unconfirmed. Check the updated balance before using the token again.", 0);
        }
        // a node that does not say how much it added gets no number made up for it
        const credited = Number.isFinite(added.msats) ? inSats(added.msats) : null;
        // change comes in the unit of the mint it is from: sats, msats, or something else that is named as it is
        const unit = added.change_unit ?? "sat";
        setCard(
          change
            ? {
                kind: "token",
                node,
                token: change,
                sats: unit === "msat" ? inSats(added.change_amount ?? 0) : (added.change_amount ?? 0),
                unit: unit === "sat" || unit === "msat" ? "sats" : unit,
                change: true,
                added: credited,
              }
            : { kind: "added", sats: credited, node }
        );
      } else {
        const made = await ask<Created>(node, "/v1/balance/create", {
          body: { initial_balance_token: cashu },
          wait: 60_000,
        });
        if (!validKey(made.api_key)) throw new NodeError("The node returned no usable key. Keep your token.", 0);
        gotKey(node, made.api_key);
      }
      setToken("");
      setPasting(false);
    });

  // the node has never had the token as a key: its sats can still make a new key here, and the token
  // stays kept until the node has made it
  const tokenAsNew = (cashu: string) =>
    run("token", async () => {
      const made = await ask<Created>(node, "/v1/balance/create", {
        body: { initial_balance_token: cashu },
        wait: 60_000,
      });
      if (!validKey(made.api_key)) throw new NodeError("The node returned no usable key. Keep your token.", 0);
      change((now) => ({
        keys: now.keys[node] === key ? put(now.keys, node, "") : now.keys,
        drafts: now.drafts[node] === key ? put(now.drafts, node, "") : now.drafts,
      }));
      gotKey(node, made.api_key);
    });

  const takeOut = (to: string | null, retry?: Extract<Card, { kind: "out" }>) =>
    run("out", async () => {
      const from = retry?.node ?? node;
      const payoutKey = retry ? keys[from] : nodeKey;
      if (!payoutKey || (!retry && !known)) return;
      const payment = !retry && known ? { msats: known.msats, to } : undefined;
      try {
        if (payment) await checkWithdrawal(from, payoutKey, payment.msats);
      } catch (error) {
        setLook(null);
        refresh();
        throw error;
      }
      if (book.current.keys[from] !== payoutKey || (!retry && pickedNow.current !== from)) {
        throw new NodeError("The key or node changed. Check the balance again.", 0);
      }
      const asked: Card = retry ?? { kind: "out", node: from, to, requestId: crypto.randomUUID() };
      if (!retry) {
        const text = JSON.stringify(asked);
        if (!save(KEPT, text)) {
          throw new NodeError("Could not save the recovery ID. Allow browser storage or free up space before taking out funds.", 0);
        }
        keptCard.current = text;
      }
      setCard(asked);
      let paid: Refund;
      try {
        paid = await claimWithdrawal(from, payoutKey, asked.requestId ?? null, payment);
      } catch (error) {
        const said = error instanceof NodeError ? error : null;
        const rejected = said && said.status >= 400 && said.status < 500 && said.code !== "refund_in_progress";
        // Only a confirmed failure ends recovery. Never start another payout automatically.
        if (said?.code === "refund_new_id_required") setCard(null);
        else if (said?.code === "invalid_response" || (retry && rejected)) setCard({ ...asked, unconfirmed: true });
        else if (rejected) setCard(null);
        // the node may have paid out all the same: the balance shown is asked again before "Not now" is offered
        setLook(null);
        refresh();
        if (said?.status === 404 && !retry) {
          throw new NodeError("This node needs an update to support safe take-outs. Contact its operator.", 404);
        }
        throw error;
      }
      const sats = paid.sats ? Number(paid.sats) : inSats(Number(paid.msats));
      if (typeof paid.token === "string" && paid.token) {
        setCard({ kind: "token", node: from, token: paid.token, sats: Number.isFinite(sats) ? sats : null, change: false });
      } else if (paid.status === "paid" && typeof paid.recipient === "string" && paid.recipient && Number.isFinite(sats) && sats > 0) {
        setCard({ kind: "sent", sats, to: paid.recipient });
      } else {
        setCard({ ...asked, unconfirmed: true });
        setLook(null);
        refresh();
        throw new NodeError("Payout unconfirmed. Check your wallet or ask the node before dismissing this take-out.", 0);
      }
      refresh();
    });

  const copy = async (what: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(""), 1500);
    } catch {
      // clipboard blocked: the text is still there to select
    }
  };
  // the button pressed goes with the card, so the keyboard carries on from the card
  const clear = () => {
    setCard(null);
    setSay("");
    cardBox.current?.focus();
  };

  const host = hostOf(node);
  // a key the node does not know may be another node's, as a token used as a key is
  const elsewhere = own === undefined && !drafts[NO_NODE] && (
    <>
      {" "}
      <button type="button" disabled={!!busy} onClick={tryElsewhere}>
        Try another node
      </button>
    </>
  );
  const head: Record<typeof status, [string, React.ReactNode]> = {
    wait: ["", ""],
    node: [
      "No node yet.",
      <>
        Pick the node your key is on, or any node to get a new key. <Link href="/providers">Compare nodes</Link>
      </>,
    ],
    nokey: ["No key yet.", `Pay ${host} and it gives you one.`],
    bad: ["Not a key.", "A key starts with sk-. A Cashu token you used as a key works too."],
    checking: ["Checking…", `Asking ${host}.`],
    unknown: [
      "Key not found.",
      fromToken ? (
        <>
          {host} has not had this Cashu token as a key.{" "}
          <button type="button" disabled={!!busy || !!hold} onClick={() => tokenAsNew(spelled)}>
            Add its sats as a new key
          </button>
          {elsewhere}
        </>
      ) : (
        <>
          {host} does not know this key. Is it from another node?
          {elsewhere}
        </>
      ),
    ],
    old: ["Too old.", `${host} runs an older Routstr that this page cannot use.`],
    down: [
      "No answer.",
      <>
        {host} did not answer.{" "}
        <button type="button" onClick={refresh}>
          Try again
        </button>
      </>,
    ],
    ok: ["", ""],
  };

  const copyButton = (what: string, value: string) => (
    <button type="button" onClick={() => copy(what, value)}>
      {copied === what ? "Copied" : `Copy ${what}`}
    </button>
  );
  const closer = (label: string) => (
    <button type="button" disabled={!!busy} onClick={clear}>
      {label}
    </button>
  );

  const payable = card?.kind === "invoice" && card.state === "waiting" && invoiceMatches(card.bolt11, card.sats);

  /** The card: what will happen, or what the node gave back and what can be done with it. */
  const face = ((): { title: React.ReactNode; text: React.ReactNode; code?: string; actions?: React.ReactNode } => {
    if (!card) {
      return tab === "add"
        ? {
            title: "Pay by Lightning",
            text: "The invoice comes from the node itself. Once it is paid, the node adds the sats, even if this page is closed.",
          }
        : {
            title: "Take your sats out",
            text: "Everything left on the key goes to your Lightning address, or comes back as a Cashu token for any Cashu wallet.",
          };
    }
    switch (card.kind) {
      case "invoice": {
        const late = heard?.id === card.id && over !== card.id ? ` Last check: ${heard.text.replace(/([^.!?])$/, "$1.")} This page keeps asking.` : "";
        // where a payment has not shown up, a person can be asked; the invoice stays private, it can give the key
        const help = (late || card.state === "expired" || card.state === "stuck") && (
          <>
            {" "}Still nothing? Ask on{" "}
            <a href="https://github.com/Routstr/routstr-core/issues" target="_blank" rel="noreferrer">
              GitHub
            </a>
            , and never post the invoice: it can give your key.
          </>
        );
        if (card.state === "expired" || (card.state === "waiting" && !payable)) {
          const until = new Date((card.until + GRACE) * 1000).toLocaleString([], {
            weekday: "short",
            hour: "2-digit",
            minute: "2-digit",
          });
          return {
            title: invoiceMatches(card.bolt11, card.sats)
              ? "This invoice expired."
              : "This invoice amount does not match. Do not pay it.",
            text: (
              <>
                {over !== card.id
                  ? `If you paid it anyway, ${hostOf(card.node)} still adds it until ${until}${card.create ? ", and your key shows here" : ""}. This page keeps checking.`
                  : `If you paid it anyway, press I paid it and ${hostOf(card.node)} looks for the payment.`}
                {late}
                {help}
              </>
            ),
            code: card.bolt11,
            actions: (
              <>
                <button type="button" disabled={!!busy} onClick={() => recover(card)}>
                  {busy === "paid" ? "Looking…" : "I paid it"}
                </button>
                {closer(card.create ? "I did not pay" : "Start over")}
              </>
            ),
          };
        }
        const until = new Date(card.until * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        const from = `From ${hostOf(card.node)}.`;
        return {
          title: (
            <>
              {payable ? "Pay " : "Paid "}<i>{fmt(card.sats)} sats</i>
              {card.create && " for a new key"}
            </>
          ),
          text: (
            <>
              {card.state === "stuck"
                ? `Paid, but the node could not add it. Its operator has to finish it: keep this invoice and ask them. This page keeps checking${card.create ? ", and shows your key once it is done" : ""}.`
                : card.state === "landing"
                  ? "Paid. The node is adding the sats now."
                  : card.create
                    ? `${from} Your key shows here once it is paid. This browser keeps the invoice until then. Good until ${until}.`
                    : `${from} You can close this page. The node adds the sats when it is paid. Good until ${until}.`}
              {late}
              {help}
            </>
          ),
          code: card.bolt11,
          actions: (
            <>
              {payable && copyButton("invoice", card.bolt11)}
              {payable && <a href={`lightning:${card.bolt11}`}>Open wallet</a>}
              {/* a paid invoice that brings a new key is never dropped: the key can only come through it */}
              {payable ? closer(card.create ? "I did not pay" : "Start over") : !card.create && closer("Close")}
            </>
          ),
        };
      }
      case "added":
        return {
          title:
            card.sats === null ? (
              "Added."
            ) : (
              <>
                <i>{fmt(card.sats)} sats</i> added.
              </>
            ),
          text: card.node && card.node !== node ? `They are on your key at ${hostOf(card.node)}.` : "They are on your key now.",
          actions: closer("Done"),
        };
      case "key":
        return {
          title: "Your new key",
          text: "Save it now: it is the only way to these sats. An app needs the key and the base URL.",
          code: card.key,
          actions: (
            <>
              {copyButton("key", card.key)}
              {copyButton("base URL", `${card.node}/v1`)}
              {closer("Done")}
            </>
          ),
        };
      case "token":
        return {
          title: (
            <>
              {card.change && "Your change, "}
              {card.sats === null ? "Cashu token" : (
                <i>{fmt(card.sats)} {card.unit ?? "sats"}</i>
              )}
              {!card.change && card.sats !== null && " as a Cashu token"}
            </>
          ),
          text: `${card.change && typeof card.added === "number" ? `${fmt(card.added)} sats were added to your key. ` : ""}Paste it into any Cashu wallet. It stays here until you say you saved it.`,
          code: card.token,
          actions: (
            <>
              {copyButton("token", card.token)}
              {closer("I saved it")}
            </>
          ),
        };
      case "out":
        return busy === "out"
          ? { title: "Taking out…", text: `Asking ${hostOf(card.node)}. This can take a minute.` }
          : {
              title: "This take-out is not finished.",
              text: `${hostOf(card.node)} was asked to pay out, and its answer did not arrive. Ask again to check the original payout.`,
              actions: (
                <>
                  <button type="button" disabled={!!busy || !keys[card.node]} onClick={() => takeOut(card.to, card)}>
                    Ask again
                  </button>
                  {card.unconfirmed
                    ? closer("I checked my wallet")
                    : card.node === node && !!known?.sats && closer("Not now")}
                </>
              ),
            };
      case "sent":
        return {
          title: (
            <>
              Sent <i>{fmt(card.sats)} sats</i>
            </>
          ),
          text: `to ${card.to}.`,
          actions: closer("Done"),
        };
    }
  })();

  return (
    <>
      <div className="tu-tools">
        <NodePicker
          nodes={listed}
          loading={loading}
          value={node}
          onPick={pickNode}
        />
        <label className="tu-field">
          <small>Key</small>
          <input
            type="password"
            aria-label="API key"
            autoComplete="off"
            spellCheck={false}
            placeholder={node ? "sk-…, or none for a new key" : "sk-…"}
            value={key}
            onChange={(event) => {
              const typed = event.target.value.trim();
              if (typed === offer?.key) setOffer(null);
              setKey(typed);
            }}
          />
          {key && (
            <button type="button" onClick={() => setKey("")}>
              Forget
            </button>
          )}
        </label>
      </div>
      {offer && (offer.node === node || offer.node === NO_NODE) ? (
        <p className="tu-note" role="status">
          This link brought another key{offer.node ? ` for ${hostOf(offer.node)}` : ""}. The page keeps one key per node, so
          copy both before you paste one. {key && copyButton("kept key", key)} {copyButton("link's key", offer.key)}
        </p>
      ) : (
        <p className="tu-note">Your key goes only to the node you pick, and is kept in this browser.</p>
      )}

      <div className="tu-bal" aria-live="polite" aria-atomic="true" aria-busy={counting}>
        {status === "ok" ? (
          <>
            <strong>
              {fmt(balance ?? 0)}
              <u>sats</u>
            </strong>
            <p>
              left on this key <b>/ {fmt(known?.spent ?? 0)} spent</b>
              <span className="tu-use">
                {copyButton("key", nodeKey)}
                {copyButton("base URL", `${node}/v1`)}
              </span>
            </p>
          </>
        ) : (
          <>
            <strong data-word data-wait={status === "checking" || undefined}>
              {head[status][0]}
            </strong>
            <p>{head[status][1]}</p>
          </>
        )}
      </div>

      <div className="tu-act">
        <div>
          <div className="pg-switch" role="group" aria-label="What to do">
            <button type="button" aria-pressed={tab === "add"} onClick={() => setTab("add")}>
              Add sats
            </button>
            <button type="button" aria-pressed={tab === "out"} onClick={() => setTab("out")}>
              Take out
            </button>
          </div>

          {tab === "add" ? (
            <>
              <div className="pg-chips tu-amounts" role="group" aria-label="Amount in sats">
                {AMOUNTS.map((sats) => (
                  <button key={sats} type="button" aria-pressed={preset === sats} onClick={() => setPreset(sats)}>
                    {fmt(sats)}
                  </button>
                ))}
                {preset === null ? (
                  <label className="tu-other">
                    <input
                      autoFocus
                      inputMode="numeric"
                      aria-label="Other amount in sats"
                      placeholder="Sats"
                      value={other}
                      aria-invalid={(other !== "" && !otherOk) || undefined}
                      onChange={(event) => setOther(event.target.value.trim().slice(0, 12))}
                      onKeyDown={(event) => event.key === "Enter" && canAdd && amountOk && getInvoice()}
                    />
                    <i>sats</i>
                  </label>
                ) : (
                  <button type="button" aria-pressed={false} onClick={() => setPreset(null)}>
                    Other
                  </button>
                )}
              </div>
              <button type="button" className="tu-btn" disabled={!canAdd || !amountOk} onClick={getInvoice}>
                {busy === "invoice" ? "Getting invoice…" : status === "nokey" ? "Get a key" : "Get invoice"}
                <Arrow />
              </button>
              {preset === null && other !== "" && !otherOk && (
                <p className="tu-alt" role="alert">
                  Whole sats only, in digits: no dot, comma or minus.
                </p>
              )}
              {amount > MOST && <p className="tu-alt">A node takes at most {fmt(MOST)} sats at once.</p>}
              <p className="tu-alt">
                Have a Cashu token?{" "}
                <button type="button" aria-expanded={pasting} onClick={() => setPasting(!pasting)}>
                  Paste it
                </button>
              </p>
              {pasting && (
                <div className="tu-paste">
                  <textarea
                    autoFocus
                    rows={3}
                    spellCheck={false}
                    aria-label="Cashu token"
                    placeholder="cashuB…"
                    value={token}
                    onChange={(event) => setToken(event.target.value)}
                  />
                  <button
                    type="button"
                    className="tu-btn tu-quiet"
                    disabled={!canAdd || !/cashu/.test(token)}
                    onClick={addToken}
                  >
                    {busy === "token" ? "Adding…" : status === "nokey" ? "Get a key" : "Add token"}
                    <Arrow />
                  </button>
                </div>
              )}
            </>
          ) : (
            <>
              {addresses ? (
                <label className="tu-field tu-to">
                  <small>To</small>
                  <input
                    type="text"
                    inputMode="email"
                    aria-label="Lightning address"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="you@wallet.com"
                    value={address}
                    onChange={(event) => setAddress(event.target.value.trim())}
                    onKeyDown={(event) => event.key === "Enter" && canOut && address && takeOut(address)}
                  />
                </label>
              ) : (
                <p className="tu-alt">
                  This node gives your sats back as a Cashu token. A key that has a Lightning address saved on it is
                  paid there instead.
                </p>
              )}
              <button
                type="button"
                className="tu-btn"
                disabled={!canOut || (addresses && !address)}
                onClick={() => takeOut(addresses ? address : null)}
              >
                {busy === "out"
                  ? "Taking out…"
                  : addresses
                    ? `Send ${known?.sats ? `${fmt(known.sats)} sats` : "all"}`
                    : "Get a Cashu token"}
                <Arrow />
              </button>
              {addresses && (
                <p className="tu-alt">
                  Or{" "}
                  <button type="button" disabled={!canOut} onClick={() => takeOut(null)}>
                    get them as a Cashu token
                  </button>
                  . A key that has a Lightning address saved on it is paid there instead.
                </p>
              )}
            </>
          )}
          <p className="tu-say" role="status">
            {say || hold}
          </p>
        </div>

        <div ref={cardBox} className="tu-card" data-qr={payable || undefined} tabIndex={-1} aria-live="polite">
          {payable && (
            <a className="tu-qr" href={`lightning:${card.bolt11}`} aria-label="Open the invoice in a wallet">
              <QRCode value={`lightning:${card.bolt11}`.toUpperCase()} size={256} viewBox="0 0 256 256" />
            </a>
          )}
          <div>
            <h2>{face.title}</h2>
            <p>{face.text}</p>
            {face.code && <code data-key={card?.kind === "key" || undefined}>{face.code}</code>}
            {face.actions && <div className="tu-acts">{face.actions}</div>}
          </div>
        </div>
      </div>
    </>
  );
}
