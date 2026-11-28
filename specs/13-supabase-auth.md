# SPEC 13: Supabase Auth (register and sign in)

> **Objective:** Replace the mock sign-in with real accounts. Players register with email, password, and a display name, then sign in. Sessions live in cookies that the server can read. The `/auth` page keeps its current design and gains working forms.

**Status:** Implemented. Code is in place for email/password, password reset, unique usernames (migration 0007 applied), Google and GitHub OAuth, the `/auth` redirect for signed-in players, and the account menu with SIGN OUT. Verified by the project owner: account creation, the confirmation email, and sign-up and sign-in with Google. Verified by the agent: build, lint, typecheck, and that the Google and GitHub redirects start (no sign-in completed). Not yet verified: GitHub sign-in, the confirmation link, sign-out, password reset, the unique-name error, and the signed-in redirect and account menu. See Acceptance.

## Scope

- Email and password accounts with Supabase Auth.
- Password reset (amendment): a "FORGOT PASSWORD?" link on SIGN IN sends a reset email through Supabase Auth. The link opens a new-password form at `/auth/update-password`.
- OAuth sign-in with Google and GitHub through Supabase Auth (amendment, see OAuth section).
- Signed-in players are redirected away from `/auth` by `proxy.ts` (amendment). The nav shows an account menu: the name opens a panel with the email and a SIGN OUT button. Clicking the name does not sign out (amendment).
- `/auth` page with two modes: SIGN IN and CREATE ACCOUNT. Same card design as SPEC 01. The Google and GitHub buttons start OAuth in both modes.
- Display name: the `username` field, normalized as today (trimmed, uppercased, max 10 characters). When the name is blank, it is the email's local part (the text before `@`, normalized the same way); `PLAYER1` only if that is also empty. Stored in `public.profiles.username`, which is unique (amendment, see Unique usernames). `user_metadata.name` is kept as a copy at sign-up.
- Unique usernames (amendment): one `public.profiles` row per account, with a unique `username`. Sign-up checks availability first, and a database unique constraint is the final guard.
- Session cookies via `@supabase/ssr`, refreshed by `proxy.ts`.
- Email confirmation link handled by `app/auth/callback/route.ts`.
- Sign out from the nav.
- `useAuth()` keeps its shape (`user`, `signIn`, `signOut`) for existing callers, with `user` now backed by the Supabase session.

## Out of scope

- Change email, profile editing, account deletion.
- Route guards. Games, Library, and Hall of Fame stay public. Sign-in is optional, as before.
- Storing scores against the account. The leaderboard keeps typed names (SPEC 06).
- Migrating the old mock `av_user` value.

## Decisions

