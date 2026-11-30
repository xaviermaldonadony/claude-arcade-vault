-- Arcade Vault: production checks after 0001-0008_initial.sql and post_initial_script_claude_readonly_role.sql.
-- Read-only. Paste into the prod SQL Editor and run. Every row must say ok.
-- On dev, scores_empty and history_has_0001_to_0008 fail by design (dev has scores and timestamp versions).
-- The claude_readonly password is set by hand (docs/production-supabase.md, section 7). It is not checked here.

with checks(name, passed) as (
  values
    -- Tables and Row Level Security
    ('table_games_rls', coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.games')), false)),
    ('table_scores_rls', coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.scores')), false)),
    ('table_profiles_rls', coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.profiles')), false)),

    -- Policies
    ('policy_games_select_public', exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'games' and policyname = 'games_select_public')),
    ('policy_scores_select_public', exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'scores' and policyname = 'scores_select_public')),
    ('policy_scores_insert_real_games', exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'scores' and policyname = 'scores_insert_real_games')),
    ('policy_profiles_select_own', exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname = 'profiles_select_own')),
    ('policy_old_scores_insert_public_gone', not exists (select 1 from pg_policies where schemaname = 'public' and policyname = 'scores_insert_public')),
    ('policy_claude_readonly_games', exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'games' and policyname = 'games_select_claude_readonly')),
    ('policy_claude_readonly_scores', exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'scores' and policyname = 'scores_select_claude_readonly')),
    ('policy_count_is_6', (select count(*) from pg_policies where schemaname = 'public') = 6),

    -- Table grants
    ('grant_anon_select_games', has_table_privilege('anon', 'public.games', 'select')),
    ('grant_anon_no_write_games', not has_table_privilege('anon', 'public.games', 'insert,update,delete')),
    ('grant_anon_select_insert_scores', has_table_privilege('anon', 'public.scores', 'select') and has_table_privilege('anon', 'public.scores', 'insert')),
    ('grant_anon_no_update_delete_scores', not has_table_privilege('anon', 'public.scores', 'update,delete')),
    ('grant_authenticated_select_profiles', has_table_privilege('authenticated', 'public.profiles', 'select')),
    ('grant_anon_no_profiles', not has_table_privilege('anon', 'public.profiles', 'select,insert,update,delete')),
    ('role_claude_readonly_safe', exists (select 1 from pg_roles where rolname = 'claude_readonly' and not rolsuper and not rolbypassrls and not rolcreatedb and not rolcreaterole)),
    ('grant_claude_readonly_select', has_table_privilege('claude_readonly', 'public.games', 'select') and has_table_privilege('claude_readonly', 'public.scores', 'select')),
    ('grant_claude_readonly_no_write', not has_table_privilege('claude_readonly', 'public.games', 'insert,update,delete') and not has_table_privilege('claude_readonly', 'public.scores', 'insert,update,delete')),
    ('grant_claude_readonly_no_profiles_auth', not has_table_privilege('claude_readonly', 'public.profiles', 'select,insert,update,delete') and not has_table_privilege('claude_readonly', 'auth.users', 'select')),

    -- Functions
    ('fn_bump_game_plays_not_callable', not has_function_privilege('anon', 'public.bump_game_plays()', 'execute') and not has_function_privilege('authenticated', 'public.bump_game_plays()', 'execute')),
    ('fn_handle_new_user_not_callable', not has_function_privilege('anon', 'public.handle_new_user()', 'execute') and not has_function_privilege('authenticated', 'public.handle_new_user()', 'execute')),
    ('fn_username_available_callable', has_function_privilege('anon', 'public.username_available(text)', 'execute')),

    -- Triggers
    ('trigger_scores_bump_game_plays', exists (select 1 from pg_trigger where tgname = 'scores_bump_game_plays' and tgrelid = 'public.scores'::regclass)),
    ('trigger_on_auth_user_created', exists (select 1 from pg_trigger where tgname = 'on_auth_user_created' and tgrelid = 'auth.users'::regclass)),

    -- Catalog data
    ('games_count_11', (select count(*) from public.games) = 11),
    ('games_real_five', (select count(*) from public.games where id in ('asteroids', 'tetris', 'arkanoid', 'snake', 'frogger')) = 5),
    ('games_no_serpentine', not exists (select 1 from public.games where id = 'serpentine')),
    ('scores_empty', not exists (select 1 from public.scores)),

    -- Migration history (0001-0008 from 0001-0008_initial.sql; the role script records version 'post_initial')
    ('history_has_0001_to_0008', (select count(*) from supabase_migrations.schema_migrations where version in ('0001', '0002', '0003', '0004', '0005', '0006', '0007', '0008')) = 8),
    ('history_has_post_initial_claude_readonly_role', exists (select 1 from supabase_migrations.schema_migrations where version = 'post_initial' and name = 'claude_readonly_role'))
)
select name, case when passed then 'ok' else 'FAIL' end as result
from checks
order by passed, name;
