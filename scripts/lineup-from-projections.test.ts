import test from 'node:test';
import assert from 'node:assert/strict';
import { projectedLineupScore, type LineupPlayer } from '../src/utils/lineupFromProjections';

const p = (id: string, pos: string, proj: number | null, pts: number): LineupPlayer => ({ id, pos, proj, pts });
const slots = ['QB', 'RB', 'WR', 'FLEX', 'DEF', 'BN', 'BN'];

test('picks the lineup by projection, then scores it with actual points', () => {
  const players = [
    p('q1', 'QB', 20, 10), p('q2', 'QB', 15, 30), // projected better QB scored worse: still the one used
    p('r1', 'RB', 12, 5), p('r2', 'RB', 11, 25),
    p('w1', 'WR', 14, 8),
    p('d1', 'DEF', 8, 4),
  ];
  const r = projectedLineupScore(players, slots);
  // QB q1, RB r1, WR w1, FLEX r2 (best left by projection), DEF d1
  assert.deepEqual(r.chosen.map((x) => x.id).sort(), ['d1', 'q1', 'r1', 'r2', 'w1']);
  assert.equal(r.score, 10 + 5 + 8 + 25 + 4);
});

test('players with no projection (bye/out) are not started; empty slots score zero', () => {
  const players = [p('q1', 'QB', null, 40), p('q2', 'QB', 18, 12), p('r1', 'RB', 0, 30)];
  const r = projectedLineupScore(players, slots);
  assert.deepEqual(r.chosen.map((x) => x.id), ['q2']);
  assert.equal(r.score, 12);
});

test('flex fills only after dedicated slots so a flex-eligible player is not wasted', () => {
  const players = [p('r1', 'RB', 20, 1), p('r2', 'RB', 19, 2), p('w1', 'WR', 10, 3)];
  const r = projectedLineupScore(players, ['RB', 'WR', 'FLEX']);
  assert.deepEqual(r.chosen.map((x) => x.id).sort(), ['r1', 'r2', 'w1']);
});
