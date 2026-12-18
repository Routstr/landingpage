import type { Metadata } from "next";
import { pageAlternates } from "@/lib/page-meta";
import { StructuredData } from "@/components/StructuredData";
import { ORIGIN } from "@/lib/site-facts";

const description =
  "A small program that gives your coding agents every model. It finds Routstr nodes on Nostr, pays them in sats from its own wallet, and sends each request to the cheapest one that works.";

export const metadata: Metadata = {
  alternates: pageAlternates("/routstrd"),
  // the root layout adds " | Routstr"
  title: "routstrd",
  description,
  openGraph: {
    title: "routstrd - Routstr",
    description,
    url: "https://routstr.com/routstrd",
  },
  twitter: {
    title: "routstrd - Routstr",
    description,
  },
};

export default function RoutstrdLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <StructuredData url={`${ORIGIN}/routstrd`} services={["daemon", "teams"]} />
      {children}
    </>
  );
}
