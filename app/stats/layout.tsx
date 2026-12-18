import type { Metadata } from "next";
import { pageAlternates } from "@/lib/page-meta";
import { StructuredData } from "@/components/StructuredData";
import { ORIGIN } from "@/lib/site-facts";

const description =
  "Explore requests, sats paid and token usage by model and node, based on signed reports from the Routstr network.";

export const metadata: Metadata = {
  alternates: pageAlternates("/stats"),
  // the root layout adds " | Routstr"
  title: "Stats",
  description,
  openGraph: { title: "Stats - Routstr", description, url: "https://routstr.com/stats" },
  twitter: { title: "Stats - Routstr", description },
};

export default function StatsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <StructuredData url={`${ORIGIN}/stats`} services={["api"]} />
      {children}
    </>
  );
}
