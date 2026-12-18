/**
 * JSON-LD for the site, built from lib/site-facts.ts and the build-time market.
 *
 * One @graph per page: an Organization with a ContactPoint and a ReserveAction,
 * the Service and Offer for each thing Routstr sells, an FAQPage over questions
 * that are visible on the page, and an editorial AggregateRating whose reviews
 * link to the posts they quote. Built on the server so a crawler that runs no
 * JavaScript still reads it.
 */

import type { MarketFacts } from "./market-facts.ts";
import {
  ENDORSEMENTS,
  FAQ,
  HOURS,
  ORIGIN,
  SERVICES,
  SAME_AS,
  SITE,
} from "./site-facts.ts";

type Json = Record<string, unknown>;

const SCHEMA = "https://schema.org";

/** ISO 8601 duration for a billing period: the offers here are metered, not monthly. */
export const BOOKING_PATH = "/book";

/** The home node the @graph hangs off, and the id every other node points at. */
const ORG_ID = `${ORIGIN}/#organization`;
const SITE_ID = `${ORIGIN}/#website`;
const SERVICE_ID = (key: string) => `${ORIGIN}/#service-${key}`;

function organization(): Json {
  return {
    "@type": "Organization",
    "@id": ORG_ID,
    name: SITE.name,
    alternateName: "Routstr AI",
    url: SITE.url,
    logo: {
      "@type": "ImageObject",
      url: SITE.logo,
      caption: "Routstr",
    },
    description: SITE.description,
    slogan: "AI is now permissionless, decentralized, private.",
    foundingDate: "2025",
    sameAs: SAME_AS,
    knowsAbout: [
      "AI inference",
      "OpenAI-compatible API",
      "Bitcoin Lightning",
      "Cashu eCash",
      "Nostr",
      "LLM routing",
    ],
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: SITE.email,
        url: `${ORIGIN}/capabilities`,
        availableLanguage: ["English"],
        areaServed: "Worldwide",
      },
      {
        "@type": "ContactPoint",
        contactType: "technical support",
        email: SITE.email,
        url: SITE.docs,
        availableLanguage: ["English"],
        areaServed: "Worldwide",
      },
    ],
    // A person can start with no conversation: the booking page is the way in.
    potentialAction: {
      "@type": "ReserveAction",
      name: "Start using Routstr",
      description:
        "Pick a node and an amount, pay a Lightning invoice, and receive an API key. No account, no call, no waiting.",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${ORIGIN}${BOOKING_PATH}`,
        actionPlatform: [
          `http://schema.org/DesktopWebPlatform`,
          `http://schema.org/MobileWebPlatform`,
        ],
      },
      result: { "@type": "Reservation", name: "A funded Routstr API key" },
    },
    // The automated service is open at every hour; say so rather than leave it blank.
    openingHoursSpecification: openingHours(),
    aggregateRating: aggregateRating(),
  };
}

export function openingHours(): Json {
  return {
    "@type": "OpeningHoursSpecification",
    dayOfWeek: HOURS.days.map((day) => `${SCHEMA}/${day}`),
    opens: HOURS.opens,
    closes: HOURS.closes,
    description: HOURS.note,
  };
}

/**
 * The editorial rating. It is a count of public posts the site already shows,
 * not a survey, and `description` says exactly what was counted so a reader is
 * not misled. Every review carries the URL it quotes.
 */
export function aggregateRating(): Json {
  const count = ENDORSEMENTS.length;
  const value = 5;
  return {
    "@type": "AggregateRating",
    ratingValue: value,
    bestRating: 5,
    worstRating: 1,
    ratingCount: count,
    reviewCount: count,
    itemReviewed: { "@id": ORG_ID },
    description: `Counts the ${count} public posts by people and projects who wrote about Routstr and are quoted on this site. It is an editorial count of endorsements, not a survey of all users.`,
  };
}

function reviews(): Json[] {
  return ENDORSEMENTS.map((post) => ({
    "@type": "Review",
    name: `Post by ${post.name}`,
    reviewBody: post.quote,
    url: post.url,
    ...(post.date ? { datePublished: post.date } : {}),
    author: {
      "@type": "Person",
      name: post.name,
      ...(post.platform === "x" && post.handle.startsWith("@")
        ? { sameAs: `https://x.com/${post.handle.slice(1)}` }
        : {}),
    },
    reviewRating: {
      "@type": "Rating",
      ratingValue: 5,
      bestRating: 5,
      worstRating: 1,
    },
    itemReviewed: { "@id": ORG_ID },
  }));
}

function website(): Json {
  return {
    "@type": "WebSite",
    "@id": SITE_ID,
    url: SITE.url,
    name: SITE.name,
    description: SITE.description,
    publisher: { "@id": ORG_ID },
    inLanguage: "en",
  };
}

