# SPEC 15: Auth review follow-ups

> **Status:** Draft
> **Depends on:** SPEC 13 (Supabase auth), SPEC 14 (security hardening)
> **Date:** 2026-11-28
> **Objective:** Confirm the Supabase Auth dashboard settings, check the client password symbol set against the server list, and re-run the auth audit, then record the results.

## Scope

- Close the three "notes, not bugs" from the security-guidance and security-auditor auth review of 2026-11-28:
  1. Owner checks the Supabase dashboard Auth settings and records each result in this spec.
  2. Server parity check for the client symbol set in `lib/auth.ts` against the server `weak_password` list.
  3. Run `security-auditor` in `auth` mode after checks 1 and 2, then update item 6 of `.claude/agent-memory/security-auditor/accepted-risks.md` with the confirmed date.
- Expected result: mostly verification and docs. A code change happens only if the parity check fails.
- The accepted advisor warnings (`username_available` SECURITY DEFINER, leaked password protection) stay accepted. No code change for them.

**Not in this spec:**

- Audit finding F1 (database password in `.env.example` git history). Owner decision.
- Audit finding F2 (no rate limit on `POST /api/contact`).
- Content-Security-Policy. Needs its own spec.
- Changes to the password rules, unless the parity check fails.

## Data model

No new data. No tables, columns, policies, or migrations.

## Implementation plan

1. **Owner dashboard check (manual).** The owner opens the hosted Supabase project and reads these settings. The agent cannot read them: the MCP tools do not cover Auth settings (SPEC 14, Decisions). The owner writes each result in the Results table below, with the date.
   - Authentication → Sign In / Providers → Password: **Minimum password length** is 8.
   - Password requirements is `Lowercase, uppercase letters, digits and symbols`.
   - Rate limits: the **sign-up rate limit per IP** is set. Record the value.
   - Authentication → URL Configuration → **Redirect URLs** includes `http://localhost:3000/auth/callback**` and the production `/auth/callback**`. The `**` wildcard matches the query string used by the reset link (`?next=/auth/update-password`).
2. **Server parity check.** Compare the set of characters in `SYMBOL_PATTERN` in `lib/auth.ts` with the set in the server `weak_password` message: `!@#$%^&*()_+-=[]{};'\:"|<>?,./`~`. Compare as sets, not by eye. A one-time check, repeated only when either list changes.
   - Checked while writing this spec (2026-11-28): both sets have 32 characters and no difference in either direction. `€` is not matched by the client rule. Result: **match, no change**.
   - If a future check fails: change `SYMBOL_PATTERN` to the server set, change SPEC 14 Decisions to match, then run `npx tsc --noEmit`, `npm run lint`, and `npm run build`.
3. **Auditor run (auth mode).** Run `security-auditor` with mode `auth` after steps 1 and 2. It is report-only and saves its output in `.claude/agent-memory/security-auditor/`. It re-confirms each item in `accepted-risks.md`.
4. **Update the accepted-risks record.** In `accepted-risks.md`, item 6 ("Dashboard settings are not visible to the auditor") gets the confirmed date and the recorded values from step 1. Its wording changes from "not visible" to "owner-confirmed on <date>".
5. **Close the spec.** Tick the acceptance items, record the audit result, and set status to Implemented when every item is ticked. Work goes on branch `spec-15-auth-review-followups` and merges by pull request.

## Results (owner fills in)

| Check                                 | Expected                                           | Result (value and date) |
| ------------------------------------- | -------------------------------------------------- | ----------------------- |
| Dashboard minimum password length     | 8                                                  | _pending_               |
| Dashboard password requirements       | `Lowercase, uppercase letters, digits and symbols` | _pending_               |
| Dashboard sign-up rate limit per IP   | set                                                | _pending_ (value)       |
| Redirect allow list, local            | `http://localhost:3000/auth/callback**`            | _pending_               |
| Redirect allow list, production       | production origin + `/auth/callback**`             | _pending_               |
| Symbol parity (client vs server list) | identical sets                                     | match, 2026-11-28       |
| `security-auditor` auth mode          | no new unaccepted finding                          | _pending_               |

## Acceptance criteria

- [ ] Owner confirms the dashboard minimum password length is 8, and records the date.
- [ ] Owner confirms the dashboard password requirements are still `Lowercase, uppercase letters, digits and symbols`, and records the date.
- [ ] Owner confirms a per-IP sign-up rate limit is set, and records its value.
- [ ] Owner confirms the redirect allow list includes the local and production `/auth/callback**` patterns.
- [x] The client symbol set in `lib/auth.ts` equals the server `weak_password` symbol list (32 of 32, no difference). Checked 2026-11-28.
- [ ] `security-auditor` in `auth` mode runs, and its report is saved in `.claude/agent-memory/security-auditor/`.
- [ ] No new finding from the auth run is unaccepted, or each new one is recorded as an open item in this spec.
- [ ] `accepted-risks.md` item 6 is updated with the confirmed date. It no longer says "not visible to the auditor".
- [ ] The advisor warnings `username_available` and leaked password protection are still accepted. No code change was made for them.
- [ ] If any code changed (only on a parity failure), `npx tsc --noEmit`, `npm run lint`, and `npm run build` pass.

## Decisions

- **Yes: the owner checks the dashboard, not the agent.** The MCP tools do not cover Auth settings (SPEC 14, Decisions). Discarded: a Supabase Management API call from code, which needs an access token the repo must not hold.
- **Yes: parity is checked as sets.** A set comparison catches a single missing or extra character. Eyeballing does not.
- **Yes: no code change unless parity fails.** The rules already match the server.
- **Yes: the accepted advisor warnings stay accepted.** `username_available` is SECURITY DEFINER by design (SPEC 14). Leaked password protection is Pro plan only.
- **Yes: the wildcard `**` on `/auth/callback`.** It is needed for the reset link's `?next=` query (SPEC 13). The app still validates `next` with `safeNext`, so the wildcard does not open a redirect.
- **Discarded: F1, F2, and CSP in this spec.** Each has its own owner decision or spec.

## Identified risks

| Risk                                                   | Mitigation                                                                                                          |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Dashboard values change after the owner check          | Record the date. `security-auditor` auth mode repeats the check on each run.                                        |
| The `/auth/callback**` wildcard is broader than needed | It matches only paths under `/auth/callback` on the listed origin. `safeNext` still limits the post-login redirect. |
| The server symbol list changes in a Supabase update    | Step 2 repeats on any change. The rule and SPEC 14 change together.                                                 |
