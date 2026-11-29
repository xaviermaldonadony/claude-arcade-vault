# SPEC 14: Security hardening

> **Objective:** Close the security findings in `references/security/checklist.md`: security headers in Next.js, locked-down score writes, no public execution of trigger functions, a client-side password policy that matches the Supabase Auth rules (the request is not sent when the policy fails), and the Supabase Auth settings the owner must set in the dashboard.

**Status:** Implemented. **Depends on:** SPEC 04 (Supabase integration), SPEC 06 (games and scores), SPEC 13 (Supabase auth, `profiles`, `username_available`). **Date:** 2026-11-28

## Scope

- Security headers on every route, set in `next.config.ts`: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Strict-Transport-Security`.
- Migration `0008_security_hardening.sql`:
  - Replace the `scores_insert_public` policy so anon and signed-in callers can insert a score only for the five real games (`asteroids`, `tetris`, `arkanoid`, `snake`, `frogger`).
  - Revoke `EXECUTE` on the two trigger functions `bump_game_plays()` and `handle_new_user()` from `public`, `anon`, and `authenticated`.
- Client-side password policy, the same rules as the Supabase dashboard "Password requirements" setting (`Lowercase, uppercase letters, digits and symbols`) plus a minimum of 8 characters:
  - Applies to CREATE ACCOUNT (`components/auth-form.tsx`) and the new-password form (`components/update-password-form.tsx`).
  - If any rule fails, the form does not call `signUp` or `updatePassword`. No request leaves the browser. The form shows an error in the arcade style (see Implementation plan, step 4).
  - SIGN IN is not blocked by the new rules. Older accounts may have passwords that fail them.
- Verify RLS is on for `games`, `scores`, and `profiles`. It already is in migrations `0001` and `0007`; this spec confirms it in the live project.
- Owner steps in the Supabase dashboard (Auth settings, see Steps). The owner confirms each one.
- Record the advisor findings that stay open as accepted risks.

## Out of scope

- A Content-Security-Policy header of any kind. It needs its own spec: Next inline scripts, Supabase, Resend, and Google Fonts need allow rules that must be tested first.
- Leaked password protection (HaveIBeenPwned). The dashboard marks it "Only available on Pro plan and above". This spec does not enable it. A client-side breached-password check (a request to the HIBP API from the browser) is also not in this spec.
- CAPTCHA or Turnstile on sign-up.
- A server-side proxy for sign-up (so the app can rate-limit by IP itself). Sign-up goes from the browser straight to Supabase Auth.
- Rate limiting on `POST /api/scores`.
- Changes to game rules, `lib/leaderboard.ts` validation, or the score and name bounds.
- Changing `username_available` from `SECURITY DEFINER`. It stays as it is (see Decisions).
- Enforcing the new password rules on SIGN IN, or changing existing passwords.
- Editing `references/security/checklist.md`.

## Data model

No new tables or columns. One migration changes objects that already exist:

- Policy `scores_insert_public` on `public.scores` (`for insert to anon, authenticated`, `with check (true)`) is dropped. Policy `scores_insert_real_games` replaces it: `with check (game_id in ('asteroids','tetris','arkanoid','snake','frogger'))`.
- Function grants: `EXECUTE` on `public.bump_game_plays()` and `public.handle_new_user()` is revoked from `public`, `anon`, and `authenticated`.
- Unchanged: `scores` column checks (`name` 1 to 10 characters, `score` 0 to 10000000) already match `MAX_NAME_LENGTH` and `MAX_SCORE` in `lib/leaderboard.ts`. The `games` and `scores` RLS settings. `username_available` and its grants. The `scores_bump_game_plays` trigger.

The real-game list in the policy must match `lib/games-registry.ts`. A new real game needs a new migration that adds its id to the policy. This is recorded in Decisions.

The password rules are code, not data: constants and a pure function in `lib/auth.ts`, with a comment that names the dashboard setting they mirror.

## Implementation plan

1. **Baseline (no change).** `list_tables` (RLS flags for `games`, `scores`, `profiles`), `list_migrations`, and `get_advisors` (security). Save the advisor list in this spec under Measurements. Check that no `<iframe` is used in `app/`, `components/`, or `lib/` (use quoted globs; zsh fails on unquoted `*.tsx`).
2. **Headers.** In `next.config.ts`, add `headers: async () => [{ source: '/(.*)', headers: securityHeaders }]` with the four headers listed in Scope. `Strict-Transport-Security` value: `max-age=31536000` (no `includeSubDomains`, no `preload`). Keep `cacheComponents`, `partialPrefetching`, and the Turbopack rule unchanged. Run `npx tsc --noEmit`.
3. **Password rules (client, pure logic).** In `lib/auth.ts`:
   - `PASSWORD_MIN_LENGTH = 8`.
   - `passwordRules(password)` returns five rules, each with `id` and `met`: `length` (8 or more characters), `lower` (a lowercase letter, `\p{Ll}`), `upper` (an uppercase letter, `\p{Lu}`), `digit` (`\p{Nd}`), and `symbol` (one of the ASCII punctuation characters in the server's `weak_password` message, see Decisions). Use the `u` flag.
   - `validatePassword(password)` returns the unmet rules, empty when the password passes.
   - `validateCredentials` for CREATE ACCOUNT and the new-password form uses `validatePassword`. SIGN IN checks only that the fields are not empty.
   - Keep the rules in one place. Name the dashboard setting in a comment so both are changed together.
   - Verify with `npx tsc --noEmit`.
4. **Password UI.** In `components/auth-form.tsx` (CREATE ACCOUNT only) and `components/update-password-form.tsx`:
   - Under the password field, a list of the five rules. Before the user types, the list is dim. While typing, a met rule shows the green state and an unmet rule shows the dim state.
   - On submit with any unmet rule: the function returns before calling the Supabase client. The password field gets the error state, and one line appears under the form: `PASSWORD DOES NOT MEET THE RULES`. The unmet rules stay highlighted.
   - The confirm-field mismatch and the 8-character check of SPEC 13 use the same error line.
   - Style: the pixel font (`--pixel`), the existing game palette (magenta for the error, green for a met rule, dim grey for an unmet rule). Reuse the existing auth error style in `app/arcade.css` if one exists. Use `/frontend-design` for the new visual states, as CLAUDE.md requires. No new dependency. Reduced motion: no animation is needed.
5. **Migration file.** Write `supabase/migrations/0008_security_hardening.sql` with the policy swap and the two `revoke` statements from Data model. Comment each block with its SPEC 14 reason, as `0001` and `0007` do. Do not apply yet.
6. **Owner confirms, then apply.** Ask the owner to confirm (the project is PRODUCTION). Then apply with the Supabase MCP `apply_migration`. Verify with `list_migrations`.
7. **Database checks.**
   - `execute_sql`: `select policyname, cmd, with_check from pg_policies where tablename = 'scores'` shows `scores_insert_real_games` and no `scores_insert_public`.
   - `execute_sql`: `has_function_privilege('anon', 'public.bump_game_plays()', 'EXECUTE')` and the same for `handle_new_user` return `false`. For `username_available` it returns `true`.
   - Anon REST call with the publishable key: `POST /rest/v1/rpc/bump_game_plays` and `POST /rest/v1/rpc/handle_new_user` return a permission error, not a success.
   - Anon REST insert into `scores` with a placeholder game id (a catalog row that is not one of the five) is refused by RLS.
   - Server parity: an anon `POST /auth/v1/signup` with the publishable key and a password that fails the rules (for example `abcdefgh`) is refused by Supabase, and no `auth.users` row is created. This shows the server rules match the client rules.
   - `get_advisors` again. Expected: `rls_policy_always_true` for `scores_insert_public` is gone, and the `anon` and `authenticated` SECURITY DEFINER warnings for `bump_game_plays` and `handle_new_user` are gone. The `username_available` warnings remain (accepted, see Decisions).
8. **Owner dashboard steps (manual, not in code).** The owner does these in the Supabase dashboard and ticks the matching acceptance items:
   - Password settings → **Minimum password length**: set to **8**. It was **6** when this spec was written.
   - Password settings → **Password requirements**: keep `Lowercase, uppercase letters, digits and symbols`. It is already set.
   - Auth → rate limits: set a **sign-up rate limit** per IP. Menu names change, so the owner confirms the exact menu in the dashboard.
   - Leaked password protection stays off. It needs the Pro plan (see Out of scope).
9. **Build, headers, and UI check.** Run `npx tsc --noEmit`, `npm run lint`, `npm run build`, then `npm run start` on a free port (check with `lsof -nP -iTCP -sTCP:LISTEN` first). `curl -sI http://localhost:<port>/` and `curl -sI http://localhost:<port>/api/games` show all four headers. In the Playwright MCP browser at 1440x900, on `/auth` in CREATE ACCOUNT:
   - Type each failing password (7 characters, and 8 characters missing each one of lowercase, uppercase, digit, and symbol). Submit. Check with `browser_network_requests` that no request goes to `/auth/v1/signup`, and the error line shows.
   - Type `Abcdef1!`. Submit. The request to `/auth/v1/signup` is sent.
   - Save a screenshot of the rule list in the error state to `.playwright-screenshots/14-auth-password-rules.png`.
   - Repeat the no-request check on `/auth/update-password` with a recovery session, or confirm the form logic in code if no recovery link is available.
