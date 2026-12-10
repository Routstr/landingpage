import type { Metadata } from "next";
import { pageAlternates } from "@/lib/page-meta";
import { StructuredData } from "@/components/StructuredData";
import { ORIGIN } from "@/lib/site-facts";

export const metadata: Metadata = {
  alternates: pageAlternates("/providers"),
  title: "Providers",
  description:
    "Browse providers available through Routstr's decentralized marketplace. Connect with top AI inference nodes.",
  openGraph: {
    title: "AI Providers - Routstr",
    description:
      "Browse providers available through Routstr's decentralized marketplace. Connect with top AI inference nodes.",
    url: "https://routstr.com/providers",
  },
  twitter: {
    title: "AI Providers - Routstr",
    description:
      "Browse providers available through Routstr's decentralized marketplace. Connect with top AI inference nodes.",
  },
};

export default function ProvidersLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <StructuredData url={`${ORIGIN}/providers`} services={["sell"]} />
      {children}
    </>
  );
}
