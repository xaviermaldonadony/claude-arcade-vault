# Production Supabase setup

How to set up the production Supabase project from the dev project. You run every step yourself. Claude has access to dev only (through `.mcp.json`) and never to prod.

What prod gets: the full schema (tables, Row Level Security, policies, grants, functions, triggers) and the 11-game catalog. What prod does not get: dev scores, dev accounts, and dev profiles. The leaderboard and the account list start empty.

Files:

| File                                                         | Purpose                                                                               |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| `supabase/prod/0001-0008_initial.sql`                        | The one script. Migrations `0001` to `0008` in one transaction.                       |
| `supabase/prod/verify.sql`                                   | Read-only checks. Every row must say `ok`.                                            |
| `supabase/prod/post_initial_script_claude_readonly_role.sql` | Read-only role `claude_readonly` (grants, policies). Prod only, never dev. Section 7. |
| `.env.production.template`                                   | The app environment variables for the prod host.                                      |

## 0. Isolation and safety net

1. Keep prod in a separate Supabase organization from dev. The Supabase MCP login grants access to a whole organization, so never authorize the MCP client (or Claude) for the prod organization.
2. Do not add the prod project to `.mcp.json`.
3. Keep prod secrets (database password, API keys, OAuth secrets) in the host's environment settings and a password manager only. Never put them in `.env.local`, in a file in this repo, or in a chat with Claude.
4. In the prod dashboard, open Database > Backups and confirm that daily backups are on. On the Pro plan, also turn on Point-in-Time Recovery.

## 1. Schema

1. Open the prod project in the Supabase dashboard.
2. Open SQL Editor > New query.
3. Paste the whole content of `supabase/prod/0001-0008_initial.sql`.
4. Select Run.

Expected result: "Success. No rows returned".

The script runs as one transaction. If any statement fails, nothing is kept and prod stays empty. Copy the error message (no secrets) and give it to Claude to fix the script. If the error is `Already applied: public.games exists. Nothing changed.`, the script already ran on this project, or you are in the wrong project.

## 2. Verify

1. In the prod SQL Editor, paste `supabase/prod/verify.sql` and select Run. Every row must say `ok`. A `FAIL` row is sorted to the top.
2. Open Advisors > Security Advisor and Performance Advisor. These two warnings are accepted (SPEC 14):
   - `username_available` is SECURITY DEFINER (by design: sign-up calls it before a session exists).
   - Leaked password protection is off (Pro plan only).

   Any other warning: give its name to Claude.

## 3. Auth configuration (dashboard, not in SQL)

Open the dev and prod dashboards side by side and copy the settings below. Replace `<prod-domain>` with the domain that will serve the app, and `<prod-ref>` with the prod project ref.

**Authentication > URL Configuration**

- Site URL: `https://<prod-domain>`
- Redirect URLs: `https://<prod-domain>/auth/callback`. If the password reset link is rejected (it adds `?next=/auth/update-password`), also add `https://<prod-domain>/**`.

**Authentication > Sign In / Providers > Email**

- Email provider: on.
- Confirm email: on.

**Authentication > Policies / Passwords** (SPEC 14)

- Minimum password length: 8.
- Password requirements: `Lowercase, uppercase letters, digits and symbols`.

**Authentication > Rate Limits**

- Per-IP sign-up rate limit: the same value as dev.

**Authentication > SMTP**

- Set up custom SMTP. The built-in sender has a very low hourly limit and is not for production. For example, Resend SMTP with a verified domain.

**Authentication > Email Templates**

- Copy any template that is customized in dev.

**Google provider**

1. In Google Cloud Console, open the OAuth client used by dev (or create a new one for prod).
2. Add the authorized redirect URI `https://<prod-ref>.supabase.co/auth/v1/callback`.
3. In prod, under Authentication > Providers > Google, turn it on and paste the client ID and secret.

**GitHub provider**

1. A GitHub OAuth App allows only one callback URL, so create a new OAuth App for prod.
2. Set Homepage URL to `https://<prod-domain>` and Authorization callback URL to `https://<prod-ref>.supabase.co/auth/v1/callback`.
3. In prod, under Authentication > Providers > GitHub, turn it on and paste the client ID and secret.

**Other settings**

- Compare the remaining Auth settings (session length, JWT expiry, MFA) and copy any non-default value from dev.

## 4. App environment variables

Set the variables from `.env.production.template` in the hosting provider's environment settings, Production scope:

- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: prod dashboard > Project Settings > API Keys. Public by design.
- `RESEND_API_KEY`: a separate Resend key for prod. Secret.
- `CONTACT_TO_EMAIL`: the inbox for the contact form.
- `CONTACT_FROM_EMAIL`: a sender on a domain verified in Resend. `onboarding@resend.dev` only delivers to the Resend account owner.

The app does not need the database password or the secret (service_role) key. Do not set them.

No code change is needed. The app reads Supabase from these variables (`lib/supabase/client.ts`, `lib/supabase/server.ts`), and the auth redirects use the current domain (`window.location.origin`, `request.nextUrl.origin`).

## 5. Smoke test on the prod domain

1. `https://<prod-domain>/api/supabase/health` returns `{ "ok": true }`.
2. The Games page lists the 11 games.
3. Play a real game (Asteroids, Tetris, Arkanoid, Snake, or Frogger) and submit a score. The score shows in the Hall of Fame and the game's play counter goes up by 1.
4. Create an account with email and password, then confirm it from the email.
5. Sign in with Google and with GitHub.
6. Request a password reset and set a new password.
7. Send the About contact form and check the inbox.

## 6. Future migrations

The flow for every new database change:

1. Claude writes `supabase/migrations/0009_<name>.sql` (and so on), applies it to dev through the Supabase MCP, and opens a pull request.
2. You review the pull request. A file that contains `drop`, `truncate`, or `delete` must start with a `-- DESTRUCTIVE:` comment that says what it removes, and the pull request must call it out.
3. Before you touch prod, download a backup (prod dashboard > Database > Backups).
4. In the prod SQL Editor, paste the new file between `begin;` and `commit;`. Add the history line that Claude puts as a comment at the end of the file, for example:

   ```sql
   insert into supabase_migrations.schema_migrations (version, name) values ('0009', '<name>');
   ```

5. Run `supabase/prod/verify.sql` again. Claude updates it when a migration changes what it checks.

Note: dev records migrations with timestamp versions (from the MCP `apply_migration` tool), and prod records them as `0001`, `0002`, and so on. The file name in `supabase/migrations/` is the shared key.

## 7. Read-only access for Claude

Claude reads prod data through a role that can only SELECT `games` and `scores`. It cannot read `profiles`, `auth.users`, or any other table, and it cannot write anything.

### Setup (once)

1. Prod SQL Editor: run `supabase/prod/post_initial_script_claude_readonly_role.sql` between `begin;` and `commit;`, then its history line (in the file's last comment). This file is prod only. Never run it on dev. Run `supabase/prod/verify.sql`; every row says `ok`.
2. Generate a long random password and save it in your password manager. Then copy `supabase/prod/readonly-role-login.local.sql` (git-ignored; create it locally from this statement) and replace `<PASSWORD>` with the real password. Paste the file into the prod SQL Editor and run it. Never commit it, never rename it out of the `*.local.sql` pattern, and do not paste the password into any chat.

   ```sql
   begin;
   alter role claude_readonly login password '<PASSWORD>' connection limit 5;
   commit;
   ```

3. Dashboard > Connect > Transaction pooler. Build the URL: user `claude_readonly.<prod-ref>`, the pooler host and port `6543`, database `postgres`, `?sslmode=require`.
4. In your own shell profile (not in this repo), set `export PROD_DB_URL='postgresql://claude_readonly.<prod-ref>:<PASSWORD>@<pooler-host>:6543/postgres?sslmode=require'`. Start a new shell after you set it.

Claude then runs `psql "$PROD_DB_URL" -c "<SELECT ...>"`. `.claude/settings.json` asks for approval on every `psql` command.

### Limits

- Transaction pooler: session settings (`SET`) do not persist between queries. Safety comes from the grants and the role's `default_transaction_read_only` setting, not from per-session flags.
- `connection limit 5` on the role.
- `statement_timeout` is 10 seconds.

### Check it works

- `select count(*) from public.games;` returns 11.
- These must fail with a permission error: `select * from public.profiles;`, `select * from auth.users;`, `insert into public.scores ...`, `delete from public.games;`.

### Rotate the password

Run in the prod SQL Editor: `alter role claude_readonly login password '<NEW>' connection limit 5;`. Then update `PROD_DB_URL` in your shell.

### Revoke access

Run in the prod SQL Editor, as a deliberate action (this removes the role):

```sql
-- DESTRUCTIVE: removes the claude_readonly role and its grants.
drop owned by claude_readonly;
drop role claude_readonly;
```

Then unset `PROD_DB_URL` in your shell.
