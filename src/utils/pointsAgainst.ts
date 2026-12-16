// Points against: how many points opponents scored against a team in its regular-season games.

import type { MatchupScoresView } from '@/types/database';

export interface PointsAgainstRow {
  teamId: number;
  team: string;
  /** set for single seasons; career rows leave it out */
  season?: number;
  /** seasons included (career rows) */
  seasons: number;
  pa: number;
  pf: number;
  games: number;
  paPerGame: number;
  wins: number;
  losses: number;
  ties: number;
}

type Acc = { teamId: number; team: string; season: number; pa: number; pf: number; games: number; wins: number; losses: number; ties: number };

function tally(rows: MatchupScoresView[]): Acc[] {
  const acc = new Map<string, Acc>();
  const add = (season: number, id: number | null, name: string | null, mine: number | null, theirs: number | null) => {
    if (id == null || mine == null || theirs == null) return;
    const key = `${season}-${id}`;
    const a = acc.get(key) ?? { teamId: id, team: name ?? `Team ${id}`, season, pa: 0, pf: 0, games: 0, wins: 0, losses: 0, ties: 0 };
    a.pa += theirs; a.pf += mine; a.games++;
    if (mine > theirs) a.wins++; else if (mine < theirs) a.losses++; else a.ties++;
    acc.set(key, a);
  };
  for (const m of rows) {
    if (m.season_id == null || m.is_playoff || m.is_consolation) continue; // regular season only
    add(m.season_id, m.home_team_id, m.home_team_name, m.home_score, m.away_score);
    add(m.season_id, m.away_team_id, m.away_team_name, m.away_score, m.home_score);
  }
  return [...acc.values()];
}

const finish = (a: Acc, season: number | undefined, seasons: number): PointsAgainstRow => ({
  teamId: a.teamId, team: a.team, season, seasons, pa: a.pa, pf: a.pf, games: a.games, paPerGame: a.games > 0 ? a.pa / a.games : 0, wins: a.wins, losses: a.losses, ties: a.ties,
});

/** Every team-season of a finished regular season (a season with fewer games than `regularWeeks` played so far is left out). */
export function seasonPointsAgainst(rows: MatchupScoresView[], regularWeeks: (seasonId: number) => number = () => 0): PointsAgainstRow[] {
  const all = tally(rows);
  const maxGames = new Map<number, number>();
  for (const a of all) maxGames.set(a.season, Math.max(maxGames.get(a.season) ?? 0, a.games));
  return all
    .filter((a) => (maxGames.get(a.season) ?? 0) >= regularWeeks(a.season) && a.games === maxGames.get(a.season))
    .map((a) => finish(a, a.season, 1));
}

/** Each team's regular-season totals across every season played so far. */
export function careerPointsAgainst(rows: MatchupScoresView[]): PointsAgainstRow[] {
  const byTeam = new Map<number, Acc & { seasons: Set<number> }>();
  for (const a of tally(rows)) {
    const t = byTeam.get(a.teamId) ?? { ...a, pa: 0, pf: 0, games: 0, wins: 0, losses: 0, ties: 0, seasons: new Set<number>() };
    t.team = a.team; t.pa += a.pa; t.pf += a.pf; t.games += a.games; t.wins += a.wins; t.losses += a.losses; t.ties += a.ties; t.seasons.add(a.season);
    byTeam.set(a.teamId, t);
  }
  return [...byTeam.values()].map((t) => finish(t, undefined, t.seasons.size)).sort((x, y) => y.pa - x.pa);
}
