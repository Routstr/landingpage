import type { Metadata } from "next";
import { Light } from "@/components/try/light/Light";
import { pageAlternates } from "@/lib/page-meta";

/**
 * The home page's own <head>. Its Organization, services, hours, rating and
 * booking action come from the root layout; this adds the canonical URL and
 * the markdown twin, which a child page has to declare for itself.
 */
export const metadata: Metadata = {
  alternates: pageAlternates("/"),
};

export default function Home() {
  return <Light />;
}
