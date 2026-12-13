import assert from "node:assert/strict";
import test from "node:test";
import { balanceInfo, checkWithdrawal, claimWithdrawal, createInvoice, invoiceMatches, invoiceState } from "../components/topup/node.ts";

const node = "https://example.org/api";
const key = "sk-original";

function replies(t, ...bodies) {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    requests.push({ url, ...init });
    const body = bodies.shift();
    assert.notEqual(body, undefined, "unexpected request");
    return body instanceof Response ? body : Response.json(body);
  });
  return requests;
}

test("BOLT 11 amount in the QR must agree with the node and the user", () => {
  for (const bolt11 of ["lnbc1m1abc", "lnbc1000u1abc", "lntb1000000n1abc", "LNBC1000000000P1ABC"]) {
    assert.ok(invoiceMatches(bolt11, 100000));
    assert.ok(!invoiceMatches(bolt11, 100001));
  }
  assert.ok(!invoiceMatches("lnbc1noamount", 1));
  assert.ok(!invoiceMatches("lnbc10001p1test", 1));
});

test("an invoice must match the requested amount and purpose, with no secrets in URLs", async (t) => {
  const invoice = { invoice_id: "id", bolt11: "lnbc2500n1test", amount_sats: 250, expires_at: Math.floor(Date.now() / 1000) + 3600 };
  const requests = replies(t, invoice, invoice, { ...invoice, amount_sats: 1000 }, {});
  assert.deepEqual(await createInvoice(node, "", 250), invoice);
  assert.deepEqual(await createInvoice(node, key, 250), invoice);
  await assert.rejects(createInvoice(node, key, 250), { code: "invalid_response" });
  await assert.rejects(createInvoice(node, key, 250), { code: "invalid_response" });
  assert.deepEqual(JSON.parse(requests[0].body), { amount_sats: 250, purpose: "create" });
  assert.equal(requests[0].headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(requests[1].body), { amount_sats: 250, purpose: "topup" });
  assert.equal(requests[1].headers.Authorization, "Bearer " + key);
  for (const request of requests) {
    assert.equal(request.url, node + "/v1/balance/lightning/invoice");
    assert.equal(request.redirect, "error");
    assert.equal(request.referrerPolicy, "no-referrer");
  }
});

test("a mismatched QR is rejected even if the JSON amount matches", async (t) => {
  replies(t, { invoice_id: "id", bolt11: "lnbc5000n1test", amount_sats: 250, expires_at: 1950000000 });
  await assert.rejects(createInvoice(node, key, 250), { code: "invalid_response" });
});

test("recheck the exact balance and reservations before withdrawing", async (t) => {
  const info = (balance, reserved = 0) => ({ balance, total_spent: 0, reserved });
  const requests = replies(t, info(1001), info(1001), info(0), info(1001, 1));
  await checkWithdrawal(node, key, 1001);
  await assert.rejects(checkWithdrawal(node, key, 1000), /balance changed/);
  await assert.rejects(checkWithdrawal(node, key, 0), /balance changed/);
  await assert.rejects(checkWithdrawal(node, key, 1001), { code: "refund_ongoing_requests" });
  assert.equal(requests.length, 4);
  assert.ok(requests.every(r => r.method === "GET" && r.headers.Authorization === "Bearer " + key));
});

test("recovery only looks up the original payout and never falls back to an unguarded withdrawal", async (t) => {
  const id = crypto.randomUUID();
  const requests = replies(t, {}, {}, new Response("Not Found", { status: 404 }));
  await claimWithdrawal(node, key, id, { msats: 5000123, to: "test@example.org" });
  await claimWithdrawal(node, key, id);
  await assert.rejects(claimWithdrawal(node, key, null), { status: 404 });
  assert.deepEqual(requests.map(r => JSON.parse(r.body)), [
    { request_id: id, expected_msats: 5000123, lightning_address: "test@example.org" },
    { request_id: id },
    { request_id: null },
  ]);
  assert.ok(requests.every(r => r.url === node + "/v1/balance/refund/claim" && r.method === "POST"));
});

test("an incomplete balance cannot authorize a payout", async (t) => {
  replies(t, {}, null, { balance: 0, reserved: -1, total_spent: 0 });
  await assert.rejects(balanceInfo(node, key), { code: "invalid_response" });
  await assert.rejects(balanceInfo(node, key), { code: "invalid_response" });
  await assert.rejects(checkWithdrawal(node, key, 1000), { code: "invalid_response" });
});

test("settlement is monotonic, including missing keys, late payments and manual recovery", () => {
  const invoice = { state: "waiting", create: true, sats: 250 };
  const state = (status, from = "waiting", extra = {}) =>
    invoiceState({ ...invoice, state: from }, { status, ...extra });
  assert.equal(state("settlement_pending"), "landing");
  assert.equal(state("paid"), "landing");
  assert.equal(state("paid", "waiting", { api_key: "bad-key" }), "landing");
  assert.equal(state("pending", "landing"), "landing");
  assert.equal(state("expired", "landing"), "landing");
  assert.equal(state("reconciliation_required"), "stuck");
  assert.equal(state("pending", "stuck"), "stuck");
  assert.equal(state("pending", "expired"), "expired");
  assert.equal(state("paid", "expired", { api_key: key }), "paid");
  assert.equal(invoiceState({ ...invoice, create: false }, { status: "paid" }), "paid");
  assert.throws(() => state("unexpected"), { code: "invalid_response" });
  assert.throws(() => state("paid", "waiting", { amount_sats: 100 }), { code: "invalid_response" });
});
