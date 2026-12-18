import type { MetadataRoute } from "next";
import { ORIGIN } from "@/lib/site-facts";

/**
 * Named AI crawlers get an explicit group each, rather than falling through to
 * `*`. Routstr wants to be read, quoted and bought from by agents, so every
 * group allows the site — the point of naming them is that the policy is
 * deliberate and auditable, not that some are shut out.
 *
 * `Google-Extended`, `Applebot-Extended` and `CCBot` control training use of
 * the content rather than crawling; they are allowed here too. This is a copy
 * of the site's own public text, so training on it is the site's choice.
 */
const AI_CRAWLERS = [
  // OpenAI
  "GPTBot", "OAI-SearchBot", "ChatGPT-User",
  // Anthropic
  "ClaudeBot", "Claude-User", "Claude-SearchBot", "anthropic-ai",
  // Perplexity
  "PerplexityBot", "Perplexity-User",
  // training-use controls, not crawlers
  "Google-Extended", "Applebot-Extended",
  // everyone else that answers a question by reading a page
  "CCBot", "Amazonbot", "Bytespider", "meta-externalagent",
  "cohere-ai", "YouBot", "DuckAssistBot", "MistralAI-User",
];

/** Paths no crawler needs to walk: JSON endpoints and the Next internals. */
const DISALLOW = ["/api/", "/_next/", "/design/"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: DISALLOW,
      },
      // One group per crawler: a crawler follows the group that names it.
      ...AI_CRAWLERS.map((userAgent) => ({
        userAgent,
        allow: "/",
        disallow: DISALLOW,
      })),
    ],
    sitemap: `${ORIGIN}/sitemap.xml`,
    host: ORIGIN,
  };
}
