import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** A model's page. Each part of the id is its own path segment, encoded, and "." or ".." parts (which a browser
    would follow, encoded or not) are left out: an id a node made up can neither step out of /models nor carry a
    query, and ids with ? or # in them still open their page. */
export function modelHref(id: string): string {
  const parts = id.split("/").filter((part) => part !== "." && part !== "..");
  return `/models/${parts.map(encodeURIComponent).join("/")}`;
}
