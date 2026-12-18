-- Fayans Ustasi leaderboard. Run once in the Supabase SQL editor.
-- Also turn on: Authentication > Sign In / Providers > "Allow anonymous sign-ins".

create table if not exists public.leaderboard (
  player_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 16),
  score integer not null default 0 check (score between 0 and 150000),
  stars integer not null default 0 check (stars between 0 and 450),
  levels integer not null default 0 check (levels between 0 and 150),
  updated_at timestamptz not null default now()
);

create index if not exists leaderboard_score_idx on public.leaderboard (score desc, updated_at asc);

create or replace function public.leaderboard_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists leaderboard_touch on public.leaderboard;
create trigger leaderboard_touch before insert or update on public.leaderboard
  for each row execute function public.leaderboard_touch();

alter table public.leaderboard enable row level security;

-- Everyone may read the board.
drop policy if exists "board is public" on public.leaderboard;
create policy "board is public" on public.leaderboard for select using (true);

-- A signed-in player (anonymous included) may add and change only their own row.
drop policy if exists "own row insert" on public.leaderboard;
create policy "own row insert" on public.leaderboard for insert to authenticated
  with check (player_id = auth.uid());

drop policy if exists "own row update" on public.leaderboard;
create policy "own row update" on public.leaderboard for update to authenticated
  using (player_id = auth.uid()) with check (player_id = auth.uid());