/** What a metered service costs, as a UnitPriceSpecification per unit. */
function meteredOffer(
  service: string,
  unit: string,
  fromSats: number | undefined,
  readOn: string
): Json {
  return {
    "@type": "Offer",
    name: service,
    priceCurrency: "SAT",
    priceSpecification: {
      "@type": "UnitPriceSpecification",
      priceCurrency: "SAT",
      ...(fromSats !== undefined ? { price: fromSats } : {}),
      unitText: unit,
      description:
        fromSats !== undefined
          ? `From ${fromSats} sats ${unit} at the cheapest node, read on ${readOn}. Each node sets its own price.`
          : `Each node sets its own price in sats ${unit}. The prices page lists every one.`,
    },
    availability: `${SCHEMA}/InStock`,
    url: `${ORIGIN}/prices`,
    seller: { "@id": ORG_ID },
  };
}

function freeOffer(service: string): Json {
  return {
    "@type": "Offer",
    name: service,
    price: 0,
    priceCurrency: "USD",
    description: "Free and open source.",
    availability: `${SCHEMA}/InStock`,
    seller: { "@id": ORG_ID },
  };
}

function serviceNode(
  fact: (typeof SERVICES)[number],
  market: MarketFacts
): Json {
  const offer =
    fact.price.kind === "free"
      ? freeOffer(fact.name)
      : fact.price.kind === "metered"
        ? meteredOffer(
            fact.name,
            fact.price.unit,
            fact.price.unit.includes("input")
              ? market.promptFloorSats ?? undefined
              : market.completionFloorSats ?? undefined,
            market.readOn
          )
        : {
            "@type": "Offer",
            name: fact.name,
            priceCurrency: "SAT",
            description: fact.price.note,
            availability: `${SCHEMA}/InStock`,
            url: fact.url,
            seller: { "@id": ORG_ID },
          };

  return {
    "@type": "Service",
    "@id": SERVICE_ID(fact.key),
    name: fact.name,
    serviceType: fact.name,
    description: fact.summary,
    url: fact.url,
    provider: { "@id": ORG_ID },
    areaServed: "Worldwide",
    availableChannel: [
      {
        "@type": "ServiceChannel",
        serviceUrl: fact.url,
        availableLanguage: ["English"],
      },
    ],
    termsOfService: `${SITE.github}/landingpage`,
    hoursAvailable: openingHours(),
    offers: offer,
    ...(fact.key === "api" || fact.key === "book"
      ? {
          audience: {
            "@type": "Audience",
            audienceType:
              "Developers and AI agents that call an OpenAI-compatible API",
          },
        }
      : {}),
    ...(fact.key === "book" ? { potentialAction: bookAction() } : {}),
  };
}

/** What an agent does when it books: go to the page, pick, pay, keep the key. */
export function bookAction(): Json {
  return {
    "@type": "ReserveAction",
    name: "Book pay-per-request access",
    target: {
      "@type": "EntryPoint",
      urlTemplate: `${ORIGIN}${BOOKING_PATH}`,
      httpMethod: "GET",
      actionPlatform: [
        `http://schema.org/DesktopWebPlatform`,
        `http://schema.org/MobileWebPlatform`,
      ],
    },
    result: { "@type": "Reservation", name: "A funded Routstr API key" },
  };
}

export function faqPage(questions: typeof FAQ = FAQ): Json {
  return {
    "@type": "FAQPage",
    "@id": `${ORIGIN}/book#faq`,
    mainEntity: questions.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
}

export interface GraphOptions {
  /** The canonical URL of the page the graph is put on. */
  url: string;
  /** Questions to mark up, when the page shows them. */
  faq?: boolean;
  /** Services to include; all of them by default. */
  services?: readonly (typeof SERVICES)[number]["key"][];
  /** Reviews to include; the aggregate rating is always on the Organization. */
  reviews?: boolean;
}

/** The @graph for a page. Paste the result into a JSON.stringify by the caller. */
export function buildGraph(market: MarketFacts, options: GraphOptions): Json {
  const wanted = options.services;
  const graph: Json[] = [
    organization(),
    website(),
    ...(options.reviews ? reviews() : []),
    ...SERVICES.filter((fact) => !wanted || wanted.includes(fact.key)).map(
      (fact) => serviceNode(fact, market)
    ),
    ...(options.faq ? [faqPage()] : []),
  ];

  return {
    "@context": SCHEMA,
    "@graph": graph,
  };
}

/** The same graph, as the string a <script type="application/ld+json"> holds. */
export function graphJson(market: MarketFacts, options: GraphOptions): string {
  return JSON.stringify(buildGraph(market, options), null, 0).replace(
    /</g,
    "\\u003c"
  );
}
