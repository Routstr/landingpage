/**
 * What Routstr is, in one place.
 *
 * The JSON-LD, /llms.txt, the markdown twins and the /book page all read from
 * here, so a fact is written once. Nothing here is measured at build time:
 * prices and counts live in lib/market-facts.ts, which may come back empty.
 *
 * Rules for this file: every claim must already be visible on the site or in
 * the public repos, and every URL must resolve. No invented numbers.
 */

export const ORIGIN = "https://routstr.com";

export const SITE = {
  name: "Routstr",
  url: ORIGIN,
  logo: `${ORIGIN}/icon.svg`,
  /** The one-line pitch, the same words as the homepage lede. */
  tagline:
    "Independent nodes sell AI models, your request takes the cheapest path, and you pay for it in sats.",
  description:
    "Routstr is a decentralized marketplace for AI inference. Independent nodes publish their prices over Nostr, any OpenAI-compatible client can call them, and every request is paid for in bitcoin — over Lightning or with a Cashu token. No account, no email, no card.",
  /** Where the service can be reached, in the order a person would try them. */
  email: "team@routstr.com",
  github: "https://github.com/Routstr",
  docs: "https://docs.routstr.com",
  chat: "https://chat.routstr.com",
  x: "https://x.com/routstrai",
  nostr:
    "https://njump.me/npub130mznv74rxs032peqym6g3wqavh472623mt3z5w73xq9r6qqdufs7ql29s",
  /** The node-operator guide, the page a person follows to start selling. */
  providerGuide: "https://docs.routstr.com/provider/quickstart/",
} as const;

export const SAME_AS = [SITE.github, SITE.x, SITE.nostr, SITE.docs, SITE.chat];

/**
 * Opening hours for a service that is a network, not a shop. The nodes answer
 * at any hour and no one staffs a counter, so the markup says exactly that:
 * open around the clock, every day, with a note saying why.
 */
export const HOURS = {
  days: [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
  ],
  opens: "00:00",
  closes: "23:59",
  note: "Automated service. Nodes answer requests at any hour; there are no staffed opening hours and no appointment is needed.",
} as const;

export type ServiceKey =
  | "api"
  | "daemon"
  | "teams"
  | "chat"
  | "sell"
  | "book";

export interface ServiceFact {
  key: ServiceKey;
  /** The name an agent shows a person. */
  name: string;
  /** One sentence: what it does. */
  summary: string;
  /** How it is paid for. */
  payment: string;
  /** The page a person or agent goes to to start. */
  url: string;
  /** What the price is, when it is fixed and known. */
  price:
    | { kind: "free" }
    /** A rate measured at build time from live nodes; `unit` says per what. */
    | { kind: "metered"; unit: string; fromSats?: number }
    | { kind: "node"; note: string };
}

export const SERVICES: ServiceFact[] = [
  {
    key: "api",
    name: "Pay-per-request AI inference API",
    summary:
      "An OpenAI-compatible chat completions API sold by independent nodes. Point any OpenAI SDK at a node, use a Cashu token or an API key as the key, and pay only for the tokens you generate.",
    payment:
      "Bitcoin Lightning (an invoice, paid to get an API key) or a Cashu eCash token sent on the request; change comes back with the answer.",
    url: `${ORIGIN}/topup`,
    price: { kind: "metered", unit: "per 1,000,000 input tokens" },
  },
  {
    key: "daemon",
    name: "routstrd",
    summary:
      "A local daemon that finds the cheapest node for the model you asked for, sends your agent's requests there, pays in sats, and moves to the next node when one fails.",
    payment:
      "Free and open source. It pays nodes from its own Lightning/Cashu wallet as you use it.",
    url: `${ORIGIN}/routstrd`,
    price: { kind: "free" },
  },
  {
    key: "teams",
    name: "Hosted routstrd for a team",
    summary:
      "Serve one routstrd to a whole team from a hosted instance: a bearer-token auth proxy with a Nostr key per member and per-member spending limits.",
    payment:
      "Self-hosted from the public repo, or run on your own server; members spend from the instance's wallet.",
    url: "https://github.com/Routstr/routstrd-remote",
    price: { kind: "free" },
  },
  {
    key: "chat",
    name: "Routstr Chat",
    summary:
      "A web chat with every listed model in one place. It pays the same nodes the API does, from a wallet in the browser.",
    payment: "Pay per message in sats from a Cashu or Lightning wallet.",
    url: SITE.chat,
    price: { kind: "node", note: "Priced per message by the node that serves it." },
  },
  {
    key: "sell",
    name: "Sell inference on Routstr",
    summary:
      "Put Routstr Core in front of any OpenAI-compatible backend, set your own prices, and announce the node over Nostr. It collects payment for every request it serves.",
    payment:
      "You set the price in sats per token and receive eCash at your mint, or Lightning payouts.",
    url: SITE.providerGuide,
    price: { kind: "free" },
  },
  {
    key: "book",
    name: "Start an account in minutes, without an account",
    summary:
      "The self-serve way in: pick a node, pick an amount, get a Lightning invoice, and the key arrives when the invoice is paid. No sign-up, no call, no waiting for a human.",
    payment: "Lightning or Cashu, from 1 sat.",
    url: `${ORIGIN}/book`,
    price: { kind: "metered", unit: "per 1,000,000 input tokens" },
  },
];

