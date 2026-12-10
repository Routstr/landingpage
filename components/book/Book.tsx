"use client";

/**
 * Booking, without an account.
 *
 * What is "booked" here is a funded API key: choose a node, choose an amount,
 * pay the node's own Lightning invoice, and the key arrives when it is paid.
 * The whole task finishes without a human, so an agent that can drive a form
 * can finish it too — and the same steps are described at /md/book.md for an
 * agent that calls the node API directly instead.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "react-qr-code";
import { ArrowRight, Check, Copy, Loader2 } from "lucide-react";
import { ask, cleanNode, hostOf, NodeError, type Invoice, type InvoiceStatus } from "@/components/topup/node";
import { PUBLIC_NODES } from "@/lib/site-facts";

type Step = "choose" | "pay" | "done";

type Booking = {
  node: string;
  id: string;
  bolt11: string;
  sats: number;
  until: number;
  state: "waiting" | "paid" | "expired" | "stuck";
};

const AMOUNTS = [1000, 5000, 21000];
/** What a node takes in one top-up, at most. */
const MOST = 1_000_000;
/** Where a booking waits out a reload: a paid invoice can only return its key once. */
const KEPT = "routstr_booking";

const fmt = (n: number) => n.toLocaleString("en-US");

function load(): Booking | null {
  try {
    const raw = localStorage.getItem(KEPT);
    return raw ? (JSON.parse(raw) as Booking) : null;
  } catch {
    return null;
  }
}

function keep(booking: Booking | null) {
  try {
    if (booking) localStorage.setItem(KEPT, JSON.stringify(booking));
    else localStorage.removeItem(KEPT);
  } catch {
    // storage off: the flow still works, it just cannot survive a reload
  }
}

