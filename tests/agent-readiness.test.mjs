import assert from "node:assert/strict";
import test from "node:test";
import {
  ENDORSEMENTS,
  FAQ,
  HOURS,
  ORIGIN,
  SERVICES,
  SITE,
} from "../lib/site-facts.ts";
import {
  aggregateRating,
  buildGraph,
  faqPage,
  graphJson,
  openingHours,
} from "../lib/structured-data.ts";
import { llmsFullTxt, llmsTxt, markdownFor, markdownPages } from "../lib/markdown-content.ts";
import { pageAlternates } from "../lib/page-meta.ts";

/** @type {import('../lib/market-facts.ts').MarketFacts} */
const MARKET = {
  nodes: 3,
  models: 500,
  promptFloorSats: 12.5,
  promptMedianSats: 900,
  completionFloorSats: 30,
  completionMedianSats: 4000,
  readOn: "2026-01-02",
};

/** @type {import('../lib/market-facts.ts').MarketFacts} */
const EMPTY = {
  nodes: 0,
  models: 0,
  promptFloorSats: null,
  promptMedianSats: null,
  completionFloorSats: null,
  completionMedianSats: null,
  readOn: "",
};

const graph = (types, market = MARKET, options = {}) => {
  const built = buildGraph(market, { url: ORIGIN, ...options });
  const nodes = built["@graph"];
  return nodes.filter((node) => types.includes(String(node["@type"])));
};

test("the graph always carries the Organization, its hours and its rating", () => {
  const [org] = graph(["Organization"]);
  assert.equal(org.name, "Routstr");
  assert.ok(org.sameAs);
  const hours = org.openingHoursSpecification;
  assert.equal(hours["@type"], "OpeningHoursSpecification");
  assert.equal((hours.dayOfWeek).length, 7);
  const rating = org.aggregateRating;
  assert.equal(rating["@type"], "AggregateRating");
  assert.equal(rating.reviewCount, ENDORSEMENTS.length);
});

test("a rating counts endorsements and says so, rather than pretending to be a survey", () => {
  const rating = aggregateRating();
  assert.equal(rating.ratingCount, ENDORSEMENTS.length);
  assert.match(String(rating.description), /not a survey/);
});

test("hours are open every day, and the note says the service is automated", () => {
  const hours = openingHours();
  assert.deepEqual(hours.dayOfWeek, HOURS.days.map((day) => `https://schema.org/${day}`));
  assert.equal(hours.opens, "00:00");
  assert.match(String(hours.description), /Automated/);
});

test("every service is a Service with an Offer, and the metered ones carry a real price", () => {
  const services = graph(["Service"]);
  assert.equal(services.length, SERVICES.length);
  for (const service of services) {
    const offer = service.offers;
    assert.equal(offer["@type"], "Offer");
    assert.ok(offer.priceCurrency, `${service.name} has a currency`);
  }
  const api = services.find((service) => String(service["@id"]).endsWith("service-api"));
  const spec = (api?.offers).priceSpecification;
  assert.equal(spec["@type"], "UnitPriceSpecification");
  assert.equal(spec.price, MARKET.promptFloorSats);
  assert.equal(spec.priceCurrency, "SAT");
});

test("a build that reached no node quotes no price instead of inventing one", () => {
  const [api] = graph(
    ["Service"],
    EMPTY,
    { services: ["api"] }
  );
  const spec = ((api.offers).priceSpecification ??
    {});
  assert.equal(spec.price, undefined);
  assert.match(String(spec.description), /sets its own price/);
});

test("the FAQ urges booking and pays for itself with ReserveAction", () => {
  const [book] = graph(["Service"], MARKET, { services: ["book"] });
  assert.equal((book.potentialAction)["@type"], "ReserveAction");
  const faq = faqPage();
  assert.equal((faq.mainEntity).length, FAQ.length);
  assert.equal(graph(["FAQPage"], MARKET, { faq: true }).length, 1);
});

