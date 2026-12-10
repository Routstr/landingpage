import { marketFacts } from "@/lib/market-facts";
import { graphJson, type GraphOptions } from "@/lib/structured-data";

/**
 * The page's JSON-LD, as one @graph. It is rendered on the server, so it is in
 * the HTML a crawler receives without running any JavaScript.
 *
 * `build` is a function rather than a value because the market facts are read
 * during the build of this component, and a page should not have to await them
 * itself just to declare its markup.
 */
export async function StructuredData({
  url,
  ...options
}: Omit<GraphOptions, "url"> & { url: GraphOptions["url"] }) {
  const json = graphJson(await marketFacts(), { url, ...options });
  return (
    <script
      type="application/ld+json"
      // The graph is built here from typed objects, and `<` is escaped in
      // graphJson, so no string in the site's own data can close the tag.
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}
