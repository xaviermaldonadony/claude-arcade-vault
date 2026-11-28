'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { authErrorMessage, normalizeName } from '@/lib/auth';
import { createBrowserSupabase } from '@/lib/supabase/client';

// Supabase Auth session (SPEC 13). Server render and hydration are always signed out, so markup matches.
// The session loads in an effect through onAuthStateChange (INITIAL_SESSION fires on subscribe).
// The display name comes from public.profiles.username (unique, SPEC 13 amendment), read in its own effect.

export type User = { name: string; email: string };

export type OAuthProvider = 'google' | 'github';

export type SignUpResult = {
  error: string | null;
  needsConfirmation: boolean; // True when Supabase sent a confirmation email and no session was created.
};

type AuthContextValue = {
  user: User | null;
  ready: boolean; // False until the first session read (INITIAL_SESSION). Lets pages tell loading from signed out.
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (name: string, email: string, password: string) => Promise<SignUpResult>;
  signInWithOAuth: (provider: OAuthProvider) => Promise<string | null>; // Null once the redirect starts.
  requestPasswordReset: (email: string) => Promise<string | null>;
  updatePassword: (password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const NOT_CONFIGURED = 'Accounts are not available right now. Try again later.';
const NAME_TAKEN = 'That name is taken. Pick another.';

// Fallback when no profile row is available yet: user_metadata name, then the email's local part
// (the text before @), then PLAYER1. Mirrors handle_new_user in migration 0007.
function metadataName(account: SupabaseUser): string {
  const meta = (account.user_metadata ?? {}) as Record<string, unknown>;
  const raw = [meta.name, meta.full_name, meta.user_name, account.email?.split('@')[0]].find(
    (value): value is string => typeof value === 'string' && value.trim() !== '',
  );
  return normalizeName(raw ?? '');
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<SupabaseUser | null>(null);
  const [profile, setProfile] = useState<{ id: string; username: string } | null>(null);
  const [ready, setReady] = useState(false);

  // Null when the env vars are missing. The app then runs signed out instead of crashing.
  const supabase = useMemo(() => {
    try {
      return createBrowserSupabase();
    } catch {
      return null;
    }
  }, []);

  // With no client there is no session to wait for, so the provider is ready at once.
  const authReady = ready || supabase === null;
  const accountId = account?.id ?? null;

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setAccount(session?.user ?? null);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, [supabase]);

  // Reads the unique username for the signed-in account. Runs outside the auth callback on purpose.
  useEffect(() => {
    if (!supabase || !accountId) return;
    let cancelled = false;
    supabase
      .from('profiles')
      .select('id, username')
      .eq('id', accountId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setProfile(data ? { id: data.id, username: data.username } : null);
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, accountId]);

  const user = useMemo<User | null>(() => {
    if (!account) return null;
    const name = profile && profile.id === account.id ? profile.username : metadataName(account);
    return { name, email: account.email ?? '' };
  }, [account, profile]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      ready: authReady,
      signInWithOAuth: async (provider) => {
        if (!supabase) return NOT_CONFIGURED;
        // The browser leaves for the provider. The return lands on /auth/callback, which exchanges the code.
        const { error } = await supabase.auth.signInWithOAuth({
          provider,
          options: { redirectTo: `${window.location.origin}/auth/callback` },
        });
        return error ? authErrorMessage(error.message) : null;
      },
      requestPasswordReset: async (email) => {
        if (!supabase) return NOT_CONFIGURED;
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/auth/callback?next=/auth/update-password`,
        });
        return error ? authErrorMessage(error.message) : null;
      },
      updatePassword: async (password) => {
        if (!supabase) return NOT_CONFIGURED;
        const { error } = await supabase.auth.updateUser({ password });
        return error ? authErrorMessage(error.message) : null;
      },
      signIn: async (email, password) => {
        if (!supabase) return NOT_CONFIGURED;
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        return error ? authErrorMessage(error.message) : null;
      },
      signUp: async (name, email, password) => {
        if (!supabase) return { error: NOT_CONFIGURED, needsConfirmation: false };

        // Friendly check first. A blank name skips it: the database gives the account a free name.
        if (name.trim()) {
          const { data: free, error: rpcError } = await supabase.rpc('username_available', {
            p_name: name,
          });
          if (rpcError)
            return { error: authErrorMessage(rpcError.message), needsConfirmation: false };
          if (free === false) return { error: NAME_TAKEN, needsConfirmation: false };
        }

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            // Blank name: send no name, so the database uses the email's local part.
            data: { name: name.trim() ? normalizeName(name) : '' },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (error) return { error: authErrorMessage(error.message), needsConfirmation: false };
        return { error: null, needsConfirmation: !data.session };
      },
      signOut: async () => {
        if (!supabase) return;
        await supabase.auth.signOut();
      },
    }),
    [user, authReady, supabase],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