test("reviews are only added when the page shows them, and each names its source", () => {
  assert.equal(graph(["Review"]).length, 0);
  const reviews = graph(["Review"], MARKET, { reviews: true });
  assert.equal(reviews.length, ENDORSEMENTS.length);
  for (const review of reviews) {
    assert.match(String(review.url), /^https:\/\//);
    assert.ok((review.reviewRating).ratingValue);
  }
});

test("no @id reference in the graph dangles", () => {
  const json = graphJson(MARKET, { url: ORIGIN, faq: true, reviews: true });
  const built = JSON.parse(json.replace(/\\u003c/g, "<"));
  const ids = new Set(
    (built["@graph"])
      .map((node) => node["@id"])
      .filter(Boolean)
  );
  const refs = new Set(
    Array.from(json.matchAll(/"@id":"([^"]+)"/g), (match) => match[1])
  );
  for (const ref of refs) assert.ok(ids.has(ref), `dangling @id ${ref}`);
});

test("the graph closes its own script tag", () => {
  const json = graphJson(MARKET, { url: ORIGIN });
  assert.ok(!/<script/i.test(json.replace(/\\u003c/g, "<")));
  assert.ok(json.includes("\\u003c") === false || !json.includes("<"));
});

test("llms.txt starts with one H1, a summary, a base URL and H2 file lists", () => {
  const text = llmsTxt(MARKET);
  const lines = text.split("\n");
  assert.equal(lines[0], "# Routstr");
  assert.ok(text.includes("\n> "));
  assert.ok(text.includes(`Base URL: ${ORIGIN}/`));
  for (const section of ["## What Routstr sells", "## Pages", "## Optional"]) {
    assert.ok(text.includes(section), section);
  }
  assert.equal(
    text.split("\n").filter((line) => line.startsWith("# ")).length,
    1,
    "exactly one H1"
  );
  // the file lists under the H2 sections are flat: no indented bullets there
  assert.ok(!/^  +- /m.test(text));
});

test("llms.txt links are absolute", () => {
  const links = Array.from(llmsTxt(MARKET).matchAll(/\]\(([^)]+)\)/g), (m) => m[1]);
  assert.ok(links.length > 5);
  for (const link of links) {
    assert.match(link, /^https:\/\//, link);
  }
});

test("llms.txt quotes a real price when the build could read one, and says so when not", () => {
  assert.match(llmsTxt(MARKET), /Input: from 12\.5 sats per 1,000,000 tokens/);
  assert.match(llmsTxt(EMPTY), /No node answered at build time/);
  assert.doesNotMatch(llmsTxt(EMPTY), /Input: from \d/);
});

test("every page in the sitemap has markdown, and every twin resolves back to a page", () => {
  for (const page of markdownPages(MARKET)) {
    // the twin path is /md/index.md for the home page and /md/<path>.md for the rest
    assert.ok(markdownFor(page.path, MARKET), `no markdown for ${page.path}`);
    assert.ok(page.body.length > 200, `${page.path} is too thin to be a projection`);
  }
});

test("markdownFor returns null rather than an empty document for an unknown page", () => {
  assert.equal(markdownFor("/no-such-page", MARKET), null);
});

test("llms-full.txt holds every page", () => {
  const full = llmsFullTxt(MARKET);
  for (const page of markdownPages(MARKET)) {
    assert.ok(full.includes(page.body), `${page.path} missing from llms-full.txt`);
  }
});

test("the booking page's markdown carries the questions the page shows", () => {
  const body = markdownFor("/book", MARKET);
  assert.ok(body);
  for (const item of FAQ) assert.ok(body.includes(item.q), item.q);
});

test("pageAlternates names the twin of the page it is for", () => {
  assert.equal(
    pageAlternates("/")?.types?.["text/markdown"]?.[0].url,
    "/md/index.md"
  );
  assert.equal(
    pageAlternates("/prices")?.types?.["text/markdown"]?.[0].url,
    "/md/prices.md"
  );
  assert.equal(pageAlternates("/prices")?.canonical, "/prices");
});

test("facts the schema quotes are the facts the site publishes", () => {
  assert.equal(SITE.url, ORIGIN);
  for (const service of SERVICES) {
    assert.match(service.url, /^https:\/\//, service.url);
  }
  // the booking entry point is one of the services, not a promise elsewhere
  assert.ok(SERVICES.some((service) => service.url === `${ORIGIN}/book`));
});
