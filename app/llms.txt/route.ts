import { llmsTxt } from "@/lib/markdown-content";
import { marketFacts } from "@/lib/market-facts";

/**
 * /llms.txt: the index of the site in clean markdown, shaped as the proposal
 * describes — one H1, a blockquote summary, a Base URL, then H2 file lists.
 *
 * The prices in it are read from the live network at build time; if no node
 * answers, it says so rather than quoting a stale number.
 */

export const dynamic = "force-static";

export async function GET() {
  return new Response(llmsTxt(await marketFacts()), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}
