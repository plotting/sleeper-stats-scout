import test from 'node:test';
import assert from 'node:assert/strict';
import { playoffScenarios, tieBreakOrder, type TieContext } from '../src/utils/playoffScenarios';
import { gameKey } from '../src/utils/seasonSim';

function mulberry32(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const ctx = (scoreMat: number[][], pf: number[], h2h: Array<[number, number, number, number]> = []): TieContext => {
  const n = pf.length;
  const hw = new Float64Array(n * n), hg = new Float64Array(n * n);
  for (const [a, b, w, g] of h2h) { hw[a * n + b] = w; hg[a * n + b] = g; hw[b * n + a] = g - w; hg[b * n + a] = g; }
  return { scoreMat: scoreMat.map((r) => Float64Array.from(r)), pf, h2hWins: hw, h2hGames: hg, n };
};
const noCoin = () => 0;

test('tiebreak 1: the better record if the tied teams played every week, ahead of total points', () => {
  // A beats B head-to-head in both weeks, but B has scored more in total
  const order = tieBreakOrder([0, 1], ctx([[100, 90], [100, 90]], [1000, 1100]), noCoin);
  assert.deepEqual(order, [0, 1]);
});

test('tiebreak 2: total points when the every-week record is level', () => {
  // each wins one week against the other; B has more points
  const order = tieBreakOrder([0, 1], ctx([[100, 90], [90, 100]], [1000, 1100]), noCoin);
  assert.deepEqual(order, [1, 0]);
});

test('tiebreak 3: actual head-to-head when points are level too', () => {
  const order = tieBreakOrder([0, 1], ctx([[100, 90], [90, 100]], [1000, 1000], [[1, 0, 1, 1]]), noCoin); // B (1) beat A (0) when they met
  assert.deepEqual(order, [1, 0]);
});

test('tiebreak 4: a coin flip when everything is level', () => {
  const c = ctx([[100, 90], [90, 100]], [1000, 1000]);
  assert.deepEqual(tieBreakOrder([0, 1], c, () => 0.9 /* both equal */), [0, 1]);
  let calls = 0;
  const seq = () => (calls++ === 0 ? 0.1 : 0.9); // team 0 draws 0.1, team 1 draws 0.9 -> team 1 first
  assert.deepEqual(tieBreakOrder([0, 1], c, seq), [1, 0]);
});

test('three-team tie: combined every-week record among all tied teams', () => {
  // week scores: A 100/100, B 90/95, C 80/120 -> A beats B twice and C once... compare combined wins
  const order = tieBreakOrder([0, 1, 2], ctx([[100, 90, 80], [100, 95, 120]], [1, 1, 1]), noCoin);
  // wins: A over B 2, over C 1 = 3 ; B over C 1 (wk1) = 1 + 0 over A ; C over B 1, over A 1 (wk2: 120>100) = 2
  assert.deepEqual(order, [0, 2, 1]);
});

const mkGame = (week: number, homeId: number, awayId: number, hm: number, am: number, std = 20) => ({ week, homeId, awayId, homeMean: hm, homeStd: std, awayMean: am, awayStd: std });

test('exact scenarios: one week left, four teams, top two make it', () => {
  const teams = [{ teamId: 1, wins: 8, pf: 1000 }, { teamId: 2, wins: 7, pf: 990 }, { teamId: 3, wins: 7, pf: 980 }, { teamId: 4, wins: 3, pf: 800 }];
  const games = [mkGame(14, 1, 2, 105, 100), mkGame(14, 3, 4, 105, 100)];
  // last week team 2 scored far below teams 1 and 3, so in a three-way tie it is the one that misses out
  const last = new Map([[1, 120], [2, 70], [3, 110], [4, 90]]);
  const past = new Map(teams.map((t) => [t.teamId, new Map([[13, last.get(t.teamId)!]])]));
  const empty = new Map<number, Map<number, number>>();
  const res = playoffScenarios({ teams, games, pastScores: past, pastH2H: { wins: empty, games: empty }, bracketSize: 2, rng: mulberry32(1) });
  assert.ok(res.feasible);
  assert.equal(res.outcomes, 4);
  // every outcome puts exactly two teams in, so the odds add up to the bracket size
  let sum = 0; for (const t of res.teams.values()) sum += t.odds;
  assert.ok(Math.abs(sum - 2) < 1e-6, String(sum));
  assert.equal(res.teams.get(4)!.status, 'eliminated');
  // team 3 wins out -> 8 wins; team 1 wins -> 9, so 3 is in either way when it wins and 2 loses... check team 1 wins out
  const t1 = res.teams.get(1)!;
  assert.ok(t1.winOut!.min >= 0.99, 'team 1 wins out and is in whatever else happens');
  assert.equal(t1.status, 'own');
  // team 2: 7 wins, needs to beat team 1 AND have team 3 lose (or win the tiebreak)
  const t2 = res.teams.get(2)!;
  assert.ok(t2.winOut!.max >= 0.99 && t2.winOut!.min < 0.99, JSON.stringify(t2.winOut));
  assert.equal(t2.status, 'help');
  // when team 2 wins out and team 3 wins too, it is a three-way tie at 8 wins for two spots: it has to beat at least one of 1 and 3
  assert.ok(t2.tie, 'a tie is reported');
  assert.deepEqual([...t2.tie!.rivalIds].sort(), [1, 3]);
  assert.equal(t2.tie!.slots, 2);
  assert.equal(t2.tie!.mustBeat, 1);
  assert.equal(t2.tie!.wins, 8);
  const vs1 = t2.tie!.vs.find((v) => v.teamId === 1)!;
  assert.equal(vs1.pfGap, 990 - 1000); // points so far, this team minus the rival
  assert.deepEqual(vs1.everyWeek, { wins: 0, losses: 1, ties: 0 }); // week 13: 70 vs 120
  assert.deepEqual(t2.help, { kind: 'any', teamIds: [3] });
  // losing leaves it needing team 3 to lose too and then winning the tiebreak: far from certain
  assert.ok(t2.byWins.find((b) => b.wins === 0)!.pct < 0.5);
});

test('picked results are fixed and shrink the enumeration', () => {
  const teams = [{ teamId: 1, wins: 8, pf: 1000 }, { teamId: 2, wins: 7, pf: 990 }, { teamId: 3, wins: 7, pf: 980 }, { teamId: 4, wins: 3, pf: 800 }];
  const games = [mkGame(14, 1, 2, 105, 100), mkGame(14, 3, 4, 105, 100)];
  const empty = new Map<number, Map<number, number>>();
  const locks = new Map([[gameKey(games[0]), 'away' as const], [gameKey(games[1]), 'home' as const]]); // 2 beats 1, 3 beats 4
  const res = playoffScenarios({ teams, games, locks, pastScores: new Map(), pastH2H: { wins: empty, games: empty }, bracketSize: 2, rng: mulberry32(2) });
  assert.equal(res.outcomes, 1);
  // 1: 8, 2: 8, 3: 8 -> three-way tie for two spots, decided by the tiebreakers
  let sum = 0; for (const t of res.teams.values()) sum += t.odds;
  assert.ok(Math.abs(sum - 2) < 1e-6);
});

test('too many open games is refused with a reason', () => {
  const teams = [1, 2].map((id) => ({ teamId: id, wins: 0, pf: 0 }));
  const games = Array.from({ length: 5 }, (_, i) => mkGame(i + 1, 1, 2, 100, 100));
  const empty = new Map<number, Map<number, number>>();
  const res = playoffScenarios({ teams, games, pastScores: new Map(), pastH2H: { wins: empty, games: empty }, bracketSize: 1, maxOpenGames: 3 });
  assert.equal(res.feasible, false);
  assert.match(res.reason!, /open/);
});