/**
 * Questions people actually ask before their first request. These are the same
 * questions /book shows on the page: FAQPage markup is only valid over text a
 * visitor can see.
 */
export const FAQ: { q: string; a: string }[] = [
  {
    q: "Do I need an account to use Routstr?",
    a: "No. There is no sign-up, no email and no card. A node gives you an API key for a Cashu token or for a paid Lightning invoice, and the key is the only thing you keep.",
  },
  {
    q: "How much does a request cost?",
    a: "Each node sets its own price in sats per token, and the site lists every price it can read. You pay for the tokens you actually generate: a request typically costs a fraction of a sat, and what you do not spend stays on your key.",
  },
  {
    q: "Can I use my existing OpenAI code?",
    a: "Yes. Every node speaks the OpenAI API at /v1. Change the base URL and use the Cashu token or key as the API key; the SDK and the model ids stay the same.",
  },
  {
    q: "How do I pay?",
    a: "Two rails. Pay a Lightning invoice to get an API key, or put a Cashu eCash token on the request; the change comes back in the response. Sats left on a key can be paid out to a Lightning address.",
  },
  {
    q: "What happens if a node goes down?",
    a: "routstrd and the SDK keep a list of nodes for each model. A node that fails sits out for a while and the next cheapest one takes the request, so a single node going offline does not stop your agent.",
  },
  {
    q: "Who runs the nodes?",
    a: "Independent operators. Anyone can run Routstr Core in front of a model and announce it on Nostr, and anyone can review a node. The providers page lists who is selling and what reviewers said.",
  },
  {
    q: "Can I sell my own models through Routstr?",
    a: "Yes. Run Routstr Core in front of any OpenAI-compatible backend (vLLM, Ollama, a hosted API), connect a Cashu mint, set your prices, and the node is listed as soon as it announces itself over Nostr.",
  },
  {
    q: "Is there a contract or a minimum spend?",
    a: "No subscription and no minimum. You add sats when you want them; at most a node takes 1,000,000 sats in one top-up, and unused sats can be taken out again.",
  },
];

/**
 * Public endorsements the site already shows. Used for the editorial rating:
 * the count is real and every entry links to the post, so nothing is claimed
 * that a reader cannot check. Not a survey, and described as such in markup.
 */
