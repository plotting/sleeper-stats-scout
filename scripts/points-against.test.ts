import test from 'node:test';
import assert from 'node:assert/strict';
import { careerPointsAgainst, seasonPointsAgainst } from '../src/utils/pointsAgainst';
import type { MatchupScoresView } from '../src/types/database';

const g = (season: number, week: number, h: number, a: number, hs: number, as: number, extra: Partial<MatchupScoresView> = {}) =>
  ({ season_id: season, week_number: week, is_playoff: false, is_consolation: false, home_team_id: h, away_team_id: a,
    home_team_name: `T${h}`, away_team_name: `T${a}`, home_score: hs, away_score: as, ...extra }) as unknown as MatchupScoresView;

const rows = [
  g(1, 1, 1, 2, 100, 90), g(1, 2, 1, 2, 80, 120),
  g(1, 3, 1, 2, 999, 999, { is_playoff: true }), // playoff games don't count
  g(2, 1, 1, 2, 70, 60),                          // season 2 is only one week old
];

test('season points against: regular season only, unfinished seasons left out', () => {
  const s = seasonPointsAgainst(rows, (id) => (id === 1 ? 2 : 14));
  assert.deepEqual(s.map((r) => [r.season, r.teamId]).sort(), [[1, 1], [1, 2]]);
  const t1 = s.find((r) => r.teamId === 1)!;
  assert.equal(t1.pa, 210); assert.equal(t1.pf, 180); assert.equal(t1.games, 2); assert.equal(t1.paPerGame, 105);
  assert.deepEqual([t1.wins, t1.losses], [1, 1]);
});

test('career points against adds every season, most first', () => {
  const c = careerPointsAgainst(rows);
  assert.deepEqual(c.map((r) => r.teamId), [1, 2]);
  assert.equal(c[0].pa, 210 + 60); assert.equal(c[0].games, 3); assert.equal(c[0].seasons, 2);
  assert.equal(c[1].pa, 180 + 70);
});
