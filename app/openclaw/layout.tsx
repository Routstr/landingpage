import type { Metadata } from "next";
import { pageAlternates } from "@/lib/page-meta";

export const metadata: Metadata = {
  alternates: pageAlternates("/openclaw"),
  title: "OpenClaw",
  description:
    "Run the OpenClaw agent on a machine that pays for its model calls with Routstr: install, point it at a node, and top up in sats.",
};

export default function OpenClawLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
