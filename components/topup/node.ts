/* Talking to the one node the visitor picked. The key is only ever sent from here,
   and only to that node. */

export class NodeError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** A node's address as the page keeps it: https (http only for a local or onion node), no slash or /v1 at the end. */
export function cleanNode(raw: string): string | null {
  let text = raw.trim();
  if (!text || /\s/.test(text) || !/[.:]/.test(text)) return null;
  if (!/^https?:\/\//i.test(text)) text = `https://${text}`;
  try {
    const url = new URL(text);
    const local = /^(localhost|127\.0\.0\.1)$|\.onion$/.test(url.hostname);
    if (url.protocol !== "https:" && !local) return null;
    return url.origin + url.pathname.replace(/\/+$/, "").replace(/\/v1$/, "");
  } catch {
    return null;
  }
}

export const hostOf = (node: string) => node.replace(/^https?:\/\//, "");

/** The key a node made from a Cashu token used as a key: "sk-" and the token's sha256, as routstr-core makes it. */
export async function keyOfToken(token: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return "sk-" + Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** A node that announces 0.5 or later pays out to a Lightning address; an older one gives a token. */
export function paysAddresses(version: string | null): boolean {
  const found = version?.match(/(\d+)\.(\d+)/);
  return !found || Number(found[1]) > 0 || Number(found[2]) >= 5;
}

export async function ask<T>(
  node: string,
  path: string,
  { key, body, wait = 20_000 }: { key?: string; body?: object; wait?: number } = {}
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(node + path, {
      method: body ? "POST" : "GET",
      headers: {
        ...(key ? { Authorization: `Bearer ${key}` } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(wait),
    });
  } catch {
    throw new NodeError(`Could not reach ${hostOf(node)} directly. Check the node address and connection.`, 0);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    // a node answers {detail: "..."} or {detail: {error: {message, code}}}
    const detail = data?.detail ?? data;
    const error = typeof detail === "object" ? detail?.error : undefined;
    const said = typeof detail === "string" ? detail : error?.message;
    // the route itself is missing: the node runs a Routstr from before it
    if (response.status === 404 && said === "Not Found") {
      throw new NodeError(`${hostOf(node)} runs an older Routstr that cannot do this.`, 404, "missing");
    }
    throw new NodeError(
      said ? `The node said: ${said}` : `The node said no (${response.status}).`,
      response.status,
      error?.code
    );
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) invalid();
  return data as T;
}

export type Info = { balance: number; total_spent: number; reserved?: number };
export type Invoice = {
  invoice_id: string;
  bolt11: string;
  amount_sats: number;
  expires_at: number;
};
export type InvoiceStatus = {
  status: "pending" | "settlement_pending" | "paid" | "expired" | "reconciliation_required";
  api_key?: string | null;
  amount_sats?: number;
};
export type Topup = {
  msats: number;
  change_token?: string;
  change_amount?: number;
  change_unit?: string;
};
export type Created = { api_key: string };
export type Refund = {
  status?: string;
  token?: string;
  recipient?: string;
  sats?: string;
  msats?: string;
};

function invalid(): never {
  throw new NodeError("The node returned an incomplete or inconsistent answer. Check with the node before trying again.", 0, "invalid_response");
}

const amount = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;

export async function balanceInfo(node: string, key: string) {
  const info = await ask<Info>(node, "/v1/balance/info", { key });
  if (!amount(info.balance) || !amount(info.total_spent) ||
    (info.reserved !== undefined && !amount(info.reserved))) invalid();
  return info;
}

/** Check the BOLT 11 amount independently of the node's JSON. Work in
 * pico-bitcoin so even a sub-sat discrepancy fails the comparison. */
function invoiceAmount(bolt11: string): number | null {
  const lower = bolt11.toLowerCase();
  if (lower !== bolt11 && bolt11.toUpperCase() !== bolt11) return null;
  // The separator is the last 1. The payload can never contain another.
  const match = /^ln(?:bc|tb|bcrt|tbs)([1-9]\d*)([munp]?)1[02-9a-z]+$/.exec(lower);
  if (!match) return null;
  const units: Record<string, number> = { "": 1e12, m: 1e9, u: 1e6, n: 1e3, p: 1 };
  const pico = Number(match[1]) * units[match[2]];
  const sats = pico / 10_000;
  return Number.isSafeInteger(pico) && Number.isSafeInteger(sats) ? sats : null;
}

export function invoiceMatches(bolt11: string, sats: number): boolean {
  return amount(sats) && typeof bolt11 === "string" && invoiceAmount(bolt11) === sats;
}

export async function createInvoice(node: string, key: string, sats: number) {
  if (!amount(sats) || sats < 1 || sats > 1_000_000) throw new NodeError("Choose between 1 and 1,000,000 whole sats.", 0);
  const made = await ask<Invoice>(node, "/v1/balance/lightning/invoice", {
    key: key || undefined,
    body: { amount_sats: sats, purpose: key ? "topup" : "create" },
  });
  if (
    !made.invoice_id || typeof made.invoice_id !== "string" || !/^[\w-]+$/.test(made.invoice_id) ||
    !invoiceMatches(made.bolt11, sats) ||
    made.amount_sats !== sats || !amount(made.expires_at) || made.expires_at === 0
  ) invalid();
  return made;
}

export async function checkWithdrawal(node: string, key: string, expectedMsats: number) {
  const { balance, reserved } = await balanceInfo(node, key);
  if (reserved) throw new NodeError("Wait for open requests to finish.", 0, "refund_ongoing_requests");
  if (!balance || balance !== expectedMsats) {
    throw new NodeError("The balance changed. Check the new amount before taking it out.", 0);
  }
}

// Omitting the amount only looks up a receipt. Never fall back to /refund on
// older nodes, which would treat a lookup as a new payout after a deposit.
export function claimWithdrawal(
  node: string,
  key: string,
  requestId: string | null,
  payment?: { msats: number; to: string | null }
) {
  return ask<Refund>(node, "/v1/balance/refund/claim", {
    key,
    body: {
      request_id: requestId,
      expected_msats: payment?.msats,
      lightning_address: payment?.to ?? undefined,
    },
    wait: 90_000,
  });
}

/** Never let a delayed pending response turn a received payment back into a payable one. */
export type InvoiceState = "waiting" | "landing" | "expired" | "stuck";
export function invoiceState(
  invoice: { state: InvoiceState; create: boolean; sats: number },
  found: InvoiceStatus
): InvoiceState | "paid" {
  if (found.amount_sats != null && found.amount_sats !== invoice.sats) invalid();
  switch (found.status) {
    case "paid":
      return !invoice.create || validKey(found.api_key) ? "paid" : "landing";
    case "settlement_pending":
      return "landing";
    case "reconciliation_required":
      return "stuck";
    case "expired":
      return invoice.state === "waiting" ? "expired" : invoice.state;
    case "pending":
      return invoice.state;
    default:
      return invalid();
  }
}

export function validKey(value: unknown): value is string {
  return typeof value === "string" && /^sk-\S+$/.test(value);
}
