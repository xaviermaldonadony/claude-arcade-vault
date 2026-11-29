-- Arcade Vault: production initial schema (migrations 0001 to 0008 in one file).
--
-- What it is: the 8 files in supabase/migrations/, pasted verbatim and in order. They are the exact
-- steps that built the dev database. Result: tables games, scores, profiles with RLS, policies,
-- grants, the two triggers, username_available, and the 11-game catalog. No scores, no accounts.
--
-- Run once, on the EMPTY production project only:
--   Supabase dashboard (prod project) > SQL Editor > New query > paste this whole file > Run.
--
-- Safety:
--   - One transaction. Any error rolls back everything, and prod stays as it was.
--   - The guard below stops the run if public.games already exists (second run, or wrong project).
--   - The only DROP/DELETE statements are the ones the 8 migrations already hold: 0005 deletes the
--     old 'serpentine' catalog row after copying it to 'snake', 0006 drops and re-adds the
--     games.color check, 0007 drops the on_auth_user_created trigger if it exists. On an empty
--     database none of them can remove player data.
--   - The last section records 0001 to 0008 in supabase_migrations.schema_migrations.
--
-- After it succeeds, run supabase/prod/verify.sql. Runbook: docs/production-supabase.md.

begin;

do $$
begin
  if to_regclass('public.games') is not null then
    raise exception 'Already applied: public.games exists. Nothing changed.';
  end if;
end;
$$;

-- ==== 0001_games_and_scores.sql ====

-- SPEC 06, step 1: game catalog and scores.

create table public.games (
  id text primary key,            -- URL slug, e.g. 'block-buster'
  title text not null,            -- uppercase display name
  short text not null,
  long text not null,
  cat text not null check (cat in ('ARCADE','PUZZLE','SHOOTER','VERSUS')),
  cover text not null,            -- CSS class name, e.g. 'cover-bricks'
  color text not null check (color in ('cyan','magenta','yellow','green')),
  plays integer not null default 0 check (plays >= 0)
);

create table public.scores (
  id bigint generated always as identity primary key,
  game_id text not null references public.games(id),
  name text not null check (char_length(name) between 1 and 10),
  score integer not null check (score between 0 and 10000000),
  created_at timestamptz not null default now()
);

create index scores_game_score_idx on public.scores (game_id, score desc);

-- Anonymous and signed-in callers may only read games. Writes to games happen through the trigger below.
alter table public.games enable row level security;
alter table public.scores enable row level security;

revoke insert, update, delete on public.games from anon, authenticated;
revoke update, delete on public.scores from anon, authenticated;

create policy "games_select_public" on public.games
  for select to anon, authenticated using (true);

create policy "scores_select_public" on public.scores
  for select to anon, authenticated using (true);

create policy "scores_insert_public" on public.scores
  for insert to anon, authenticated with check (true);

-- SECURITY DEFINER: the caller is anon, who has no update policy on games.
-- The function runs as its owner, so the counter update is not blocked by RLS.
create or replace function public.bump_game_plays()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.games set plays = plays + 1 where id = new.game_id;
  return new;
end;
$$;

create trigger scores_bump_game_plays
  after insert on public.scores
  for each row execute function public.bump_game_plays();

insert into public.games (id, title, short, long, cat, cover, color, plays) values
  ('block-buster', 'BLOCK BUSTER', 'Bounce the ball and smash neon walls.',
   'Pilot a paddle ship and bounce a plasma core to pulverize walls of chromatic blocks. Each level rearranges the grid into impossible patterns. How far can your streak go?',
   'ARCADE', 'cover-bricks', 'cyan', 0),
  ('fall', 'FALL', 'Fit the pieces before the ceiling crushes you.',
   'Geometric pieces descend from the darkness. Rotate them, slot them in, and clear lines to survive. The speed ramps up mercilessly every 10 lines.',
   'PUZZLE', 'cover-tetro', 'magenta', 0),
  ('serpentine', 'SERPENTINE', 'Grow without biting your own tail.',
   'A snake of light roams the grid hunting magenta cores. Every bite makes it longer and faster. One wrong move and it devours itself.',
   'ARCADE', 'cover-snake', 'green', 0),
  ('glutton', 'GLUTTON', 'Devour points and escape the ghosts.',
   'A hungry circle patrols a maze collecting glowing dots. Four specters chase it, but every so often a pill appears that reverses the roles.',
   'ARCADE', 'cover-glutton', 'yellow', 0),
  ('invaders', 'INVADERS', 'Defend the planet from alien rows.',
   'Waves of hostile pixels descend formation after formation. Move your cannon horizontally and open fire with precision before they reach the surface.',
   'SHOOTER', 'cover-invaders', 'green', 0),
  ('asteroids', 'ASTEROIDS', 'Pulverize asteroids in zero gravity.',
   'Your triangular ship drifts through absolute vacuum. Shoot and rotate to split rocks into ever-smaller fragments. Watch out for UFOs on the horizon.',
   'SHOOTER', 'cover-rocks', 'yellow', 0),
  ('frogrun', 'FROGRUN', 'Cross the pixel highway.',
   'Hop between lanes of speeding cars and drifting logs on the river. Reach the lily pads before time runs out.',
   'ARCADE', 'cover-frog', 'green', 0),
  ('pixel-duel', 'PIXEL DUEL', 'Two paddles. One ball. Maximum reflexes.',
   'The purest duel: two vertical paddles face off to bounce a glowing ball. Solo mode against the CPU or local two-player matches.',
   'VERSUS', 'cover-duel', 'cyan', 0);


-- ==== 0002_anon_table_grants.sql ====

