import test from 'node:test';
import assert from 'node:assert/strict';
import { projectTeamWeek, type ProjectedPlayer } from '../src/services/playerProjections';

const P = (id: string, position: string, pts: number | null, hasGame = true): ProjectedPlayer => ({ playerId: id, position, pts, hasGame });
const positions = ['QB', 'RB', 'WR'];
const mk = (players: ProjectedPlayer[]) => {
  const byId = new Map(players.map((p) => [p.playerId, p]));
  return { byId };
};
// waiver QBs: top three 20, 19, 18 -> a pickup is worth their average (19)
const waiver = new Map<string, ProjectedPlayer[]>([
  ['QB', [P('fq1', 'QB', 20), P('fq2', 'QB', 19), P('fq3', 'QB', 18), P('fq4', 'QB', 10)]],
  ['DEF', [P('fd1', 'DEF', 9), P('fd2', 'DEF', 8), P('fd3', 'DEF', 7)]],
]);

test('a lone QB on bye is replaced by the average of the top three waiver QBs', () => {
  const q = P('q1', 'QB', 22, false), r = P('r1', 'RB', 15), w = P('w1', 'WR', 14);
  const { byId } = mk([q, r, w, ...waiver.get('QB')!]);
  const team = { teamId: 1, players: ['q1', 'r1', 'w1'], starters: ['q1', 'r1', 'w1'] };
  const out = projectTeamWeek(team, positions, byId, waiver);
  assert.equal(out.streamedCount, 1);
  assert.equal(out.benchedByeCount, 1);
  assert.ok(Math.abs(out.mean - (19 + 15 + 14)) < 1e-9);
});

test('every team that needs a QB gets the same pickup, whatever order the teams are in', () => {
  const players = [P('qa', 'QB', 22, false), P('qb', 'QB', 21, false), P('qc', 'QB', 20, false), P('r1', 'RB', 15), P('w1', 'WR', 14), ...waiver.get('QB')!];
  const { byId } = mk(players);
  const means = ['qa', 'qb', 'qc'].map((qb, i) => projectTeamWeek({ teamId: i, players: [qb, 'r1', 'w1'], starters: [qb, 'r1', 'w1'] }, positions, byId, waiver).mean);
  assert.deepEqual(means, [48, 48, 48]); // the third team does not get the leftovers
});

test('a bench QB covers the bye, so nobody is picked up', () => {
  const players = [P('q1', 'QB', 22, false), P('q2', 'QB', 12), P('r1', 'RB', 15), P('w1', 'WR', 14), ...waiver.get('QB')!];
  const { byId } = mk(players);
  const out = projectTeamWeek({ teamId: 1, players: ['q1', 'q2', 'r1', 'w1'], starters: ['q1', 'r1', 'w1'] }, positions, byId, waiver);
  assert.equal(out.streamedCount, 0);
  assert.ok(Math.abs(out.mean - (12 + 15 + 14)) < 1e-9);
});

test('a starter projected for zero (out) is replaced rather than counted as 0', () => {
  const players = [P('q1', 'QB', 0), P('r1', 'RB', 15), P('w1', 'WR', 14), ...waiver.get('QB')!];
  const { byId } = mk(players);
  const out = projectTeamWeek({ teamId: 1, players: ['q1', 'r1', 'w1'], starters: ['q1', 'r1', 'w1'] }, positions, byId, waiver);
  assert.equal(out.streamedCount, 1);
  assert.ok(Math.abs(out.mean - 48) < 1e-9);
});

test('a defense on bye is replaced the same way', () => {
  const pos = ['QB', 'DEF'];
  const players = [P('q1', 'QB', 20), P('d1', 'DEF', 8, false), ...waiver.get('DEF')!];
  const { byId } = mk(players);
  const out = projectTeamWeek({ teamId: 1, players: ['q1', 'd1'], starters: ['q1', 'd1'] }, pos, byId, waiver);
  assert.equal(out.streamedCount, 1);
  assert.ok(Math.abs(out.mean - (20 + 8)) < 1e-9); // (9 + 8 + 7) / 3 = 8
});
