import type { Metadata } from "next";
import { pageAlternates } from "@/lib/page-meta";
import { StructuredData } from "@/components/StructuredData";
import { ORIGIN } from "@/lib/site-facts";

export const metadata: Metadata = {
  alternates: pageAlternates("/models"),
  title: "Models",
  description:
    "Every model on sale across the Routstr network: context windows, prices in sats per token, and the nodes that serve them.",
  openGraph: {
    title: "Browse AI Models | Routstr",
    description:
      "Every model on sale across the Routstr network: context windows, prices in sats per token, and the nodes that serve them.",
    url: "https://routstr.com/models",
  },
  twitter: {
    title: "Browse AI Models | Routstr",
    description:
      "Every model on sale across the Routstr network, with prices in sats per token.",
  },
};

export default function ModelsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <StructuredData url={`${ORIGIN}/models`} services={["api"]} />
      {children}
    </>
  );
}
