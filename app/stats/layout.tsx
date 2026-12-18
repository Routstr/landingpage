import type { Metadata } from "next";

const description =
  "Explore requests, sats paid and token usage by model and node, based on signed reports from the Routstr network.";

export const metadata: Metadata = {
  // the root layout adds " | Routstr"
  title: "Stats",
  description,
  openGraph: { title: "Stats - Routstr", description, url: "https://routstr.com/stats" },
  twitter: { title: "Stats - Routstr", description },
};

export default function StatsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
