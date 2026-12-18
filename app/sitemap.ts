import type { MetadataRoute } from "next";
import fs from "node:fs";
import path from "node:path";
import { ORIGIN } from "@/lib/site-facts";
import { markdownPages } from "@/lib/markdown-content";
import type { MarketFacts } from "@/lib/market-facts";

/**
 * The URLs worth crawling: the editorial pages, each blog post, and the
 * markdown twin of every page that has one (so an agent can take the small
 * representation without negotiating).
 *
 * The model and provider detail pages are deliberately left out. There are
 * over a thousand of them and they change with the live network; they are
 * linked from /models and /providers, which are listed here.
 */

/** The twin does not need live prices, so a build that could not reach a node still lists it. */
const NO_MARKET: MarketFacts = {
  nodes: 0,
  models: 0,
  promptFloorSats: null,
  promptMedianSats: null,
  completionFloorSats: null,
  completionMedianSats: null,
  readOn: "",
};

type PostMeta = { slug?: string; date?: string };

function blogPosts(): PostMeta[] {
  try {
    const file = path.join(process.cwd(), "public", "blog", "index.json");
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    return Array.isArray(parsed) ? (parsed as PostMeta[]) : [];
  } catch {
    return [];
  }
}

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  const entries: MetadataRoute.Sitemap = [];

  for (const page of markdownPages(NO_MARKET)) {
    const href = page.path === "/" ? ORIGIN : `${ORIGIN}${page.path}`;
    entries.push({
      url: href,
      lastModified,
      changeFrequency: page.path === "/" ? "weekly" : "monthly",
      priority: page.path === "/" ? 1 : 0.8,
    });
    // The markdown twin: fewer tokens for a client that cannot negotiate.
    entries.push({
      url: `${ORIGIN}/md${page.path === "/" ? "/index" : page.path}.md`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.4,
    });
  }

  for (const post of blogPosts()) {
    if (typeof post.slug !== "string" || !post.slug) continue;
    const modified = post.date ? new Date(post.date) : lastModified;
    entries.push({
      url: `${ORIGIN}/blog/${post.slug}`,
      lastModified: Number.isNaN(modified.getTime()) ? lastModified : modified,
      changeFrequency: "yearly",
      priority: 0.6,
    });
  }

  return entries;
}
