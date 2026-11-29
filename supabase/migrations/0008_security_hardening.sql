-- SPEC 14: security hardening.
-- Two changes to objects that already exist. No new tables or columns.
-- The real-game list below must match lib/games-registry.ts. A new real game needs a new migration.

-- 1. Score inserts only for the five real games. 0001 allowed any game_id, so anon could insert
--    a score for a catalog row that is not a real game. Column checks (name, score) are unchanged.
drop policy if exists "scores_insert_public" on public.scores;

create policy "scores_insert_real_games" on public.scores
  for insert to anon, authenticated
  with check (game_id in ('asteroids', 'tetris', 'arkanoid', 'snake', 'frogger'));

-- 2. The trigger functions are not meant to be called over REST. Triggers do not need the caller
--    to hold EXECUTE after the trigger exists, so these revokes do not stop the triggers:
--    scores_bump_game_plays (bump_game_plays) and on_auth_user_created (handle_new_user).
--    Advisor 0028/0029 flagged both for anon and authenticated.
--    username_available is NOT changed here: sign-up calls it before a session exists (SPEC 14, Decisions).
revoke all on function public.bump_game_plays() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
