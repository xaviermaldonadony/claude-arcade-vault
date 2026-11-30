-- Claude's read-only prod login (docs/production-supabase.md, section 7).
-- LOCAL ONLY: this file is git-ignored (supabase/prod/*.local.sql). Never rename it, never commit it.
-- Replace <PASSWORD> with your own password, then paste the whole file into the prod SQL Editor.
-- Run once, after supabase/prod/post_initial_script_claude_readonly_role.sql is in prod.

begin;

alter role claude_readonly login password '<PASSWORD>' connection limit 5;

commit;