-- SPEC 06, step 3 fix: 0001 created the tables and RLS policies but no table grants.
-- Without these, the publishable key gets "permission denied" before RLS is checked.
-- RLS still decides the rows: games is read-only, and scores takes inserts only.

grant select on public.games to anon, authenticated;
grant select, insert on public.scores to anon, authenticated;

-- scores.id is an identity column, so an insert needs its sequence.
grant usage on all sequences in schema public to anon, authenticated;


-- ==== 0003_add_tetris_game.sql ====

-- SPEC 07, step 6: add the tetris game row. No schema, RLS or grant changes.

insert into public.games (id, title, short, long, cat, cover, color, plays) values
  ('tetris', 'TETRIS', 'Stack falling blocks and clear rows.',
   'Rotate and drop falling blocks to fill complete rows. Each cleared row scores, and the blocks fall faster every ten lines. The game ends when a new block cannot enter the board.',
   'PUZZLE', 'cover-tetris', 'cyan', 0);


-- ==== 0004_add_arkanoid_game.sql ====

-- SPEC 08, step 5: add the arkanoid game row. No schema, RLS or grant changes.

insert into public.games (id, title, short, long, cat, cover, color, plays) values
  ('arkanoid', 'ARKANOID', 'Break every brick with one ball.',
   'Bounce the ball off the paddle to break every brick. Five levels, three lives, and ten points per brick. Clear all five levels to win.',
   'ARCADE', 'cover-arkanoid', 'magenta', 0);


-- ==== 0005_move_serpentine_to_snake.sql ====

-- SPEC 09, step 1: the catalog row 'serpentine' becomes 'snake', title SNAKE.
-- scores.game_id references games.id, so the row is copied, the scores are moved, then the old row is deleted.
-- No schema, RLS or grant change. The insert trigger on scores does not run on the update below.

insert into public.games (id, title, short, long, cat, cover, color, plays)
select 'snake', 'SNAKE',
  'Eat fruit, grow longer, and do not bite your own tail.',
  'Steer the snake through the grid to eat fruit. Every bite makes it longer and faster, and the walls wrap around. One life: bite your own tail and the run ends.',
  cat, cover, color, plays
from public.games
where id = 'serpentine';

update public.scores set game_id = 'snake' where game_id = 'serpentine';

delete from public.games where id = 'serpentine';


-- ==== 0006_add_frogger_game.sql ====

-- SPEC frogger-core (specs/game-jam/frogger/01-frogger-core.md), step 1: add the catalog row 'frogger'.
-- Widens the games.color check to allow 'lime' (the spec's color). Only the check constraint changes.

alter table public.games drop constraint games_color_check;
alter table public.games add constraint games_color_check
  check (color in ('cyan', 'magenta', 'yellow', 'green', 'lime'));

insert into public.games (id, title, short, long, cat, cover, color)
values (
  'frogger',
  'FROGGER',
  'Cross the road and the river without turning into mush.',
  'Guide your frog across a highway packed with cars and a river of floating logs and turtles. Fill all five bays on the other side to complete the round; each level speeds up traffic and shortens the clock. Three lives and a whole lot of asphalt ahead.',
  'ARCADE',
  'cover-frogger',
  'lime'
);


-- ==== 0007_profiles_unique_username.sql ====

-- SPEC 13 amendment: unique usernames.
-- profiles holds one row per account. username is unique and always uppercase, max 10 characters.
-- Sign-up checks availability first (username_available). The trigger is the final guard: a taken
-- name gets a numeric suffix (KAI -> KAI2), so an account is never refused because of a name race.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  created_at timestamptz not null default now(),
  constraint profiles_username_format
    check (char_length(username) between 1 and 10 and username = upper(username))
);

alter table public.profiles enable row level security;

-- A signed-in player reads only their own row. anon has no table access.
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (auth.uid() = id);

grant select on public.profiles to authenticated;

-- True when the normalized name is free. Read-only; reveals only whether a name is taken.
create or replace function public.username_available(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (
    select 1 from public.profiles
    where username = left(upper(btrim(p_name)), 10)
  );
$$;

revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

-- Creates the profile for each new account (email sign-up and OAuth alike).
-- Name source: user_metadata name, then full_name (Google), then user_name (GitHub), then the email's
-- local part (the text before @), then PLAYER1 as a last resort.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base text;
  candidate text;
  n int := 1;
begin
  base := left(upper(btrim(coalesce(
    nullif(new.raw_user_meta_data->>'name', ''),
    nullif(new.raw_user_meta_data->>'full_name', ''),
    nullif(new.raw_user_meta_data->>'user_name', ''),
    ''
  ))), 10);
  if base = '' then
    base := left(upper(btrim(split_part(coalesce(new.email, ''), '@', 1))), 10);
  end if;
  if base = '' then
    base := 'PLAYER1';
  end if;

  candidate := base;
  loop
    begin
      insert into public.profiles (id, username) values (new.id, candidate);
      return new;
    exception when unique_violation then
      n := n + 1;
      candidate := left(base, 10 - char_length(n::text)) || n::text;
    end;
  end loop;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- ==== 0008_security_hardening.sql ====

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


-- ==== migration history ====

create schema if not exists supabase_migrations;

create table if not exists supabase_migrations.schema_migrations (
  version text primary key,
  statements text[],
  name text
);

insert into supabase_migrations.schema_migrations (version, name) values
  ('0001', 'games_and_scores'),
  ('0002', 'anon_table_grants'),
  ('0003', 'add_tetris_game'),
  ('0004', 'add_arkanoid_game'),
  ('0005', 'move_serpentine_to_snake'),
  ('0006', 'add_frogger_game'),
  ('0007', 'profiles_unique_username'),
  ('0008', 'security_hardening')
on conflict (version) do nothing;

commit;
