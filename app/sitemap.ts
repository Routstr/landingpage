import type { MetadataRoute } from "next";
import posts from "@/public/blog/index.json";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    "/", "/models", "/providers", "/prices", "/stats", "/topup",
    "/routstrd", "/capabilities", "/openclaw", "/roadmap", "/blog",
    ...posts.map(({ slug }) => `/blog/${slug}`),
  ];
  return paths.map((path) => ({ url: `https://routstr.com${path}` }));
}
