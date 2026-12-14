import test from 'node:test';
import assert from 'node:assert/strict';
import { playoffPointExtremes, seasonTeamPoints } from '../src/utils/playoffPoints';
import type { MatchupScoresView } from '../src/types/database';

const g = (season: number, week: number, h: number, a: number, hs: number | null, as: number | null, extra: Partial<MatchupScoresView> = {}) =>
  ({ season_id: season, week_number: week, is_playoff: false, is_consolation: false, home_team_id: h, away_team_id: a,
    home_team_name: `T${h}`, away_team_name: `T${a}`, home_score: hs, away_score: as, ...extra }) as unknown as MatchupScoresView;

// season 1: four teams, two weeks; the bracket is teams 1 and 2. Team 3 scores the most but misses; team 1 gets in with fewer points than three of the four.
const rows = [
  g(1, 1, 1, 3, 80, 150), g(1, 1, 2, 4, 100, 90),
  g(1, 2, 1, 4, 85, 70), g(1, 2, 2, 3, 120, 160),
  g(1, 3, 1, 2, 999, 999, { is_playoff: true }),                 // playoff games don't count
  g(1, 3, 3, 4, 999, 999, { is_consolation: true }),              // neither do consolation games
  // season 2: bracket unknown -> skipped; season 3: a team is missing a game -> skipped
  g(2, 1, 1, 2, 100, 90),
  g(3, 1, 1, 2, 100, 90), g(3, 1, 3, 4, 100, 90), g(3, 2, 1, 2, 100, 90),
];
const bracket = (s: number) => (s === 1 ? new Set([1, 2]) : s === 3 ? new Set([1]) : null);
const all = seasonTeamPoints(rows, bracket);

test('only finished seasons with a known bracket are included', () => {
  assert.deepEqual([...new Set(all.map((t) => t.season))], [1]);
  assert.equal(all.length, 4);
});

test('regular-season totals, records and ranks leave playoff and consolation games out', () => {
  const t3 = all.find((t) => t.teamId === 3)!;
  assert.equal(t3.points, 310); assert.equal(t3.games, 2); assert.equal(t3.ppg, 155);
  assert.equal(t3.pointsRank, 1);
  assert.equal(t3.madePlayoffs, false);
  const t1 = all.find((t) => t.teamId === 1)!;
  assert.equal(t1.points, 165); assert.equal(t1.pointsRank, 3);
  assert.equal(t1.madePlayoffs, true);
  assert.deepEqual([t1.wins, t1.losses], [1, 1]);
});

test('the extremes: highest scorers that missed, lowest scorers that got in', () => {
  const { missedMost, madeLeast } = playoffPointExtremes(all, 5);
  assert.deepEqual(missedMost.map((t) => t.teamId), [3, 4]);
  assert.deepEqual(madeLeast.map((t) => t.teamId), [1, 2]);
});

test('a season whose regular season is not over yet is left out', () => {
  const partial = seasonTeamPoints(rows, bracket, (s) => (s === 1 ? 3 : 0)); // season 1 played 2 games but has 3 regular weeks
  assert.equal(partial.length, 0);
  assert.equal(seasonTeamPoints(rows, bracket, (s) => (s === 1 ? 2 : 0)).length, 4);
});
