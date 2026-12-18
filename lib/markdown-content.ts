/**
 * Markdown for agents.
 *
 * Every page that has a text representation gets one here, written as markup
 * (headings, lists, links) rather than scraped out of the HTML. /llms.txt, the
 * .md twins under /md/ and the content-negotiated answers all read from
 * `markdownFor`, so a copy edit lands in every representation at once.
 */

import type { MarketFacts } from "./market-facts.ts";
import { FAQ, PAGES, SERVICES, SITE, ORIGIN, ENDORSEMENTS } from "./site-facts.ts";
import { BOOKING_PATH } from "./structured-data.ts";

const money = (sats: number | null) =>
  sats === null ? null : `${Math.round(sats * 100) / 100} sats`;

/** Front matter an agent can parse without reading the body. */
function head(title: string, path: string, summary: string): string {
  return [
    `# ${title}`,
    "",
    `> ${summary}`,
    "",
    `- Site: ${SITE.name} (${ORIGIN})`,
    `- Page: ${ORIGIN}${path}`,
    `- Machine-readable: ${ORIGIN}/llms.txt · this page as markdown: ${ORIGIN}/md${path === "/" ? "/index" : path}.md`,
    "",
  ].join("\n");
}

function priceLines(market: MarketFacts): string[] {
  const lines = [
    "## Prices",
    "",
    "Each node sets its own price in sats. The site reads them live; these are the numbers from the last build.",
    "",
  ];
  if (market.models === 0) {
    lines.push(
      "- No node answered at build time, so no price is quoted here.",
      `- Every current price: ${ORIGIN}/prices`,
      ""
    );
    return lines;
  }
  lines.push(
    `- Models with a sats price at build: ${market.models}, across ${market.nodes} answering nodes.`,
    `- Input: from ${money(market.promptFloorSats)} per 1,000,000 tokens; median ${money(market.promptMedianSats)}.`,
    `- Output: from ${money(market.completionFloorSats)} per 1,000,000 tokens; median ${money(market.completionMedianSats)}.`,
    `- A top-up is from 1 sat to 1,000,000 sats on a node; unused sats can be taken out to a Lightning address.`,
    `- Every model at every node: ${ORIGIN}/prices`,
    ""
  );
  return lines;
}

function serviceLines(): string[] {
  return [
    "## What Routstr sells",
    "",
    ...SERVICES.flatMap((fact) => [
      `### ${fact.name}`,
      "",
      fact.summary,
      "",
      `- Payment: ${fact.payment}`,
      `- Start: ${fact.url}`,
      "",
    ]),
  ];
}

function faqLines(): string[] {
  return ["## Questions", "", ...FAQ.flatMap((item) => [`### ${item.q}`, "", item.a, ""])];
}

function pageLines(market: MarketFacts): string[] {
  return [
    "## Pages",
    "",
    ...PAGES.map((page) => `- [${page.title}](${ORIGIN}${page.path}): ${page.blurb}`),
    "",
    "## Elsewhere",
    "",
    `- [Documentation](${SITE.docs}): install guides, the API reference and the node-operator quickstart.`,
    `- [Chat](${SITE.chat}): every listed model in the browser.`,
    `- [GitHub](${SITE.github}): Routstr Core, routstrd, the SDK and this site, all open source.`,
    `- [Provider quickstart](${SITE.providerGuide}): run a node and start selling.`,
    "",
    market.models > 0
      ? `Prices read on ${market.readOn}.`
      : "No node answered when these pages were built.",
    "",
  ];
}

