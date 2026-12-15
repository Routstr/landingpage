"use client";

import dynamic from "next/dynamic";
import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";

const NostrProvider = dynamic(() => import("./NostrContext").then((mod) => mod.NostrProvider));

// Keep one session across directory links without loading Nostr on the homepage.
export function ReviewSession({ children }: { children: ReactNode }) {
  const section = useSelectedLayoutSegment();
  if (section !== "models" && section !== "providers") return children;
  return <NostrProvider>{children}</NostrProvider>;
}