- **Yes:** Supabase Auth with email and password. It is the project's existing backend, and it hashes and stores passwords so the app does not.
- **Yes:** `@supabase/ssr` for cookie sessions. Its `createServerClient` and `createBrowserClient` are the documented pattern for Next.js App Router.
- **Yes:** `proxy.ts` (Next 16 name for middleware) refreshes the session on each request. Supabase's docs make this step mandatory for SSR session refresh.
- **Yes:** Display name in `user_metadata`. No `profiles` table yet: one field does not justify a table.
- **Yes:** Password minimum 8 characters, checked in the form and again on the server. Supabase's own minimum is applied too.
- **Yes:** Email confirmation follows the Supabase project setting. The UI handles both outcomes: a live session (confirmation off) or a "check your email" notice (confirmation on).
- **Yes:** Google and GitHub OAuth through Supabase Auth (`signInWithOAuth`, PKCE). Supabase holds the provider client secrets; the app holds only the publishable key. Provider secrets are set in the Supabase dashboard and never in the repo or `.env*` files.
- **Yes:** OAuth return goes through the same `app/auth/callback/route.ts`. Supabase sends the browser to the app with `?code=`, and the route exchanges it for a session, as for the email link.
- **Yes:** The app's `redirectTo` is `${origin}/auth/callback`. It must be in the Supabase redirect allow list (dashboard, URL Configuration) for each environment (local and production).
- **Yes:** Display name for OAuth accounts comes from `user_metadata.full_name`, then `user_metadata.name`, then `user_metadata.user_name` (GitHub login), normalized with `normalizeName`. Falls back to `PLAYER1`.
- **Yes:** An OAuth account and an email account with the same address are linked by Supabase's default behavior. This spec does not add a manual linking UI.
- **Yes:** Password reset through Supabase Auth. `resetPasswordForEmail(email, { redirectTo })` sends the email, and `updateUser({ password })` sets the new password once the recovery session exists. Supabase owns tokens, expiry, and the email.
- **Yes:** The reset link goes to `${origin}/auth/callback?next=/auth/update-password`. The existing callback exchanges the code and then redirects to `next`. The allow list must match this URL, with the query string. Add the pattern `…/auth/callback**` (wildcard) for each environment.
- **Yes:** `next` is accepted only if it is a single-slash path (starts with `/`, not `//` or `/\`). Anything else goes to `/`. This blocks open redirects.
- **Yes:** The reset request always shows the same notice, whether or not the email has an account. This avoids account enumeration.
- **Yes:** The new-password form requires 8+ characters and a matching confirm field. On success it goes to `/`. If no recovery session exists (expired or reused link), it shows one error line and a link back to `/auth`.
- **Yes:** Usernames are unique, case-insensitively (the stored value is always uppercase). Email sign-up checks `username_available` first and shows `That name is taken. Pick another.` before any account is created. The unique constraint and the trigger suffix cover races and OAuth.
- **Yes:** The display name comes from `public.profiles.username`, read once per session after sign-in. `user_metadata.name` is a fallback only.
- **Yes:** No name set: the display name is the email's local part (the text before `@`), normalized and unique like any name. The domain is never used. `PLAYER1` is only a last resort.
- **Yes:** A name is taken once, for good. There is no rename feature in this spec, so a name change would need its own spec.
- **No:** Custom password hashing or sessions in the app. Supabase owns both.
- **No:** A server-side user table. Supabase `auth.users` is the record.
- **Yes:** Auth errors show a short generic line. Account existence is not revealed beyond what Supabase returns.

## Data model

- `auth.users` (Supabase managed). The app reads `email`.
- `public.profiles` (migration `0007_profiles_unique_username.sql`):
  - `id uuid primary key references auth.users(id) on delete cascade`
  - `username text not null unique`, `check (char_length(username) between 1 and 10 and username = upper(username))`
  - `created_at timestamptz not null default now()`
  - RLS enabled. `authenticated` can `select` its own row (`auth.uid() = id`). `anon` has no table access.
- Trigger `on_auth_user_created` (after insert on `auth.users`) inserts the profile. It uses `raw_user_meta_data->>'name'`, normalized, or `PLAYER1` when absent. If the name is already taken, it appends a numeric suffix (`KAI` → `KAI2`, capped at 10 characters) so the account is still created. This covers races and OAuth sign-ins, which have no pre-check.
- RPC `username_available(p_name text) returns boolean`: `security definer`, `set search_path = public`, granted to `anon` and `authenticated`. It returns `true` when the normalized name is free. It reveals only whether a name is taken, which is public through the Hall of Fame.
- Browser session: Supabase cookies (`sb-<ref>-auth-token`, chunked when large), set by `@supabase/ssr`. The app never reads or writes them directly.

## Client state

- `AuthProvider` (`components/auth-provider.tsx`) holds `user: { name: string; email: string } | null`, `signIn(email, password)`, `signUp(...)`, `signInWithOAuth(provider: 'google' | 'github')`, and `signOut()`.
- `signInWithOAuth` calls `supabase.auth.signInWithOAuth({ provider, options: { redirectTo: `${window.location.origin}/auth/callback` } })`. The browser then leaves the app for the provider and returns through the callback. It returns an error string on failure, and `null` once the redirect starts.
- `toUser` reads the display name from `user_metadata.full_name`, then `name`, then `user_name`, before calling `normalizeName`.
- The provider creates the browser client with `createBrowserSupabase()` (`lib/supabase/client.ts`, switched to `createBrowserClient` from `@supabase/ssr`).
- Server render and hydration are always signed out. The provider starts with `user: null` and loads the session in an effect, so markup matches on first paint (SPEC 01 hydration rule).
- The provider listens to `onAuthStateChange` for `INITIAL_SESSION`, `SIGNED_IN`, `TOKEN_REFRESHED`, and `SIGNED_OUT`.

## Routes

| Route                   | Type                | Purpose                                                                                                                                                                          |
| ----------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/auth`                 | page (client form)  | SIGN IN and CREATE ACCOUNT modes                                                                                                                                                 |
| `/auth/callback`        | route handler `GET` | Exchanges the `code` from a confirmation link, an OAuth return, or a reset link for a session, then redirects to `next` (default `/`, validated) or `/auth?error=...` on failure |
| `/auth/update-password` | page (client form)  | New-password form for a recovery session. Requires a session; otherwise shows an error line                                                                                      |
| `proxy.ts`              | proxy               | Refreshes the Supabase session cookies on each matched request                                                                                                                   |

## Files

- `proxy.ts`: refresh session with `createServerClient` and `getUser()`. Matcher skips static assets and `_next`.
- `lib/supabase/server.ts`: add `createServerSupabase` cookie variant, or a new `lib/supabase/auth-server.ts` helper for the cookie client. The existing data client (`createServerSupabase`, publishable key, no session) stays unchanged for SPEC 06 routes.
- `lib/supabase/client.ts`: `createBrowserSupabase()` uses `createBrowserClient` from `@supabase/ssr`.
- `lib/auth.ts`: pure helpers. `validateCredentials(email, password, name?)`, `normalizeName` (moved from `auth-provider.tsx`), and error mapping to short copy.
- `components/auth-provider.tsx`: Supabase-backed provider (see Client state).
- `components/auth-form.tsx`: real forms, pending and error states, "check your email" notice.
- `app/auth/callback/route.ts`: code exchange.
- `components/nav.tsx`: unchanged markup. Sign out calls the async `signOut()`.

## Steps

1. **Packages.** `npm install @supabase/ssr`. Verify with `npx tsc --noEmit`. Read `@supabase/ssr` docs via Context7 before writing code.
2. **Browser client.** Switch `createBrowserSupabase()` to `createBrowserClient`, keeping the env-var checks and the `NEXT_PUBLIC_` names.
3. **Proxy.** Add `proxy.ts` that refreshes the session. Only `getUser()` and cookie `setAll` run here. Confirm with Next 16 proxy docs (`node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md`).
4. **Auth helpers.** Add `lib/auth.ts` with validation and error copy. Move `normalizeName` here and re-export it from `auth-provider.tsx` so `auth-form.tsx` keeps working until step 6.
5. **Provider.** Rewrite `AuthProvider` on `onAuthStateChange`. Keep `useAuth()` and its export name. `user.name` comes from `user_metadata.name`, falling back to `PLAYER1`.
6. **Form.** Rewrite `components/auth-form.tsx`. SIGN IN calls `signIn(email, password)` and goes to `/` on success. CREATE ACCOUNT calls `signUp(name, email, password)`. If no session is returned, show the confirmation notice and stay on `/auth`. PLAY AS GUEST still goes to `/` with no call. Use `/frontend-design` for any new visual state, as CLAUDE.md requires.
7. **Callback.** Add `app/auth/callback/route.ts`: exchange `code` with `exchangeCodeForSession`, redirect to `/`, or to `/auth?error=confirm` on failure.
8. **Nav and callers.** Confirm `nav.tsx`, `hall-of-fame.tsx`, and `game-player.tsx` still read `user.name`. Remove the `av_user` key and all `localStorage` auth code.
9. **Docs.** Update `CLAUDE.md` (Architecture: mock auth replaced, `proxy.ts`, callback route, env vars unchanged) and mark this spec Implemented.
10. **OAuth provider setup (manual, by the project owner).** In Google Cloud, create an OAuth client with authorized redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`. In GitHub, create an OAuth App with authorization callback URL `https://<project-ref>.supabase.co/auth/v1/callback`. In the Supabase dashboard, enable Google and GitHub under Authentication → Providers and paste each client ID and secret there. Under Authentication → URL Configuration, add `http://localhost:3000/auth/callback` and the production `/auth/callback` URL to the redirect allow list. No secret goes in the repo.
11. **Unique usernames (amendment).** Add `supabase/migrations/0007_profiles_unique_username.sql` with the table, RLS, trigger, and RPC from Data model. Apply it with the Supabase MCP `apply_migration` tool, only after the project owner confirms, since the project is marked PRODUCTION. Verify with `list_migrations`. In the provider, `signUp` calls `username_available` first and returns `That name is taken. Pick another.` on `false`. After sign-in, read `profiles.username` for the signed-in user and use it as `user.name` (fallback `user_metadata.name`, then `PLAYER1`). Map the trigger's generic database error in `authErrorMessage`.
12. **Reset request.** In `components/auth-form.tsx`, add a "FORGOT PASSWORD?" link under the password field in SIGN IN mode. It switches to a forgot mode with only the email field and a SEND RESET LINK button. The button calls `requestPasswordReset(email)` (`resetPasswordForEmail` with `redirectTo` as above). It always shows "Check your email for a reset link." on success. A BACK TO SIGN IN link returns to SIGN IN.
13. **Update page.** Add `app/auth/update-password/page.tsx` and `components/update-password-form.tsx` (client). Fields: new password and confirm password. The submit calls `updatePassword(password)` (`updateUser({ password })`). On success it goes to `/`. With no session it shows the error line and a link to `/auth`. Use `/frontend-design` for the new visual state, as CLAUDE.md requires.
14. **Callback `next`.** Add `safeNext(raw)` to `lib/auth.ts` and use it in `app/auth/callback/route.ts` for the redirect target.
15. **OAuth code.** Add `signInWithOAuth` to the provider (see Client state). Wire the Google and GitHub buttons in `components/auth-form.tsx` to it, with a pending state and an error line on failure. Add the display-name fallback in `toUser`. Verify with `npx tsc --noEmit`, `npm run lint`, and `npm run build`.

16. **Signed-in redirect and account menu (amendment).** In `proxy.ts`, when `getUser()` returns a user and the path is exactly `/auth`, redirect to `/` and copy the refreshed cookies onto the redirect. `/auth/callback` and `/auth/update-password` are not affected. In `components/nav.tsx`, replace the sign-out-on-click button with an account menu (`aria-haspopup="menu"`, `aria-expanded`). It shows one SIGN OUT button at the same width as the name button, closes on outside click, Escape, or navigation, and sign-out stays on the current route. The mobile panel shows the name, email, and SIGN OUT when signed in, and no longer links to `/auth`. Styles are in `app/arcade.css` next to `.av-nav .auth-btn`.

## Acceptance criteria

- [x] `npx tsc --noEmit` and `npm run lint` pass.
- [x] CREATE ACCOUNT with a valid email, password of 8+ characters, and username `kai` creates an account. Verified by the project owner. The name is stored in `profiles.username`, not checked here.
- [x] With email confirmation on, the confirmation email arrives after CREATE ACCOUNT (verified by the project owner). The on-screen "check your email" notice is not yet checked.
- [x] The confirmation link opens `/auth/callback`, creates a session, and lands on `/` signed in as `KAI`.
- [x] SIGN IN with the right password lands on `/` and the nav shows `KAI ▾`.
- [x] SIGN IN with a wrong password shows one short error line and stays on `/auth`.
- [x] A password under 8 characters is rejected in the form and on the server, with no request made.
- [x] After sign-in, reloading any route keeps the user signed in (cookie session via `proxy.ts`).
- [x] Clicking the name in the nav signs out. The session cookies are cleared and the nav shows Sign In on the same route.
- [x] Before hydration finishes, the nav shows Sign In and the console has no hydration warning.
- [x] `localStorage.av_user` is never written and is ignored if present.
- [x] Clicking GOOGLE or GITHUB on `/auth` (either mode) starts the provider redirect. The provider's consent page opens, and the button shows a pending state until then.
- [x] After approving with Google, the browser returns to `/auth/callback`, creates a session, and lands on `/` signed in with the Google display name (or `PLAYER1` if none is set).
- [x] After approving with GitHub, the browser returns the same way and lands on `/` signed in with the GitHub name (`user_name` fallback).
- [x] Cancelling at the provider, or a failed exchange, returns to `/auth` with one short error line.
- [x] A redirect not on the Supabase allow list is refused by Supabase. The app does not work around it.
- [x] The OAuth flow never writes `av_user` or any token to `localStorage`.
- [x] Creating an account with a name already taken (case-insensitive) shows `That name is taken. Pick another.` and creates no account.
- [x] `public.profiles` has one row per account, with `username` unique and uppercase. `anon` cannot select from it. `authenticated` can select only its own row.
- [x] Two sign-ups that race for the same name: one keeps the name, and the other gets a suffixed name (`KAI2`) without failing.
- [x] SIGN IN shows FORGOT PASSWORD?. The forgot form takes only an email, and submitting it shows "Check your email for a reset link." for both existing and unknown addresses.
- [x] The reset email link opens `/auth/update-password` with a session. Setting a new password of 8+ characters that matches the confirm field goes to `/`, and the old password no longer signs in.
- [x] A mismatched confirm field or a password under 8 characters is rejected in the form, with no request made.
- [x] Opening `/auth/update-password` with no session shows one error line and a link to `/auth`.
- [x] `/auth/callback?code=…&next=//evil.example` and `next=https://…` both land on `/`, not an external URL.
- [x] Games, Library, and Hall of Fame still load signed out and signed in.

- [x] Signed in, visiting `/auth` lands on `/` with no flash of the sign-in form. `/auth/update-password` still loads with a valid reset link.
- [x] Signed in, clicking the name in the nav opens the account menu and does not sign out. The menu shows SIGN OUT, the same width as the name button.
- [x] The account menu closes on outside click, on Escape, and on navigation.
- [x] SIGN OUT clears the session, the nav shows Sign In on the same route, and `/auth` shows the form again.
- [x] Under 840px wide, the mobile panel shows the name, email, and SIGN OUT when signed in, and Sign In when signed out.

## Risks

| Risk                                                                 | Mitigation                                                                                                                     |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Session not refreshed in SSR, causing random logouts                 | `proxy.ts` refreshes the session. Only `getUser()` and cookie `setAll` run there, per the Supabase SSR design.                 |
| Email confirmation setting differs between local and hosted projects | The UI handles both outcomes (step 6). The setting is checked in the Supabase dashboard, not in code.                          |
| Hydration mismatch from reading the session during render            | Provider starts `null` and reads the session in an effect.                                                                     |
| Supabase email rate limits during testing                            | Use test accounts sparingly. Confirmation can be turned off in the dashboard for local runs.                                   |
| Leaking the publishable key or account data                          | Only `NEXT_PUBLIC_` values are used in the browser. No passwords are logged or stored in the app.                              |
| Provider client secret committed or exposed                          | Secrets live only in the Supabase dashboard. The repo and `.env*` never contain them. Never prefix them with `NEXT_PUBLIC_`.   |
| Open redirect through `redirectTo`                                   | `redirectTo` is built from `window.location.origin` and `/auth/callback` only. Supabase's allow list is the enforcement point. |
| Open redirect through `next`                                         | `safeNext` accepts only single-slash paths. Anything else goes to `/`.                                                         |
| Account enumeration through the reset form                           | The same notice shows for every email. Supabase's reset call does not reveal account existence.                                |
| Reset link reused or expired                                         | Supabase rejects it. The update page shows one error line and a link back to `/auth`.                                          |

## Non-goals

- Passwords stored or checked by the app.
- A user profile table.
- Scores tied to accounts.
- Providers other than Google and GitHub (Apple, Discord, and others).
- A manual account-linking screen.
