import { llmsFullTxt } from "@/lib/markdown-content";
import { marketFacts } from "@/lib/market-facts";

/** /llms-full.txt: every page's markdown in one file, for a client that wants it all at once. */

export const dynamic = "force-static";

export async function GET() {
  return new Response(llmsFullTxt(await marketFacts()), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}
