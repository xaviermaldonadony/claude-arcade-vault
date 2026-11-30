---
name: accepted-risks
description: Security risks the owner has accepted or that are recorded as open in SPEC 13 and SPEC 14. The security-auditor does not re-flag these as new.
metadata:
  type: project
---

Seeded 2026-11-28 from `specs/13-supabase-auth.md` and `specs/14-security-hardening.md`. Re-confirm each one on every run.

1. **`username_available` is SECURITY DEFINER and callable by `anon` and `authenticated`.** Advisor WARN (`anon_security_definer_function_executable`, `authenticated_security_definer_function_executable`). Accepted: sign-up calls it before a session exists, and it reveals only whether a name is taken. Source: SPEC 14 Decisions.
2. **Leaked password protection off.** Advisor WARN (`auth_leaked_password_protection`). Accepted: Pro plan only. Source: SPEC 14 Out of scope.
3. **No Content-Security-Policy header.** Accepted: needs its own spec (inline scripts, Supabase, Resend, Google Fonts). Source: SPEC 14 Out of scope.
4. **Score submit is anonymous, with typed names, unlimited submits, and no rate limit on `POST /api/scores`.** Accepted by the owner. Source: SPEC 14 Decisions and Identified risks.
5. **No CAPTCHA or Turnstile on sign-up.** Out of scope for SPEC 14. Mitigation is the per-IP sign-up rate limit, which the owner sets in the dashboard.
6. **`claude_readonly` prod role.** Accepted by the owner: a NOLOGIN role (migration `0009`) that gets a login only in prod, with SELECT on `games` and `scores` and no other grants. Expected in the auditor's grant checks. Flag it only if its grants widen, it gains write or `bypassrls`, or it can read `profiles` or `auth`. Source: `docs/production-supabase.md` section 7.
7. **Dashboard settings are not visible to the auditor.** Minimum password length 8, password requirements, per-IP sign-up rate limit, and redirect allow list. Owner confirms these. Source: SPEC 14 step 8.

Link: [[audit-log]] for each run.
