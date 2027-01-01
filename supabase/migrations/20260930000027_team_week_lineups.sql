-- One row per team per playoff week: the roster that week with each player's pre-week projection and what he actually
-- scored. Parallel Universe uses it to score a team that had no real game that week: its best lineup by projection,
-- scored with those players' actual points. Written by scripts/sync-week-lineups.ts.
create table if not exists team_week_lineups (
  season_id int not null references seasons(id),
  week_number int not null,
  team_id int not null references teams(id),
  roster_positions text[] not null,
  -- { "<sleeper player id>": { "pos": "RB", "proj": 14.2 | null, "pts": 9.8 } }
  players jsonb not null,
  synced_at timestamptz not null default now(),
  primary key (season_id, week_number, team_id)
);

alter table team_week_lineups enable row level security;
drop policy if exists "public read" on team_week_lineups;
create policy "public read" on team_week_lineups for select to anon, authenticated using (true);
drop policy if exists "admin write" on team_week_lineups;
create policy "admin write" on team_week_lineups for all to authenticated using (is_admin()) with check (is_admin());