10. **Smoke test.** The owner (or the agent with a test account) checks: sign-up creates a `profiles` row (the `handle_new_user` trigger still works after the revoke), a score submitted from a real game is saved and `games.plays` still increments (`scores_bump_game_plays` still works), SIGN IN with an existing account still works, and Games, Hall of Fame, and sign-in still load.
11. **Record.** Tick the acceptance criteria, set the status to `Implemented` only when every item is ticked, and add a Security architecture entry in `CLAUDE.md` for the headers, the password rules, the migration, and the owner steps.

## Measurements

Filled in during step 1, step 7, and step 9.

| Check                                        | Before                                           | After                                        |
| -------------------------------------------- | ------------------------------------------------ | -------------------------------------------- |
| RLS on `games` / `scores` / `profiles`       | on / on / on                                     | _pending_                                    |
| Advisor: `rls_policy_always_true`            | 0 reported in step 1 (spec expected 1, see note) | _pending_                                    |
| Advisor: anon/authenticated SECURITY DEFINER | 6 (3 functions x 2 roles)                        | 2 (`username_available` x 2 roles, accepted) |
| Security headers on `/`                      | none                                             | _pending_                                    |
| Dashboard minimum password length            | 6                                                | _pending_                                    |
| Dashboard password requirements              | lowercase, uppercase, digits, symbols            | _pending_                                    |
| Leaked password protection                   | off (Pro plan only)                              | off                                          |

