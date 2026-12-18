import type { Metadata } from "next";
import { pageAlternates } from "@/lib/page-meta";
import { StructuredData } from "@/components/StructuredData";
import { ORIGIN } from "@/lib/site-facts";

const description =
  "What a typical request costs on every Routstr node, and which node apps send it to.";

export const metadata: Metadata = {
  alternates: pageAlternates("/prices"),
  title: "Prices",
  description,
  openGraph: {
    title: "Node Prices - Routstr",
    description,
    url: "https://routstr.com/prices",
  },
  twitter: {
    title: "Node Prices - Routstr",
    description,
  },
};

export default function PricesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <StructuredData url={`${ORIGIN}/prices`} services={["api"]} />
      {children}
    </>
  );
}
