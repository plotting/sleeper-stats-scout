// Regular-season points against the playoffs: who scored the most and still missed, who scored the least and still got in.

import type { MatchupScoresView } from '@/types/database';

export interface SeasonTeamPoints {
  teamId: number;
  team: string;
  season: number;
  points: number;
  games: number;
  ppg: number;
  wins: number;
  losses: number;
  ties: number;
  /** 1 = most points in the league that season */
  pointsRank: number;
  /** 1 = best record that season (wins, then points) */
  standingRank: number;
  teams: number;
  madePlayoffs: boolean;
}

/**
 * Every team's regular season (playoff and consolation games left out) for seasons that are finished and whose bracket is known.
 * `bracketTeams(seasonId)` returns the teams in that season's winners bracket, or null/empty when it isn't known yet; such
 * seasons are skipped, as are seasons whose regular season isn't over (fewer games than `regularWeeks`) or where some team
 * hasn't played every game.
 */
export function seasonTeamPoints(
  rows: MatchupScoresView[],
  bracketTeams: (seasonId: number) => Set<number> | null | undefined,
  /** regular-season weeks in that season; a season with fewer games played than this is still in progress */
  regularWeeks: (seasonId: number) => number = () => 0,
): SeasonTeamPoints[] {
  type Acc = { teamId: number; team: string; season: number; points: number; games: number; wins: number; losses: number; ties: number };
  const acc = new Map<string, Acc>();
  const add = (season: number, id: number | null, name: string | null, score: number | null, opp: number | null) => {
    if (id == null || score == null || opp == null) return;
    const key = `${season}-${id}`;
    const a = acc.get(key) ?? { teamId: id, team: name ?? `Team ${id}`, season, points: 0, games: 0, wins: 0, losses: 0, ties: 0 };
    a.points += score; a.games++;
    if (score > opp) a.wins++; else if (score < opp) a.losses++; else a.ties++;
    acc.set(key, a);
  };
  for (const m of rows) {
    if (m.season_id == null || m.is_playoff || m.is_consolation) continue;
    add(m.season_id, m.home_team_id, m.home_team_name, m.home_score, m.away_score);
    add(m.season_id, m.away_team_id, m.away_team_name, m.away_score, m.home_score);
  }

  const bySeason = new Map<number, Acc[]>();
  for (const a of acc.values()) bySeason.set(a.season, [...(bySeason.get(a.season) ?? []), a]);

  const out: SeasonTeamPoints[] = [];
  for (const [season, teams] of bySeason) {
    const bracket = bracketTeams(season);
    if (!bracket || bracket.size === 0) continue;
    const maxGames = Math.max(...teams.map((t) => t.games));
    if (teams.some((t) => t.games < maxGames)) continue; // someone is still missing games
    if (maxGames < regularWeeks(season)) continue; // the regular season isn't over
    const byPoints = [...teams].sort((x, y) => y.points - x.points);
    const byRecord = [...teams].sort((x, y) => (y.wins + y.ties * 0.5) - (x.wins + x.ties * 0.5) || y.points - x.points);
    for (const t of teams) {
      out.push({
        ...t, ppg: t.games > 0 ? t.points / t.games : 0,
        pointsRank: byPoints.indexOf(t) + 1, standingRank: byRecord.indexOf(t) + 1, teams: teams.length,
        madePlayoffs: bracket.has(t.teamId),
      });
    }
  }
  return out;
}

/** Highest scoring teams that missed the playoffs, and the lowest scoring teams that made them. */
export function playoffPointExtremes(all: SeasonTeamPoints[], limit = 10) {
  return {
    missedMost: all.filter((t) => !t.madePlayoffs).sort((a, b) => b.points - a.points).slice(0, limit),
    madeLeast: all.filter((t) => t.madePlayoffs).sort((a, b) => a.points - b.points).slice(0, limit),
  };
}