function home(market: MarketFacts): string {
  return [
    head("Routstr", "/", SITE.description),
    "## How it works",
    "",
    "1. **Nodes list themselves.** Independent operators run Routstr Core in front of a model API and announce the node over Nostr, with the models they sell and their price in sats for each.",
    "2. **A request takes the cheapest path.** routstrd and the SDK keep the node list for each model and send the request to the cheapest one that passed review, moving on to the next when a node fails.",
    "3. **You pay per request.** Pay a Lightning invoice to get an API key, or put a Cashu token on the request. The change comes back with the answer. There is no account, no email and no card.",
    "",
    "Any node speaks the OpenAI API, so an existing OpenAI SDK works by changing the base URL and using the token as the API key.",
    "",
    "## Start",
    "",
    `- Book access with no account: ${ORIGIN}${BOOKING_PATH}`,
    `- Install the daemon: ${ORIGIN}/routstrd`,
    `- Call a node directly: ${ORIGIN}/capabilities (each capability shows the request that does it)`,
    "",
    ...serviceLines(),
    ...priceLines(market),
    ...pageLines(market),
  ].join("\n");
}

function booking(market: MarketFacts): string {
  return [
    head(
      "Book access to Routstr",
      BOOKING_PATH,
      "Start using Routstr without an account: choose a node and an amount, pay a Lightning invoice, and the API key arrives when it is paid."
    ),
    "## What booking does",
    "",
    `1. Choose a node from the list, or type the address of any other node.`,
    `2. Choose an amount in sats, from 1 to 1,000,000.`,
    `3. Take the Lightning invoice and pay it from any wallet.`,
    `4. The node returns an API key as soon as the invoice is paid; the page shows it and keeps it in the browser.`,
    "",
    "Nothing is booked in advance and no appointment is needed: the service is automated and answers at any hour. What is bought is a funded API key.",
    "",
    `- Book: ${ORIGIN}${BOOKING_PATH}`,
    `- The same flow, with an existing key: ${ORIGIN}/topup`,
    `- The node API the page calls: ${SITE.docs}`,
    "",
    ...priceLines(market),
    ...faqLines(),
    ...pageLines(market),
  ].join("\n");
}

function capabilities(): string {
  return [
    head(
      "Capabilities",
      "/capabilities",
      "What the Routstr network can do, with the request that does it."
    ),
    "## In one line each",
    "",
    "- **No account.** A node gives an API key for a Cashu token or a paid Lightning invoice.",
    "- **Pay per request.** Put a Cashu token on the request and the change comes back with the answer; sats left on a key can be paid out to a Lightning address.",
    "- **One API.** Every node speaks the OpenAI API at /v1, so an existing SDK works unchanged.",
    "- **Routing around failure.** Node lists are kept per model; a node that fails sits out and the next takes the request.",
    "- **Privacy.** Nodes are reachable over Tor, and some run models inside sealed enclaves (TEE) with attested code.",
    "- **Discovery over Nostr.** Nodes announce themselves and are reviewed by anyone; no central registry.",
    "- **Teams.** routstrd-remote serves one daemon to a team with a bearer token and a Nostr key per member.",
    "- **Selling.** Run Routstr Core in front of a model, set a price, and it is listed.",
    "",
    "## The requests",
    "",
    "Get a key with a Cashu token:",
    "",
    "```bash",
    "curl https://node.example.com/v1/balance/create \\",
    "  -H 'Content-Type: application/json' \\",
    '  -d \'{ "initial_balance_token": "cashuB..." }\'',
    "```",
    "",
    "Get a key by Lightning:",
    "",
    "```bash",
    "curl https://node.example.com/v1/balance/lightning/invoice \\",
    "  -H 'Content-Type: application/json' \\",
    '  -d \'{ "amount_sats": 1000, "purpose": "create" }\'',
    "```",
    "",
    "Ask for a completion, paying with the key:",
    "",
    "```bash",
    "curl https://node.example.com/v1/chat/completions \\",
    "  -H 'Authorization: Bearer sk-...' \\",
    "  -H 'Content-Type: application/json' \\",
    '  -d \'{ "model": "MODEL_ID", "messages": [{ "role": "user", "content": "Hello" }] }\'',
    "```",
    "",
    "Ask for a completion, paying with a token on the request:",
    "",
    "```bash",
    "curl https://node.example.com/v1/chat/completions \\",
    "  -H 'X-Cashu: cashuB...' \\",
    "  -H 'Content-Type: application/json' \\",
    '  -d \'{ "model": "MODEL_ID", "messages": [{ "role": "user", "content": "Hello" }] }\'',
    "```",
    "",
    `The full page, with the model ids and prices filled in from the live network: ${ORIGIN}/capabilities`,
    "",
    ...pageLines({
      nodes: 0,
      models: 0,
      promptFloorSats: null,
      promptMedianSats: null,
      completionFloorSats: null,
      completionMedianSats: null,
      readOn: "",
    }),
  ].join("\n");
}

