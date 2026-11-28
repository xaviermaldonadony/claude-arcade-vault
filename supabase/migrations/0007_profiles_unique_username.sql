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