export function Book() {
  const [node, setNode] = useState(PUBLIC_NODES[0].url);
  const [address, setAddress] = useState("");
  const [amount, setAmount] = useState(1000);
  const [other, setOther] = useState("");
  const [pickOther, setPickOther] = useState(false);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const watching = useRef<string | null>(null);

  const typed = cleanNode(address);
  const target = typed ?? node;
  const otherOk = /^\d+$/.test(other.trim());
  const sats = pickOther ? (otherOk ? Number(other.trim()) : NaN) : amount;
  const amountOk = Number.isFinite(sats) && sats >= 1 && sats <= MOST;
  const step: Step = key ? "done" : booking && booking.state !== "expired" ? "pay" : "choose";

  // a booking in flight survives a reload: the node banks the sats either way
  useEffect(() => {
    setBooking(load());
  }, []);

  useEffect(() => {
    keep(booking);
  }, [booking]);

  const copy = async (what: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      window.setTimeout(() => setCopied(null), 1500);
    } catch {
      setSay("The clipboard is blocked; the text is selectable.");
    }
  };

  /** Watch the invoice until the node says it is paid, then take the key. */
  const watch = useCallback(async (at: string, id: string) => {
    if (watching.current === id) return;
    watching.current = id;
    try {
      const found = await ask<InvoiceStatus>(at, `/v1/balance/lightning/invoice/${id}/status`, {
        wait: 15_000,
      });
      if (found.status === "paid" && found.api_key) {
        setKey(found.api_key);
        setBooking((now) => (now ? { ...now, state: "paid" } : now));
      } else if (found.status === "expired") {
        setBooking((now) => (now ? { ...now, state: "expired" } : now));
      } else if (found.status === "reconciliation_required") {
        setBooking((now) => (now ? { ...now, state: "stuck" } : now));
      }
    } catch {
      // the node is unreachable for a moment: the next tick asks again
    } finally {
      watching.current = null;
    }
  }, []);

  useEffect(() => {
    if (!booking || booking.state !== "waiting") return;
    const tick = () => void watch(booking.node, booking.id);
    tick();
    const timer = window.setInterval(tick, 3000);
    return () => window.clearInterval(timer);
  }, [booking, watch]);

  const book = async () => {
    setSay(null);
    setBusy(true);
    try {
      const made = await ask<Invoice>(target, "/v1/balance/lightning/invoice", {
        body: { amount_sats: sats, purpose: "create" },
      });
      setBooking({
        node: target,
        id: made.invoice_id,
        bolt11: made.bolt11,
        sats: made.amount_sats,
        until: made.expires_at,
        state: "waiting",
      });
    } catch (error) {
      setSay(
        error instanceof NodeError
          ? `${hostOf(target)} said: ${error.message}`
          : `No answer from ${hostOf(target)}. Try another node.`
      );
    } finally {
      setBusy(false);
    }
  };

  const startOver = () => {
    setBooking(null);
    setKey(null);
    setSay(null);
  };

  return (
    <div className="bk">
      <ol className="bk-steps" aria-label="Steps">
        {(
          [
            ["choose", "Choose"],
            ["pay", "Pay"],
            ["done", "Key"],
          ] as const
        ).map(([id, label], i) => (
          <li key={id} data-now={step === id || undefined} data-done={
            (id === "choose" && step !== "choose") || (id === "pay" && step === "done") || undefined
          }>
            <i>{i + 1}</i>
            <span>{label}</span>
          </li>
        ))}
      </ol>

      {step === "choose" && (
        <form
          className="bk-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (amountOk) void book();
          }}
        >
          <fieldset className="bk-nodes">
            <legend>Which node</legend>
            <div className="bk-node-list">
              {PUBLIC_NODES.map((option) => (
                <label key={option.url} data-on={!typed && node === option.url ? "" : undefined}>
                  <input
                    type="radio"
                    name="node"
                    value={option.url}
                    checked={!typed && node === option.url}
                    onChange={() => {
                      setNode(option.url);
                      setAddress("");
                    }}
                  />
                  <b>{option.name}</b>
                  <span>{hostOf(option.url)}</span>
                </label>
              ))}
            </div>
            <label className="bk-other-node">
              <small>Or any other node&apos;s address</small>
              <input
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                placeholder="https://node.example.com"
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                aria-invalid={(address !== "" && !typed) || undefined}
              />
              {address !== "" && !typed && (
                <em role="alert">A full https address, or a .onion.</em>
              )}
            </label>
          </fieldset>

          <fieldset className="bk-amount">
            <legend>How many sats</legend>
            <div className="bk-chips" role="group" aria-label="Amount in sats">
              {AMOUNTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={!pickOther && amount === preset}
                  onClick={() => {
                    setAmount(preset);
                    setPickOther(false);
                  }}
                >
                  {fmt(preset)}
                </button>
              ))}
              {pickOther ? (
                <label className="bk-other-amount">
                  <input
                    autoFocus
                    inputMode="numeric"
                    aria-label="Other amount in sats"
                    placeholder="Sats"
                    value={other}
                    aria-invalid={(other !== "" && !otherOk) || undefined}
                    onChange={(event) => setOther(event.target.value.trim().slice(0, 12))}
                  />
                  <span>sats</span>
                </label>
              ) : (
                <button type="button" aria-pressed={false} onClick={() => setPickOther(true)}>
                  Other
                </button>
              )}
            </div>
            <p className="bk-hint">
              From 1 sat to {fmt(MOST)} in one booking. A request costs a fraction of a sat,
              so 1,000 sats lasts a long while.
            </p>
          </fieldset>

          <div className="bk-go">
            <button type="submit" className="bk-btn" disabled={!amountOk || busy}>
              {busy ? (
                <>
                  <Loader2 className="bk-spin" aria-hidden="true" /> Asking {hostOf(target)}
                </>
              ) : (
                <>
                  Get a Lightning invoice <ArrowRight aria-hidden="true" />
                </>
              )}
            </button>
            <p>
              No account, no email, no card. The key comes when the invoice is paid, usually
              within seconds.
            </p>
          </div>

          {say && (
            <p className="bk-say" role="alert">
              {say}
            </p>
          )}
        </form>
      )}

      {step === "pay" && booking && (
        <div className="bk-pay">
          <div className="bk-qr">
            <QRCode value={booking.bolt11.toUpperCase()} size={168} bgColor="transparent" fgColor="currentColor" />
          </div>
          <div className="bk-invoice">
            <p className="bk-label">
              {fmt(booking.sats)} sats on {hostOf(booking.node)}
            </p>
            {booking.state === "waiting" && (
              <p className="bk-wait">
                <Loader2 className="bk-spin" aria-hidden="true" />
                Waiting for the payment. This page keeps checking; you can close it and come
                back.
              </p>
            )}
            {booking.state === "expired" && (
              <p className="bk-say" role="alert">
                This invoice expired unpaid. Start again to get a fresh one.
              </p>
            )}
            {booking.state === "stuck" && (
              <p className="bk-say" role="alert">
                The node took the payment but has not finished it. Keep this invoice and ask
                the node&apos;s operator; this page keeps checking for the key.
              </p>
            )}
            <code className="bk-bolt">{booking.bolt11}</code>
            <div className="bk-pay-actions">
              <button type="button" onClick={() => void copy("bolt11", booking.bolt11)}>
                {copied === "bolt11" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                {copied === "bolt11" ? "Copied" : "Copy invoice"}
              </button>
              <a href={`lightning:${booking.bolt11}`}>Open in a wallet</a>
              <button type="button" onClick={startOver}>
                Start again
              </button>
            </div>
          </div>
        </div>
      )}

      {step === "done" && key && (
        <div className="bk-done">
          <p className="bk-label">
            <Check aria-hidden="true" /> Your key is ready
          </p>
          <code className="bk-key">{key}</code>
          <div className="bk-pay-actions">
            <button type="button" onClick={() => void copy("key", key)}>
              {copied === "key" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              {copied === "key" ? "Copied" : "Copy key"}
            </button>
            <button type="button" onClick={() => void copy("url", `${booking?.node ?? target}/v1`)}>
              {copied === "url" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              Copy base URL
            </button>
          </div>
          <pre className="bk-curl">
            {`curl ${booking?.node ?? target}/v1/chat/completions \\\n  -H 'Authorization: Bearer ${key.slice(0, 12)}…' \\\n  -H 'Content-Type: application/json' \\\n  -d '{"model":"MODEL_ID","messages":[{"role":"user","content":"Hello"}]}'`}
          </pre>
          <p className="bk-hint">
            The key is kept in this browser only. Add more sats any time on{" "}
            <Link href="/topup">Top-up</Link>, or take what is left out to a Lightning
            address.
          </p>
          <button type="button" className="bk-btn" onClick={startOver}>
            Book another <ArrowRight aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