function routstrd(): string {
  return [
    head(
      "routstrd",
      "/routstrd",
      "A local daemon that finds the cheapest Routstr node for the model you asked for, sends your agent's requests there, and pays it in sats."
    ),
    "## Install",
    "",
    "```bash",
    "bun install -g routstrd   # or the installer below",
    "routstrd onboard",
    "routstrd receive 2100",
    "```",
    "",
    `The installer: ${ORIGIN}/routstrd (section Install)`,
    "",
    "## Integrate a coding agent",
    "",
    "`routstrd onboard` sets one up. The flags that skip the menu: `--claude-code`, `--opencode`, `--pi-agent`, `--openclaw`, `--hermes`. Later:",
    "",
    "```bash",
    "routstrd clients add --claude-code",
    "routstrd clients add --opencode",
    "```",
    "",
    "## Daily use",
    "",
    "```bash",
    "routstrd start    # the daemon, on 127.0.0.1:8008 by default",
    "routstrd balance  # sats left",
    "routstrd top      # the terminal dashboard",
    "routstrd stop",
    "```",
    "",
    "The daemon listens on 127.0.0.1:8008 and is unauthenticated: do not expose it publicly without routstrd-remote.",
    "",
    "## For a team",
    "",
    `routstrd-remote puts one daemon behind a bearer token with a Nostr key per member: https://github.com/Routstr/routstrd-remote`,
    "",
    `An agent-facing onboarding guide, with the same steps: ${ORIGIN}/llms.txt and ${SITE.github}/landingpage/blob/main/public/AGENTS.md`,
    "",
    ...pageLines({
      nodes: 0,
      models: 0,
      promptFloorSats: null,
      promptMedianSats: null,
      completionFloorSats: null,
      completionMedianSats: null,
      readOn: "",
    }),
  ].join("\n");
}

function prices(market: MarketFacts): string {
  return [
    head(
      "Prices",
      "/prices",
      "Every model's price at every live node, compared with the list price, and which nodes apps are approved to route to."
    ),
    "## How a price is made",
    "",
    "A node publishes a price in sats per token for each model it serves, split into input (prompt), output (completion) and a cache-read rate. A request is billed on the tokens it uses, so the price of a request depends on its length.",
    "",
    ...priceLines(market),
    "",
    "## Approved nodes",
    "",
    "Any node can announce itself. Apps built on the Routstr SDK send a model's request to the cheapest node that a reviewer has approved, so reviews are part of the price you actually get.",
    "",
    `The live table, with the comparison against the list price: ${ORIGIN}/prices`,
    "",
    ...pageLines(market),
  ].join("\n");
}

function generic(title: string, path: string, summary: string, body: string[], market: MarketFacts): string {
  return [head(title, path, summary), ...body, ...pageLines(market)].join("\n");
}

const GENERIC: Record<
  string,
  { title: string; summary: string; body: string[] }