export const ENDORSEMENTS: {
  name: string;
  handle: string;
  quote: string;
  url: string;
  platform: "x" | "nostr";
  /** The day it was posted, where the URL carries it (X: the tweet id). */
  date?: string;
}[] = [
  {
    name: "jack",
    handle: "@jack",
    quote: "nostr+bitcoin+ai routstr.com",
    url: "https://x.com/jack/status/1925607683454869946",
    platform: "x",
    date: "2025-05-22",
  },
  {
    name: "calle",
    handle: "npub12rv5...sf485vg",
    quote:
      "This is incredible. AI chat pay per use. No accounts but instant and anonymous Bitcoin micro payments with Cashu.",
    url: "https://njump.me/nevent1qqszj3rsayzeguyu02lfph63xm4lrh38el73yq37zsnhc6vrqq5tkxqzypgdjn7zmpvqc6ptqud9gtutrcc6yq9s2z96h9dr80hss4wl9qwkx0u6nyh",
    platform: "nostr",
  },
  {
    name: "Cashu",
    handle: "@CashuBTC",
    quote: "With routstr, you can pay for AI services with Bitcoin using Cashu ecash.",
    url: "https://x.com/CashuBTC/status/1978042521625231844",
    platform: "x",
    date: "2025-10-14",
  },
  {
    name: "Juraj Bednar",
    handle: "@jurbed",
    quote:
      "The magic trick is routstr. It creates a brutal competitive marketplace for inference, where providers undercut each other on price.",
    url: "https://x.com/jurbed/status/2101954518804042189",
    platform: "x",
    date: "2026-09-21",
  },
  {
    name: "RoninHodler",
    handle: "@RoninHodler",
    quote:
      "The best AI models without creating an account, without giving your data, without a credit card, and paying only with Bitcoin. That already exists and it's called Routstr.",
    url: "https://x.com/RoninHodler/status/2079537336182772187",
    platform: "x",
    date: "2026-07-21",
  },
  {
    name: "Hamish MacEwan",
    handle: "@HamishMacEwan",
    quote:
      "Routstr brings the convenience of the OpenRouter experience to the permissionless, censorship-resistant world of Nostr and Bitcoin.",
    url: "https://x.com/HamishMacEwan/status/1952444259346636857",
    platform: "x",
    date: "2025-08-04",
  },
  {
    name: "Vitor Pamplona",
    handle: "npub1gcxz...qlfnj5z",
    quote: "routstr.com is the first app that has loaded my NIP-60 tokens correctly.",
    url: "https://njump.me/note1qtyuwpuzwls6ecjzqmahd4lu0rq9p63h5xuqta5xvs4zr43m2ygsvpmr3m",
    platform: "nostr",
  },
  {
    name: "ManiMe",
    handle: "npub1manl...qvyn9tn",
    quote:
      "Routstr just BLEW MY MIND. After stalling FOR A WEEK on KYC and rent seeking OpenRouter setup, I just discovered ZERO FRICTION and NOSTR NATIVE API access to a variety of AI models.",
    url: "https://njump.me/note1jmct8qpu0ya023msu7xxlk084fy5qcutrjas7djthn2zp25twuxqe7w2rm",
    platform: "nostr",
  },
  {
    name: "highperfocused",
    handle: "npub1fq8v...qntmzut",
    quote:
      "I'm currently hosting qwen3.5 122b locally on my home. You can give it a try via #routstr (an awesome project btw).",
    url: "https://njump.me/note1dspkyvxlr3t227r4xkjlezyuyj5gym3mu9vg3s4kk8aev7nn83fsk89zls",
    platform: "nostr",
  },
  {
    name: "DerOptimist",
    handle: "npub1hn9v...sfgtwc3",
    quote:
      "Social media on nostr is great, but projects like ZapStore, Routstr and White Noise are where Nostr really shines imo.",
    url: "https://njump.me/note1a46yytzc5skcerqcdc8e6973phku6a5hdxre7kczdx98u2lrjpsstuakuj",
    platform: "nostr",
  },
  {
    name: "hakkadaikon",
    handle: "npub1zqdn...suyk6mn",
    quote:
      "At a Japanese online study group I gave a short lightning talk explaining routstr. I'm really looking forward to the future of routstr.",
    url: "https://njump.me/note1tndg92zz7rkvswy9vsdd7venqj0jalyxaut67qzgtes95g9dv0sszumc54",
    platform: "nostr",
  },
  {
    name: "npub1ak68...xy8fx",
    handle: "npub1ak68...xy8fx",
    quote:
      "When you run your own routstr AI proxy on your own private vps, self host your own chat client and send cashu from your own client to your own proxy, you privately query AI over tor.",
    url: "https://nostr.eu/nevent1qqs24ymyjlp730qgf2nrj7utk3kf8m08xsrmftxdk5d60ln92tgsvvqzyrkmgup8z2t6cknp7fml8ng5me2vvl44enfqauxemu5muxrgtwcqgx6yq3l",
    platform: "nostr",
  },
];

/** The pages an agent should know about, with what each one answers. */
export const PAGES: { path: string; title: string; blurb: string }[] = [
  {
    path: "/",
    title: "Home",
    blurb: "What Routstr is, how a request is routed, and how it is paid for.",
  },
  {
    path: "/book",
    title: "Book access",
    blurb:
      "Start using Routstr without an account: choose a node and an amount, then pay a Lightning invoice.",
  },
  {
    path: "/prices",
    title: "Prices",
    blurb:
      "Every model's price at every node, compared with the list price, and which nodes apps are approved to route to.",
  },
  {
    path: "/models",
    title: "Models",
    blurb: "The models on sale, their context windows and their prices.",
  },
  {
    path: "/providers",
    title: "Providers",
    blurb: "The independent nodes, who runs them, and what reviewers said.",
  },
  {
    path: "/capabilities",
    title: "Capabilities",
    blurb:
      "What the network can do, with the exact request that does it: keys, per-request payment, routing, Tor, sealed enclaves, Nostr discovery, teams and selling.",
  },
  {
    path: "/routstrd",
    title: "routstrd",
    blurb:
      "The local daemon that puts an agent on the cheapest node: install, onboard, top up.",
  },
  {
    path: "/topup",
    title: "Top-up",
    blurb:
      "Add sats to a key by Lightning or Cashu, or take what is left out to a Lightning address.",
  },
  {
    path: "/stats",
    title: "Stats",
    blurb: "Requests served, tokens, and sats spent across the nodes that report.",
  },
  {
    path: "/openclaw",
    title: "OpenClaw",
    blurb: "Run the OpenClaw agent on a machine that pays for its own model calls.",
  },
  {
    path: "/roadmap",
    title: "Roadmap",
    blurb: "What is shipped and what comes next, RIP by RIP.",
  },
  {
    path: "/blog",
    title: "Blog",
    blurb: "Guides and release notes, each also published as markdown.",
  },
];

/** The known public nodes the booking form offers. Any other address can be typed. */
export const PUBLIC_NODES: { url: string; name: string }[] = [
  { url: "https://api.nonkycai.com", name: "nonkycai" },
  { url: "https://routstr.otrta.me", name: "otrta" },
  { url: "https://ai.redsh1ft.com", name: "redsh1ft" },
  { url: "https://privateprovider.xyz", name: "privateprovider" },
];
