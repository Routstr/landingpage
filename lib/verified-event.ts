import { getEventHash, verifyEvent, type Event } from "nostr-tools";

// One bounded set of successful verifications shared by the relay adapter and
// signed-report parser. Store no event bodies. An id supplied by a relay or
// browser storage is never enough to accept a second copy of an event.
const signatures = new Map<string, string>();

export function verifySignedEvent(event: Event): boolean {
  const { id, sig, kind, pubkey, created_at, content, tags } = event;
  if (typeof sig === "string" && signatures.get(id) === sig) return getEventHash(event) === id;
  // A previous library verification flag can survive an object spread.
  if (!verifyEvent({ id, sig, kind, pubkey, created_at, content, tags })) return false;
  if (signatures.size >= 1024) signatures.clear();
  signatures.set(id, sig);
  return true;
}
