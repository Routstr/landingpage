import type { Metadata } from "next";

export function pageMetadata(url: string, title: string, description: string, type: "article" | "website" = "website"): Metadata {
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type, url, title, description, siteName: "Routstr" },
    twitter: { card: "summary_large_image", title, description, creator: "@routstr" },
  };
}
