import { marketFacts } from "@/lib/market-facts";
import { markdownFor, markdownPages } from "@/lib/markdown-content";

/**
 * The markdown twin of a page: /md/index.md, /md/book.md, /md/prices.md.
 *
 * Two ways in. A client that sends `Accept: text/markdown` is rewritten here
 * by next.config.ts, so the URL it asked for answers in markdown with
 * `Vary: Accept`. A client that cannot negotiate can ask for this path
 * directly, which needs no cooperation at all.
 */

export const dynamic = "force-static";

export function generateStaticParams(): { path: string[] }[] {
  // Prices are not read here: the twins are listed from the page list alone,
  // so a build that could not reach a node still produces every twin.
  return markdownPages({
    nodes: 0,
    models: 0,
    promptFloorSats: null,
    promptMedianSats: null,
    completionFloorSats: null,
    completionMedianSats: null,
    readOn: "",
  })
    .map((page) => page.path)
    .map((path) => ({
      path: path === "/" ? ["index.md"] : `${path.replace(/^\//, "")}.md`.split("/"),
    }));
}

const HEADERS = {
  "Content-Type": "text/markdown; charset=utf-8",
  // The same URL answers HTML too: a shared cache must key on the header.
  Vary: "Accept",
  "Cache-Control": "public, max-age=0, must-revalidate",
} as const;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ path?: string[] }> }
) {
  const { path } = await params;
  const asked = `/${(path ?? []).join("/")}`;
  if (!asked.endsWith(".md")) {
    return new Response("Not found\n", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  // /md/index.md is the home page; /md/book.md is /book.
  const pagePath = asked.replace(/\.md$/, "").replace(/^\/index$/, "/");
  const body = markdownFor(pagePath, await marketFacts());
  if (!body) {
    return new Response(`No markdown for ${pagePath}\n`, {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  return new Response(body, { headers: HEADERS });
}