> = {
  "/models": {
    title: "Models",
    summary: "The models on sale across the network, their context windows, and their prices.",
    body: [
      "## What is listed",
      "",
      "Every node publishes the models it serves. The site reads those lists, merges them, and shows each model with its cheapest node and its context window.",
      "",
      `- The live list: ${ORIGIN}/models`,
      `- The same models priced side by side: ${ORIGIN}/prices`,
    ],
  },
  "/providers": {
    title: "Providers",
    summary: "The independent nodes that sell inference, who runs them, and what reviewers said.",
    body: [
      "## Who is selling",
      "",
      "Nodes are announced over Nostr and reviewed by anyone who wants to. A node can be reached over Tor, pay out to a Lightning address, and run models inside a sealed enclave.",
      "",
      `- The live list: ${ORIGIN}/providers`,
      `- Run one yourself: ${SITE.providerGuide}`,
    ],
  },
  "/stats": {
    title: "Stats",
    summary: "Requests served, tokens, and sats spent across the nodes that report them.",
    body: [
      "## What is counted",
      "",
      "Nodes that report usage publish signed daily totals. The page sums them, so the numbers are the network's own reports rather than an estimate.",
      "",
      `- The live charts: ${ORIGIN}/stats`,
    ],
  },
  "/topup": {
    title: "Top-up",
    summary:
      "Add sats to a Routstr API key by Lightning or Cashu, get a new key, or take the sats out again.",
    body: [
      "## What it does",
      "",
      "A key lives on one node. Pick the node, pay its own Lightning invoice or paste a Cashu token, and the sats are added to that key. What is left can be paid out to a Lightning address.",
      "",
      `- Top up an existing key: ${ORIGIN}/topup`,
      `- Start without a key: ${ORIGIN}${BOOKING_PATH}`,
    ],
  },
  "/roadmap": {
    title: "Roadmap",
    summary: "What Routstr has shipped and what comes next, RIP by RIP.",
    body: [
      "## How it is organised",
      "",
      "The work is cut into RIPs (Routstr Improvement Proposals), each one a piece of the protocol or the product, with the milestones under it.",
      "",
      `- The live roadmap: ${ORIGIN}/roadmap`,
    ],
  },
  "/blog": {
    title: "Blog",
    summary: "Guides and release notes for Routstr, each also published as markdown.",
    body: [
      "## Posts",
      "",
      "Each post has a markdown source at `/blog/<slug>.md` and a human page at `/blog/<slug>`.",
      "",
      `- The index: ${ORIGIN}/blog`,
    ],
  },
  "/design": {
    title: "Design",
    summary: "The site's own design language: colour, type, buttons, cards and motion.",
    body: [
      "## Why it is public",
      "",
      "The components and tokens the site is built from are documented, so anything made for Routstr can look like Routstr.",
      "",
      `- The section: ${ORIGIN}/design`,
    ],
  },
  "/openclaw": {
    title: "OpenClaw",
    summary: "Running the OpenClaw agent on a machine paid for by Routstr.",
    body: [
      "## Setting it up",
      "",
      "The scripts on this site install OpenClaw and point it at Routstr for its model calls, with a wallet that pays per request.",
      "",
      `- The page: ${ORIGIN}/openclaw`,
    ],
  },
};

export type MarkdownPage = {
  /** The path it answers on, "/" for the home page. */
  path: string;
  title: string;
  body: string;
};

/** Every page that has a markdown twin, keyed by its path. */
export function markdownPages(market: MarketFacts): MarkdownPage[] {
  const pages: MarkdownPage[] = [
    { path: "/", title: "Routstr", body: home(market) },
    { path: BOOKING_PATH, title: "Book access", body: booking(market) },
    { path: "/capabilities", title: "Capabilities", body: capabilities() },
    { path: "/routstrd", title: "routstrd", body: routstrd() },
    { path: "/prices", title: "Prices", body: prices(market) },
  ];
  for (const [path, page] of Object.entries(GENERIC)) {
    pages.push({
      path,
      title: page.title,
      body: generic(page.title, path, page.summary, page.body, market),
    });
  }
  return pages;
}

/**
 * The markdown for a page: "/" and "/book" and the rest, and the blog's posts,
 * which are already written as markdown in public/blog.
 */
