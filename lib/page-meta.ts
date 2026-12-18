import type { Metadata } from "next";
import { ORIGIN } from "./site-facts.ts";
import { hasMarkdownTwin } from "./markdown-content.ts";

/**
 * The <head> links that point a client at the machine-readable versions of a
 * page: its canonical URL, its markdown twin, and the two index files.
 *
 * Only a page with a twin gets the markdown and index links; a detail page
 * (a model, a provider) declares its canonical URL and nothing it cannot back.
 *
 * @param path the page's path, "/" for the home page
 */
export function pageAlternates(path: string): Metadata["alternates"] {
  if (!hasMarkdownTwin(path)) return { canonical: path };
  return {
    canonical: path,
    types: {
      "text/markdown": [
        {
          url: path === "/" ? "/md/index.md" : `/md${path}.md`,
          title: "Markdown",
        },
      ],
      "text/plain": [
        { url: "/llms.txt", title: "llms.txt" },
        { url: "/llms-full.txt", title: "llms-full.txt" },
      ],
    },
  };
}

/** The absolute URL a schema or a canonical link should use for a path. */
export function pageUrl(path: string): string {
  return path === "/" ? ORIGIN : `${ORIGIN}${path}`;
}
