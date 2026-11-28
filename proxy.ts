// Refreshes the Supabase session cookies on each matched request (SPEC 13).
// Supabase SSR requires this step so server code sees a fresh session. It does not enforce access.

import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getSupabaseConfig } from '@/lib/supabase/server';

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const config = getSupabaseConfig();
  if (!config) {
    return response; // No env vars: run without a session, as before SPEC 13.
  }

  const supabase = createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet, headers) => {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // getUser() validates the token with Supabase and refreshes it when it has expired.
  const { data } = await supabase.auth.getUser();

  // Signed-in players do not see the sign-in form (SPEC 13). Exact path only, so /auth/callback and
  // /auth/update-password still work for a recovery session. Refreshed cookies move to the redirect.
  if (data.user && request.nextUrl.pathname === '/auth') {
    const redirect = NextResponse.redirect(new URL('/', request.url));
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|arkanoid/|snake/|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|css|js|mp3|wav)$).*)',
  ],
};
