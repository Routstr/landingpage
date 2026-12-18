/**
 * What the live market says, read once at build time.
 *
 * The build already asks the nodes for their model lists (see
 * app/providers/[id]/page.tsx), so this is the same pass with a shorter
 * timeout. If no node answers, everything here is null and the pages say
 * "prices are set by each node" rather than inventing a number.
 */

import { PUBLIC_NODES } from "./site-facts";

export interface MarketFacts {
  /** Nodes that answered with a priced model list. */
  readonly nodes: number;
  /** Distinct models with a sats price. */
  readonly models: number;
  /** Sats per 1,000,000 input (prompt) tokens: the cheapest priced model, and the median. */
  readonly promptFloorSats: number | null;
  readonly promptMedianSats: number | null;
  /** Sats per 1,000,000 output (completion) tokens: the cheapest, and the median. */
  readonly completionFloorSats: number | null;
  readonly completionMedianSats: number | null;
  /** The date these numbers were read, for priceValidUntil and Offer datePublished. */
  readonly readOn: string;
}

/** Kept narrow so a slow or unreachable node cannot hold the build. */
const TIMEOUT_MS = 6000;

interface RawModel {
  id?: unknown;
  sats_pricing?: { prompt?: unknown; completion?: unknown } | null;
}

const isRate = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

/** Per 1,000,000 tokens, rounded to two decimals: sats, not fractions of one. */
const perMillion = (rate: number) => Math.round(rate * 1_000_000 * 100) / 100;

const median = (sorted: number[]) =>
  sorted.length === 0 ? null : sorted[Math.floor(sorted.length / 2)];

async function modelsOf(url: string): Promise<RawModel[]> {
  try {
    const response = await fetch(`${url}/v1/models`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return [];
    const payload = (await response.json()) as { data?: unknown };
    return Array.isArray(payload.data) ? (payload.data as RawModel[]) : [];
  } catch {
    return [];
  }
}

let settled: Promise<MarketFacts> | null = null;

async function read(): Promise<MarketFacts> {
  const readOn = new Date().toISOString().slice(0, 10);
  const lists = await Promise.all(PUBLIC_NODES.map((node) => modelsOf(node.url)));

  // The cheapest node wins each model, which is the promise routstrd makes.
  const cheapestPrompt = new Map<string, number>();
  const cheapestCompletion = new Map<string, number>();
  let nodes = 0;

  for (const list of lists) {
    let priced = false;
    for (const model of list) {
      if (typeof model.id !== "string") continue;
      const prompt = model.sats_pricing?.prompt;
      const completion = model.sats_pricing?.completion;
      if (!isRate(prompt) || !isRate(completion)) continue;
      priced = true;
      const promptValue = perMillion(prompt);
      const completionValue = perMillion(completion);
      const seenPrompt = cheapestPrompt.get(model.id);
      if (seenPrompt === undefined || promptValue < seenPrompt) {
        cheapestPrompt.set(model.id, promptValue);
      }
      const seenCompletion = cheapestCompletion.get(model.id);
      if (seenCompletion === undefined || completionValue < seenCompletion) {
        cheapestCompletion.set(model.id, completionValue);
      }
    }
    if (priced) nodes += 1;
  }

  const prompts = Array.from(cheapestPrompt.values()).sort((a, b) => a - b);
  const completions = Array.from(cheapestCompletion.values()).sort((a, b) => a - b);

  return {
    nodes,
    models: cheapestPrompt.size,
    promptFloorSats: prompts[0] ?? null,
    promptMedianSats: median(prompts),
    completionFloorSats: completions[0] ?? null,
    completionMedianSats: median(completions),
    readOn,
  };
}

/** The facts, read once per build. */
export function marketFacts(): Promise<MarketFacts> {
  settled ??= read();
  return settled;
}
