-- Read-only role for Claude's production reads (docs/production-supabase.md, section 7).
-- Creates a NOLOGIN role, grants SELECT on games and scores, and adds two SELECT policies.
-- The role gets no password here. Prod sets it by hand (section 7). Never add a password to this file.
-- Not destructive: adds only.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'claude_readonly') then
    create role claude_readonly nologin noinherit;
  end if;
end
$$;

alter role claude_readonly set default_transaction_read_only = on;
alter role claude_readonly set statement_timeout = '10s';

grant usage on schema public to claude_readonly;
grant select on public.games, public.scores to claude_readonly;

create policy games_select_claude_readonly on public.games
  for select to claude_readonly using (true);

create policy scores_select_claude_readonly on public.scores
  for select to claude_readonly using (true);

-- Prod history (run in the prod SQL Editor after the statements above, inside begin/commit):
insert into supabase_migrations.schema_migrations (version, name) values ('post_initial', 'claude_readonly_role');