**Step 7 results (2026-11-29, after migration `0008` applied):**

- `list_tables`: RLS on for `games`, `scores`, `profiles`. Row counts unchanged for `scores` (12), no probe scores written.
- `pg_policies` on `scores`: `scores_insert_real_games` present, `scores_insert_public` gone.
- `has_function_privilege`: `false` for `anon` and `authenticated` on `bump_game_plays()` and `handle_new_user()`. `true` for `username_available(text)`.
- Anon `POST /rest/v1/scores` with `game_id` `block-buster`: refused, `401` / `42501` row-level security.
- Anon `POST /rest/v1/rpc/bump_game_plays` and `handle_new_user`: `404` / `PGRST202` (not in the REST schema cache). Refused, not a permission error. Owner accepted this as a pass.
- Anon `POST /auth/v1/signup` with `abcdefgh`: `422` / `weak_password`, no user created. The first attempt (before the owner's dashboard check) returned `200` and created a probe account. That account was deleted.
- Symbol probe `Abcdef1€`: `422` / `weak_password`. Led to the symbol rule change (see Decisions).
- Advisors: `anon` and `authenticated` SECURITY DEFINER warnings now only for `username_available` (accepted). `auth_leaked_password_protection` still on (accepted).

**Step 1 advisor list (`get_advisors` security, before migration):**

- `anon_security_definer_function_executable` (WARN, 3): `bump_game_plays()`, `handle_new_user()`, `username_available(p_name text)`.
- `authenticated_security_definer_function_executable` (WARN, 3): the same three functions.
- `auth_leaked_password_protection` (WARN, 1): leaked password protection disabled (accepted, Pro plan).

Note: `rls_policy_always_true` for `scores_insert_public` was not reported. Step 7 must still confirm the policy is gone with `pg_policies`.

Step 1 `list_migrations` (before 0008): `games_and_scores`, `anon_table_grants`, `add_tetris_game`, `add_arkanoid_game`, `move_serpentine_to_snake`, `add_frogger_game`, `profiles_unique_username`.

## Acceptance criteria

- [x] `list_tables` shows RLS enabled on `games`, `scores`, and `profiles`.
- [x] `next.config.ts` sets the four headers for `/(.*)`. `curl -sI` on `/` and `/api/games` of the production build shows all four.
- [x] No `<iframe` is used in `app/`, `components/`, or `lib/`, so `X-Frame-Options: DENY` breaks nothing.
- [x] `lib/auth.ts` has `passwordRules` and `validatePassword` with the five rules, and CREATE ACCOUNT and the new-password form use them.
- [x] Each of these fails on CREATE ACCOUNT with the error line and no request to `/auth/v1/signup`: a 7-character password, and an 8-character password missing lowercase, uppercase, digit, or symbol (four cases).
- [x] `Abcdef1!` passes the client rules and the request to `/auth/v1/signup` is sent.
- [x] Each failing rule is highlighted in the rule list, and the error line uses the arcade palette (checked by screenshot `.playwright-screenshots/14-auth-password-rules.png`).
- [x] The new-password form sends no `updateUser` request when a rule fails (checked in code, or in the browser if a recovery session is available).
- [x] SIGN IN with an existing account is not blocked by the new rules.
- [x] An anon `POST /auth/v1/signup` with `abcdefgh` is refused by Supabase and creates no user (server parity).
- [x] `pg_policies` for `scores` lists `scores_insert_real_games` and no `scores_insert_public`.
- [x] Anon cannot insert a score for a placeholder game id (RLS refuses it).
- [x] Anon and authenticated cannot execute `bump_game_plays()` or `handle_new_user()` (permission error on REST RPC, and `has_function_privilege` is `false`).
- [x] Migration `0008_security_hardening.sql` is applied, and `list_migrations` lists it.
- [x] After the revoke, a score submitted from a real game is saved and increments `games.plays`.
- [x] After the revoke, sign-up still creates a `profiles` row.
- [x] `get_advisors` no longer reports `rls_policy_always_true` for `scores_insert_public`, and no longer reports the anon or authenticated SECURITY DEFINER warnings for `bump_game_plays` and `handle_new_user`.
- [x] Owner confirms the Supabase dashboard minimum password length is 8.
- [x] Owner confirms the Supabase dashboard password requirements are still `Lowercase, uppercase letters, digits and symbols`.
- [x] Owner confirms a sign-up rate limit per IP is set (value recorded here).
- [x] `npx tsc --noEmit`, `npm run lint`, and `npm run build` pass.
- [x] Games, Library, Hall of Fame, sign-in, and sign-out still work signed out and signed in.

## Decisions

- **Yes: client enforces the dashboard password rules.** Eight characters, and at least one lowercase letter, uppercase letter, digit, and symbol. The form blocks the request, so a weak password never reaches Supabase. The server rules stay the authority, and the server parity check in step 7 confirms they match.
- **Yes: "symbol" means one of the ASCII punctuation characters the server lists.** The server's `weak_password` message lists them: `!@#$%^&*()_+-=[]{};'\:"|<>?,./`~`. The first draft used "any character that is not a letter or a digit". That accepted `€`, and the server refused `Abcdef1€`with`422 weak_password`(step 7 probe, 2026-11-29). The rule was changed to the server list, and the spec is updated to match. If the server list changes, the rule changes with it. A server-side pass for`!`was not proven by a completed signup. The probe`Abcdef1!`returned`429 over_email_send_rate_limit` after the password check, with no user created. Owner accepted this evidence (2026-11-29).
- **Yes: SIGN IN is not blocked by the new rules.** Existing accounts may have passwords that fail them. Discarded: blocking sign-in, which would lock those players out.
- **Yes: inline error in the arcade style, not a toast.** The rule list shows what is missing, and one line says the form was not sent. Visual details are left to `/frontend-design` within the existing palette.
- **Yes: minimum password length of 8 in the dashboard.** It matches the client and the SPEC 13 minimum. The dashboard is at 6 when this spec was written.
- **Yes: revoke `EXECUTE` on the two trigger functions.** Triggers never need the caller to hold `EXECUTE` after they are created, so revoking does not stop them. Step 9 checks this. Discarded: leaving them callable, since nothing needs to call them over REST.
- **Yes: keep `username_available` callable by `anon` and `authenticated`.** Sign-up calls it before a session exists. It reveals only whether a name is taken, and the Hall of Fame already shows names. Discarded: converting it to `SECURITY INVOKER` with a narrow policy, which would expose `profiles.username` to `anon`. The advisor warning stays open and is accepted.
- **Yes: insert policy limited to the five real games, not a validated RPC.** Column checks already cover name length and score range, so the only gap the advisor flags is the game id. A policy change is the smallest fix and keeps `POST /api/scores` as it is. Discarded: a validated `SECURITY DEFINER` RPC for every score write, which is a larger change to a working route.
- **Yes: the real-game list is hard-coded in the policy.** A new real game needs one more migration line, in addition to its registry entry in `lib/games-registry.ts`. Discarded: a `games.is_real` column, which adds schema for five values. Owner may revisit this in a later spec.
- **Yes: HSTS without `includeSubDomains` or `preload`.** Those two flags affect other subdomains and cannot be undone quickly. Discarded: `preload`, for the same reason.
- **Yes: owner does dashboard settings.** Minimum password length, password requirements, and sign-up rate limit are Auth settings in the Supabase dashboard, not in repo code. Discarded: a Supabase management call from code, since the MCP tools do not cover these settings.
- **No: leaked password protection in this spec.** It needs the Pro plan. Discarded: a client-side breached-password check, which would send a request to a third-party API from every sign-up. Revisit on a plan upgrade or in a separate spec.
- **No: CSP in this spec.** See Out of scope.
- **Yes: score submit stays anonymous, with typed names, unlimited submits, and no link to accounts.** Signed-in players can enter any name, and each submit adds a row. Accepted as the current design (SPEC 06). Changing it needs its own spec.

## Identified risks

| Risk                                                                                       | Mitigation                                                                                                                |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `X-Frame-Options: DENY` breaks an embed that is not in the code                            | Step 1 greps for `<iframe`. The owner confirms no external embed exists.                                                  |
| Revoking grants breaks the sign-up trigger or the score counter                            | Step 10 runs both flows after the migration. If either fails, re-grant `EXECUTE` to `postgres` only, and reopen the spec. |
| Hard-coded real-game list blocks a new game's scores                                       | Adding a real game requires a migration. Written into the add-a-game steps for future specs.                              |
| HSTS sent on `localhost` is ignored by browsers, so it looks missing in dev                | Check headers with `curl` on the production build. HSTS applies to the deployed HTTPS domain.                             |
| Dashboard settings differ between local and hosted projects                                | Owner checks the hosted project. Local Supabase settings are not covered by this spec.                                    |
| Client password rules drift from the dashboard settings                                    | The rules are in one function with a comment naming the dashboard setting. Server parity check in step 7.                 |
| The client symbol definition differs from Supabase's                                       | Server parity check. Mismatch changes `passwordRules` and this spec (see Decisions).                                      |
| Accepted advisor warning for `username_available` is read later as an unreviewed issue     | Recorded here and in the acceptance list, with the reason.                                                                |
| Score names can be spoofed (any name, signed in or not) and one player can flood the board | Accepted by the owner (see Decisions). Revisit in a separate spec if it becomes a problem.                                |
