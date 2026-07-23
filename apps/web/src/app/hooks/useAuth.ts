'use client';
import { useState, useEffect } from 'react';

export interface AuthUser { userId: string; email: string }

type AuthState = AuthUser | null;

// Module-level cache — one fetch serves all mounted components.
let cache: { resolved: false } | { resolved: true; user: AuthState } = { resolved: false };
const subscribers = new Set<(u: AuthState) => void>();

function broadcast(user: AuthState) {
  cache = { resolved: true, user };
  subscribers.forEach(fn => fn(user));
}

async function fetchAuth() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const r = await fetch('/api/auth/me', { credentials: 'include', signal: controller.signal });
    clearTimeout(timer);
    broadcast(r.ok ? (await r.json() as AuthUser) : null);
  } catch {
    clearTimeout(timer);
    broadcast(null);
  }
}

/** Call after login or logout so all mounted components re-sync immediately. */
export function invalidateAuth() {
  cache = { resolved: false };
  fetchAuth();
}

export function useAuth(): AuthState {
  const [user, setUser] = useState<AuthState>(
    cache.resolved ? cache.user : null,
  );

  useEffect(() => {
    subscribers.add(setUser);
    if (!cache.resolved) {
      // Only one concurrent fetch — first subscriber triggers it.
      if (subscribers.size === 1) fetchAuth();
    } else {
      setUser(cache.user);
    }
    return () => { subscribers.delete(setUser); };
  }, []);

  return user;
}
