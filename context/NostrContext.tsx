'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import type { RelayClient } from '@/lib/relay-client';
import { 
  getPublicKey, 
  isNostrExtensionAvailable, 
  createPool, 
  getDefaultRelays,
  decodePrivateKey,
  getPublicKeyFromPrivateKey,
  signEventWithPrivateKey
} from '@/lib/nostr';
import type { Event } from 'nostr-tools';

type NostrContextType = {
  publicKey: string | null;
  isAuthenticated: boolean;
  isNostrAvailable: boolean;
  login: () => Promise<boolean>;
  loginWithNsec: (nsec: string) => boolean;
  logout: () => void;
  pool: RelayClient | null;
  publishEvent: (content: string, kind?: number, tags?: string[][]) => Promise<Event | null>;
};

const NostrContext = createContext<NostrContextType>({
  publicKey: null,
  isAuthenticated: false,
  isNostrAvailable: false,
  login: async () => false,
  loginWithNsec: () => false,
  logout: () => {},
  pool: null,
  publishEvent: async () => null,
});

export const useNostr = () => useContext(NostrContext);

function forgetExtension() {
  try {
    // Leave any legacy signing key alone. It may belong to a different account.
    localStorage.removeItem('nostr_pubkey');
    localStorage.removeItem('nostr_extension_pubkey');
  } catch {
    // Storage may be disabled.
  }
}

export function NostrProvider({ children }: { children: ReactNode }) {
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [privateKey, setPrivateKey] = useState<Uint8Array | null>(null);
  const [isNostrAvailable, setIsNostrAvailable] = useState(false);
  const [pool, setPool] = useState<RelayClient | null>(null);

  // Initialize on mount
  useEffect(() => {
    // Check if Nostr extension is available
    setIsNostrAvailable(isNostrExtensionAvailable());
    
    // Create a new relay pool
    const newPool = createPool();
    setPool(newPool);
    
    // Restore extension sessions only. A pasted signing key belongs to this page session.
    try {
      if (isNostrExtensionAvailable()) {
        const saved = localStorage.getItem('nostr_extension_pubkey');
        const legacy = !saved && !localStorage.getItem('nostr_nsec') ? localStorage.getItem('nostr_pubkey') : null;
        setPublicKey(saved ?? legacy);
      }
    } catch {
      // Storage may be disabled.
    }

    // Cleanup on unmount
    return () => {
      newPool.close(getDefaultRelays());
    };
  }, []);

  const login = async (): Promise<boolean> => {
    const pubkey = await getPublicKey();
    if (!pubkey) return false;
    setIsNostrAvailable(true);
    setPrivateKey(null);
    setPublicKey(pubkey);
    try {
      localStorage.setItem('nostr_extension_pubkey', pubkey);
    } catch {
      // The extension still works for this visit.
    }
    return true;
  };

  const loginWithNsec = (nsec: string): boolean => {
    try {
      const decodedPrivateKey = decodePrivateKey(nsec);
      if (!decodedPrivateKey) return false;
      
      // Generate public key from private key
      const pubkey = getPublicKeyFromPrivateKey(decodedPrivateKey);
      
      forgetExtension();
      setPrivateKey(decodedPrivateKey);
      setPublicKey(pubkey);
      return true;
    } catch {
      return false;
    }
  };

  const logout = () => {
    setPublicKey(null);
    setPrivateKey(null);
    forgetExtension();
  };

  const publishEvent = async (content: string, kind = 1, tags: string[][] = []): Promise<Event | null> => {
    if (!pool) return null;
    
    try {
      // Create event template
      const eventTemplate = {
        kind,
        created_at: Math.floor(Date.now() / 1000),
        tags,
        content
      };
      
      let signedEvent: Event | null = null;
      
      // Sign with private key if available
      if (privateKey) {
        signedEvent = signEventWithPrivateKey(eventTemplate, privateKey);
      } 
      // Otherwise use extension
      else if (isNostrAvailable && publicKey) {
        signedEvent = await window.nostr!.signEvent(eventTemplate);
      }
      
      // Publish to relays
      if (signedEvent && signedEvent.pubkey === publicKey) {
        await Promise.any(pool.publish(getDefaultRelays(), signedEvent));
        return signedEvent;
      }
      
      return null;
    } catch (error) {
      console.error('Error publishing event:', error);
      return null;
    }
  };

  const value = {
    publicKey,
    isAuthenticated: !!publicKey,
    isNostrAvailable,
    login,
    loginWithNsec,
    logout,
    pool,
    publishEvent
  };

  return (
    <NostrContext.Provider value={value}>
      {children}
    </NostrContext.Provider>
  );
} 
