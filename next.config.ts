import type { NextConfig } from "next";

/**
 * An agent asks for markdown with `Accept: text/markdown`. The rewrite sends
 * that request to the page's markdown twin (/md/prices.md for /prices) at the
 * same URL, and `Vary: Accept` on every response keeps a shared cache from
 * handing one representation to a client that asked for the other.
 *
 * Only an explicit `text/markdown` selects the twin. A wildcard accept header
 * — what curl and a browser send — still gets the HTML, so nobody is shown
 * raw markdown.
 */
const markdownNegotiation = async (): Promise<{
  beforeFiles: { source: string; has: { type: "header"; key: string; value: string }[]; destination: string }[];
  afterFiles: never[];
  fallback: never[];
}> => ({
  beforeFiles: [
    // The home page's twin has a name of its own, so match it apart.
    {
      source: "/",
      has: [{ type: "header", key: "accept", value: ".*text/markdown.*" }],
      destination: "/md/index.md",
    },
    // A route of one segment at most. Blog posts (/blog/slug) are left to the
    // HTML: their markdown source is already served at /blog/slug.md.
    {
      source: "/:path((?!md|_next|api|llms|llms-full|sitemap|robots|favicon|icon|blog).*)",
      has: [{ type: "header", key: "accept", value: ".*text/markdown.*" }],
      destination: "/md/:path.md",
    },
  ],
  afterFiles: [],
  fallback: [],
});

const nextConfig: NextConfig = {
  // Pin the workspace root. Without this, Next/Turbopack walks up, finds the
  // stray /home/user/package-lock.json and infers /home/user as the workspace
  // root — then it tries to index/watch the whole home dir (~3.8M files).
  turbopack: {
    root: __dirname,
  },
  rewrites: markdownNegotiation,
  async headers() {
    /**
     * Discovery, before a client parses anything: `describedby` points at the
     * curated description of the site (RFC 8288). The `alternate` markdown
     * link is declared per page in the <head> instead, where it can name the
     * twin of the URL that was actually requested.
     */
    const link = '</llms.txt>; rel="describedby"; type="text/plain"';

    return [
      {
        // Every representation of a URL declares the same Vary value.
        source: "/:path*",
        headers: [
          { key: "Vary", value: "Accept" },
          { key: "Link", value: link },
        ],
      },
      // The twin is already typed by its route handler; Vary is all it needs.
      {
        source: "/md/:path*",
        headers: [{ key: "Vary", value: "Accept" }],
      },
      {
        source: "/llms.txt",
        headers: [{ key: "Content-Type", value: "text/plain; charset=utf-8" }],
      },
      {
        source: "/llms-full.txt",
        headers: [{ key: "Content-Type", value: "text/plain; charset=utf-8" }],
      },
    ];
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "pbs.twimg.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "github.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "unavatar.io",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "image.nostr.build",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "blossom.primal.net",
        port: "",
        pathname: "/**",
      },
    ],
  },
};

export default nextConfig;
