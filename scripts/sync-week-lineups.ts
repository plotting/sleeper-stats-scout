// Saves, for every team and every playoff week, the roster with each player's pre-week projection and his actual
// points (table team_week_lineups). Parallel Universe scores a team that had no real game that week with its best
// lineup by projection, using those players' actual points. Safe to re-run; covers every season back to the first.
//   TSX_TSCONFIG_PATH=tsconfig.app.json npx tsx scripts/sync-week-lineups.ts
// Run by hand or from .github/workflows/sync-week-lineups.yml.

const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() { return store.size; },
} as Storage;

const { fetchAllLeagues, fetchMatchups, LEAGUE_ID } = await import('../src/services/sleeperApi');
const { buildRosterToTeamMap } = await import('../src/services/sleeperSync');
const { fetchWeekProjections } = await import('../src/services/playerProjections');
const { supabase } = await import('../src/integrations/supabase/client');

let errors = 0;
const leagues = await fetchAllLeagues(LEAGUE_ID);
console.log(`${leagues.length} seasons found`);

for (const league of leagues) {
  const year = parseInt(league.season, 10);
  const { data: season } = await supabase.from('seasons').select('id').eq('year', year).single();
  if (!season) { console.log(`${year}: no season row, skipping`); continue; }
  const start = league.settings.playoff_week_start;
  if (!start) continue;
  const lastScored = league.status === 'complete' ? start + 3 : (league.settings.last_scored_leg || 0);
  const rosterMap = await buildRosterToTeamMap(league.league_id);

  for (let week = start; week <= Math.min(lastScored, start + 3); week++) {
    try {
      const matchups = await fetchMatchups(league.league_id, week);
      if (!matchups?.length) continue;
      const proj = await fetchWeekProjections(String(year), week);
      const projById = new Map((proj ?? []).map((r) => [r.playerId, r]));
      const rows = matchups.flatMap((m) => {
        const teamId = rosterMap.get(m.roster_id);
        const ids = m.players ?? [];
        if (!teamId || ids.length === 0) return [];
        const players: Record<string, { pos: string; proj: number | null; pts: number }> = {};
        for (const id of ids) {
          const pr = projById.get(id);
          players[id] = {
            pos: pr?.position ?? '',
            proj: pr && pr.hasGame ? pr.pts : null,
            pts: m.players_points?.[id] ?? 0,
          };
        }
        return [{ season_id: season.id, week_number: week, team_id: teamId, roster_positions: league.roster_positions, players }];
      });
      if (rows.length === 0) continue;
      const { error } = await supabase.from('team_week_lineups').upsert(rows, { onConflict: 'season_id,week_number,team_id' });
      if (error) throw new Error(error.message);
      const withProj = rows.filter((r) => Object.values(r.players).some((p) => p.proj != null)).length;
      console.log(`${year} week ${week}: ${rows.length} teams saved${proj ? '' : ' (no projections available)'}, ${withProj} with projections`);
    } catch (err) {
      errors++;
      console.error(`${year} week ${week} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
process.exit(errors > 0 ? 1 : 0);
