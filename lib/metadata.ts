import type { Metadata } from "next";
import { pageAlternates } from "./page-meta.ts";

/**
 * The metadata for a page, in one call: title, description, canonical URL and
 * social cards. `alternates` comes from pageAlternates, so a page that has a
 * markdown twin also declares it here instead of every call site repeating it.
 */
export function pageMetadata(
  url: string,
  title: string,
  description: string,
  type: "article" | "website" = "website"
): Metadata {
  return {
    title,
    description,
    alternates: pageAlternates(url),
    openGraph: { type, url, title, description, siteName: "Routstr" },
    twitter: { card: "summary_large_image", title, description, creator: "@routstr" },
  };
}