export function markdownFor(path: string, market: MarketFacts): string | null {
  const clean = `/${path.replace(/^\/+|\/+$/g, "")}`;
  const found = markdownPages(market).find((page) => page.path === clean);
  return found ? found.body : null;
}

/** /llms.txt: the index of the above, in the shape the proposal describes. */
export function llmsTxt(market: MarketFacts): string {
  const lines = [
    `# ${SITE.name}`,
    "",
    `> ${SITE.description}`,
    "",
    `Base URL: ${ORIGIN}/`,
    "",
    "Routstr is a marketplace for AI inference. Independent nodes sell the models, an OpenAI-compatible request takes the cheapest path, and it is paid for in sats. There are no accounts: a Cashu token or a paid Lightning invoice is the credential.",
    "",
    "An agent that is asked to use, buy or evaluate Routstr should:",
    "",
    `1. Read the prices at ${ORIGIN}/prices before quoting a cost. They are set by each node and change.`,
    `2. To start, go to ${ORIGIN}${BOOKING_PATH}: pick a node and an amount, pay the Lightning invoice, and take the key. No account and no appointment is needed; the service answers at any hour.`,
    `3. To call it, treat any node as an OpenAI-compatible base URL, with the key as the API key or a Cashu token as the X-Cashu header.`,
    "",
    ...priceLines(market),
    "## What Routstr sells",
    "",
    ...SERVICES.map(
      (fact) => `- [${fact.name}](${fact.url}): ${fact.summary} Payment: ${fact.payment}`
    ),
    "",
    "## Pages",
    "",
    ...PAGES.map((page) => `- [${page.title}](${ORIGIN}${page.path}): ${page.blurb}`),
    "",
    "## Markdown and machine-readable",
    "",
    `- [llms.txt](${ORIGIN}/llms.txt): this file.`,
    `- [llms-full.txt](${ORIGIN}/llms-full.txt): the text of the pages above in one file.`,
    `- [Sitemap](${ORIGIN}/sitemap.xml): every indexable URL.`,
    `- [robots.txt](${ORIGIN}/robots.txt): crawl rules, including named AI crawlers.`,
    `- Any page here answers \`Accept: text/markdown\` with its markdown, and has a twin at \`/md<path>.md\`.`,
    "",
    "## Elsewhere",
    "",
    `- [Documentation](${SITE.docs})`,
    `- [Chat](${SITE.chat})`,
    `- [GitHub](${SITE.github})`,
    `- [Agent onboarding (AGENTS.md)](${SITE.github}/landingpage/blob/main/public/AGENTS.md)`,
    "",
    "## Optional",
    "",
    ...FAQ.map((item) => `- **${item.q}** ${item.a}`),
    "",
  ];
  return lines.join("\n");
}

/** /llms-full.txt: the whole projection, one file, for a client that wants it all at once. */
export function llmsFullTxt(market: MarketFacts): string {
  return [
    `# ${SITE.name} — full text`,
    "",
    `> ${SITE.description}`,
    "",
    `Every page below is also served on its own. Prices were read on ${market.readOn || "the last build"}.`,
    "",
    ...markdownPages(market).map((page) => `---\n\n${page.body}`),
  ].join("\n");
}

/** Sitemap entries: the site's pages, plus the twins that are worth crawling. */
export function sitemapPaths(): string[] {
  return PAGES.map((page) => page.path);
}

/** Whether a path has a markdown twin, without building the markdown to find out. */
export function hasMarkdownTwin(path: string): boolean {
  const clean = path === "/" ? "/" : `/${path.replace(/^\/+|\/+$/g, "")}`;
  return clean === "/" || GENERIC_PATHS.has(clean) || clean === BOOKING_PATH;
}

/** The paths that are written out in this file rather than read from a file. */
const GENERIC_PATHS = new Set([
  "/capabilities",
  "/routstrd",
  "/prices",
  ...Object.keys(GENERIC),
]);

export const ALL_ENDORSEMENTS = ENDORSEMENTS;
