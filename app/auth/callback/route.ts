// Email confirmation, OAuth, and password reset links land here with ?code=... (SPEC 13).
// Exchanges the code for a session cookie, then sends the player to ?next= (validated) or home.

import { NextResponse, type NextRequest } from 'next/server';
import { safeNext } from '@/lib/auth';
import { createAuthServerClient } from '@/lib/supabase/auth-server';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const origin = request.nextUrl.origin;
  const next = safeNext(request.nextUrl.searchParams.get('next'));

  // The provider sent an error (for example the player cancelled on Google or GitHub).
  if (request.nextUrl.searchParams.get('error')) {
    return NextResponse.redirect(`${origin}/auth?error=oauth`);
  }

  if (!code) {
    return NextResponse.redirect(`${origin}/auth?error=confirm`);
  }

  const supabase = await createAuthServerClient();
  if (!supabase) {
    return NextResponse.redirect(`${origin}/auth?error=confirm`);
  }

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(`${origin}/auth?error=confirm`);
  }

  return NextResponse.redirect(`${origin}${next}`);
}
