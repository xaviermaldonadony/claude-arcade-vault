// Cookie-aware Supabase client for route handlers and the proxy (SPEC 13).
// Session cookies are read and written here. The data client in server.ts stays session-free.

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseConfig } from './server';

// Route handlers only. Returns null when the env vars are missing.
export async function createAuthServerClient(): Promise<SupabaseClient | null> {
  const config = getSupabaseConfig();
  if (!config) {
    return null;
  }

  const store = await cookies();
  return createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        // Route handlers can set cookies. Other server contexts throw here, and that is safe to ignore.
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Ignored: the proxy refreshes the session on the next request.
        }
      },
    },
  });
}
