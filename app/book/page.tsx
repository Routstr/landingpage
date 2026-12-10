import type { Metadata } from "next";
import Link from "next/link";
import { SiteShell } from "@/components/layout/site-shell";
import { StructuredData } from "@/components/StructuredData";
import { Book } from "@/components/book/Book";
import { marketFacts } from "@/lib/market-facts";
import { pageAlternates } from "@/lib/page-meta";
import { FAQ, HOURS, ORIGIN, SITE } from "@/lib/site-facts";
import { BOOKING_PATH } from "@/lib/structured-data";
import "@/components/layout/pages.css";
import "./book.css";

const description =
  "Start using Routstr without an account: pick a node, pick an amount, pay a Lightning invoice, and the API key arrives when it is paid. No sign-up, no call, open at every hour.";

export const metadata: Metadata = {
  title: "Book access",
  description,
  alternates: pageAlternates(BOOKING_PATH),
  openGraph: {
    title: "Book access - Routstr",
    description,
    url: `${ORIGIN}${BOOKING_PATH}`,
  },
  twitter: { title: "Book access - Routstr", description },
};

/* Booking: the way in that finishes without a person. The page is also the
   machine-readable one — the form, the hours, the prices and the questions
   are all on it, so an agent reads the same facts a visitor does. */
export default async function BookPage() {
  const market = await marketFacts();
  const from = market.promptFloorSats;

  return (
    <SiteShell>
      <StructuredData url={`${ORIGIN}${BOOKING_PATH}`} services={["api", "book"]} faq reviews />
      <section className="pg bk-page">
        <p className="pg-label">Book access</p>
        <h1 className="pg-title">
          <span>
            <i>Start in</i>
          </span>{" "}
          <span>
            <i style={{ ["--i" as string]: 1 }}>a few minutes.</i>
          </span>
        </h1>
        <p className="pg-lede">
          Choose a node and an amount, pay its Lightning invoice, and the API key arrives when
          it is paid. No account, no email and no card; nothing to wait for a person to confirm.
        </p>

        <div className="bk-facts">
          <div>
            <small>When</small>
            <b>Any hour, every day</b>
            <span>{HOURS.note}</span>
          </div>
          <div>
            <small>What it costs</small>
            <b>
              {from !== null ? `From ${from} sats / 1M input tokens` : "Set by each node"}
            </b>
            <span>
              Pay only for the tokens you generate.{" "}
              <Link href="/prices">Every live price</Link>
            </span>
          </div>
          <div>
            <small>How to pay</small>
            <b>Lightning or Cashu</b>
            <span>From 1 sat. Unused sats can be taken out again.</span>
          </div>
        </div>

        <Book />

        <section className="bk-faq" aria-labelledby="bk-faq">
          <h2 id="bk-faq">Questions</h2>
          <dl>
            {FAQ.map((item) => (
              <div key={item.q}>
                <dt>{item.q}</dt>
                <dd>{item.a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="bk-agent" aria-labelledby="bk-agent">
          <h2 id="bk-agent">Booking from an agent</h2>
          <p>
            The page is only a convenience. The same booking is three calls to the node, and
            an agent can make them directly:
          </p>
          <pre>
            {`# 1. ask the node for an invoice\ncurl NODE/v1/balance/lightning/invoice \\\n  -H 'Content-Type: application/json' \\\n  -d '{"amount_sats":1000,"purpose":"create"}'\n\n# 2. pay it, then ask whether it is paid\ncurl NODE/v1/balance/lightning/invoice/ID/status\n\n# 3. the answer carries the key once the invoice is paid:\n#    {"status":"paid","api_key":"sk-..."}`}
          </pre>
          <p className="bk-hint">
            The machine-readable version of this page is at{" "}
            <Link href="/md/book.md">/md/book.md</Link>; the index of the whole site is at{" "}
            <a href="/llms.txt">/llms.txt</a>. The API reference is at{" "}
            <a href={SITE.docs}>docs.routstr.com</a>.
          </p>
        </section>
      </section>
    </SiteShell>
  );
}
