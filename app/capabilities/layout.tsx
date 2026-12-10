import type { Metadata } from "next";
import { pageAlternates } from "@/lib/page-meta";
import { StructuredData } from "@/components/StructuredData";
import { ORIGIN } from "@/lib/site-facts";

const description =
  "What Routstr can do: AI with no account, paid in sats per request with the change back, every model through one API, routing around failed nodes, privacy over Tor and sealed enclaves, discovery over Nostr, teams, and selling your own models.";

export const metadata: Metadata = {
  alternates: pageAlternates("/capabilities"),
  // the root layout adds " | Routstr"
  title: "Capabilities",
  description,
  openGraph: { title: "Capabilities - Routstr", description, url: "https://routstr.com/capabilities" },
  twitter: { title: "Capabilities - Routstr", description },
};

export default function CapabilitiesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <StructuredData
        url={`${ORIGIN}/capabilities`}
        services={["api", "daemon", "teams", "sell", "book"]}
      />
      {children}
    </>
  );
}
