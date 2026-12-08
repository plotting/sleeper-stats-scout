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
  assert.ok(res.teams.get(4)!.buckets.every((b) => b.sure === 'out')); // out whatever else happens, and that is exact
  // team 3 wins out -> 8 wins; team 1 wins -> 9, so 3 is in either way when it wins and 2 loses... check team 1 wins out
  const t1 = res.teams.get(1)!;
  assert.ok(t1.winOut!.min >= 0.99, 'team 1 wins out and is in whatever else happens');
  assert.equal(t1.status, 'own');
  // team 2: 7 wins, needs to beat team 1 AND have team 3 lose (or win the tiebreak)
  const t2 = res.teams.get(2)!;
  assert.ok(t2.winOut!.max >= 0.99 && t2.winOut!.min < 0.99, JSON.stringify(t2.winOut));
  assert.equal(t2.status, 'hunt');
  // when team 2 wins out and team 3 wins too, it is a three-way tie at 8 wins for two spots: it has to beat at least one of 1 and 3
  assert.ok(t2.tie, 'a tie is reported');
  assert.deepEqual([...t2.tie!.rivalIds].sort(), [1, 3]);
  assert.equal(t2.tie!.slots, 2);
  assert.equal(t2.tie!.mustBeat, 1);
  assert.equal(t2.tie!.wins, 8);
  const row1 = t2.tie!.table.find((r) => r.teamId === 1)!;
  assert.equal(row1.pf, 1000);
  assert.equal(t2.tie!.table.length, 3); // every tied team is in the table
  assert.equal(t2.tie!.table.find((r) => r.teamId === 2)!.relation, 'self');
  // combined every-week record against the other two tied teams, last week (team 2 scored 70; teams 1 and 3 scored 120 and 110): 0-2
  assert.deepEqual(t2.tie!.table.find((r) => r.teamId === 2)!.everyWeek, { wins: 0, losses: 2, ties: 0 });
  assert.deepEqual(t2.help, { kind: 'any', teamIds: [3] });
  // losing leaves it needing team 3 to lose too and then winning the tiebreak: far from certain
  assert.ok(t2.byWins.find((b) => b.wins === 0)!.pct < 0.5);
  // ...but it is not zero: a team that loses can still get in on a tiebreaker, and that bucket says so rather than "out"
  const lose = t2.buckets.find((b) => b.wins === 0)!;
  assert.ok(lose.pct > 0.01 && lose.sure === null);
  assert.ok(lose.tie, 'the tie that could still save it is described');
  // winning out and team 3 losing is in for certain; the bucket says which teams' results settle it
  const win = t2.buckets.find((b) => b.wins === 1)!;
  assert.deepEqual(win.safeIf, { kind: 'any', teamIds: [3] });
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

test('exact scenarios agree with an independent brute-force simulation (ties, tiebreakers and all)', () => {
  const N = 6, SPOTS = 3, STD = 20;
  const past: number[][] = [ // scores in weeks 1-3
    [110, 95, 120], [100, 105, 90], [98, 102, 99], [92, 100, 97], [105, 90, 100], [85, 99, 94],
  ];
  const wins = [2, 1, 2, 1, 2, 1]; // after three weeks (arbitrary but consistent enough: ties are likely)
  const pf = past.map((r) => r.reduce((a, b) => a + b, 0));
  const means = pf.map((x) => x / 3);
  const matches: Array<[number, number]> = [[0, 1], [2, 3], [4, 5]]; // week 4
  const h2hW = Array.from({ length: N }, () => new Array(N).fill(0)), h2hG = Array.from({ length: N }, () => new Array(N).fill(0));
  h2hG[0][2] = h2hG[2][0] = 1; h2hW[0][2] = 1; // 0 beat 2 earlier
  h2hG[1][3] = h2hG[3][1] = 1; h2hW[3][1] = 1;

  const teams = past.map((_, i) => ({ teamId: i + 1, wins: wins[i], pf: pf[i] }));
  const games = matches.map(([h, a]) => mkGame(4, h + 1, a + 1, means[h], means[a], STD));
  const pastScores = new Map(past.map((r, i) => [i + 1, new Map(r.map((s, w) => [w + 1, s] as [number, number]))]));
  const mapOf = (m: number[][]) => new Map(m.map((row, i) => [i + 1, new Map(row.map((v, j) => [j + 1, v] as [number, number]).filter(([j]) => j !== i + 1))]));
  const res = playoffScenarios({ teams, games, pastScores, pastH2H: { wins: mapOf(h2hW), games: mapOf(h2hG) }, bracketSize: SPOTS, rng: mulberry32(11), samples: 600 });

  // brute force: sample every score, decide winners from the scores, rank by wins then the league's tiebreakers
  const rng = mulberry32(5);
  const gauss = () => { let u = 0; while (u === 0) u = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng()); };
  const SIMS = 120000, hits = new Array(N).fill(0);
  for (let s = 0; s < SIMS; s++) {
    const w = wins.slice(), pfS = pf.slice(), w4 = new Array(N).fill(0);
    const hw = h2hW.map((r) => r.slice()), hg = h2hG.map((r) => r.slice());
    for (const [h, a] of matches) {
      const hs = means[h] + STD * gauss(), as = means[a] + STD * gauss();
      w4[h] = hs; w4[a] = as; pfS[h] += hs; pfS[a] += as; hg[h][a]++; hg[a][h]++;
      if (hs > as) { w[h]++; hw[h][a]++; } else { w[a]++; hw[a][h]++; }
    }
    const order = [...Array(N).keys()].sort((x, y) => w[y] - w[x]);
    const cut = w[order[SPOTS - 1]];
    const above = order.filter((i) => w[i] > cut), group = order.filter((i) => w[i] === cut);
    const slots = SPOTS - above.length;
    const chosen = new Set(above);
    if (group.length <= slots) group.forEach((i) => chosen.add(i));
    else {
      const key = (a: number) => {
        let ap = 0, hwn = 0, hgn = 0;
        for (const b of group) if (b !== a) {
          for (let wk = 0; wk < 4; wk++) { const sa = wk < 3 ? past[a][wk] : w4[a], sb = wk < 3 ? past[b][wk] : w4[b]; ap += sa > sb ? 1 : 0; }
          hwn += hw[a][b]; hgn += hg[a][b];
        }
        return [ap, pfS[a], hgn ? hwn / hgn : 0.5, rng()];
      };
      const keys = new Map(group.map((a) => [a, key(a)]));
      [...group].sort((x, y) => { const kx = keys.get(x)!, ky = keys.get(y)!; for (let k = 0; k < 4; k++) if (Math.abs(kx[k] - ky[k]) > 1e-9) return ky[k] - kx[k]; return 0; }).slice(0, slots).forEach((i) => chosen.add(i));
    }
    for (const i of chosen) hits[i]++;
  }
  for (let i = 0; i < N; i++) {
    const exact = res.teams.get(i + 1)!.odds, brute = hits[i] / SIMS;
    assert.ok(Math.abs(exact - brute) < 0.012, `team ${i + 1}: scenarios ${exact.toFixed(4)} vs brute force ${brute.toFixed(4)}`);
  }
});

test('a tie that the weeks left cannot turn against a team is reported as safe, and counts as certain', () => {
  const teams = [1, 2, 3, 4].map((id) => ({ teamId: id, wins: 5, pf: 1000 }));
  const games = [mkGame(4, 1, 2, 100, 100), mkGame(4, 3, 4, 100, 100)];
  const empty = new Map<number, Map<number, number>>();
  const run = (t1: number[], t3: number[]) => {
    const past = new Map([[1, new Map(t1.map((s, i) => [i + 1, s] as [number, number]))], [2, new Map([[1, 50], [2, 50], [3, 50]])], [3, new Map(t3.map((s, i) => [i + 1, s] as [number, number]))], [4, new Map([[1, 50], [2, 50], [3, 50]])]]);
    return playoffScenarios({ teams, games, pastScores: past, pastH2H: { wins: empty, games: empty }, bracketSize: 1, rng: mulberry32(3), samples: 100 });
  };
  // team 1 beat team 3 in all three weeks, so even a tie with team 3 for the one spot can't go against it
  const dominant = run([200, 200, 200], [100, 100, 100]).teams.get(1)!;
  const winB = dominant.buckets.find((b) => b.wins === 1)!;
  assert.equal(winB.sure, 'in');
  assert.ok(winB.tie && winB.tie.safe && winB.tie.rivalIds.includes(3));
  // beat team 3 in only two of three weeks: one good week for team 3 could level it, so the tie is not safe
  const close = run([200, 200, 100], [100, 100, 150]).teams.get(1)!;
  const winC = close.buckets.find((b) => b.wins === 1)!;
  assert.equal(winC.sure, null);
  assert.ok(winC.tie && !winC.tie.safe);
});

test('different teams in the tie (either of two, whichever loses) get their own table, since the combined record differs', () => {
  // 6 teams, 2 spots. Teams 2 and 3 play each other; whichever loses joins team 1 and team 4 in a three-way tie for one spot.
  const teams = [{ teamId: 1, wins: 5, pf: 500 }, { teamId: 2, wins: 6, pf: 600 }, { teamId: 3, wins: 6, pf: 600 }, { teamId: 4, wins: 5, pf: 500 }, { teamId: 5, wins: 3, pf: 300 }, { teamId: 6, wins: 3, pf: 300 }];
  const games = [mkGame(4, 2, 3, 100, 100), mkGame(4, 1, 5, 100, 100), mkGame(4, 4, 6, 100, 100)];
  // team 1 has beaten team 2 in all three weeks but lost to team 3 in all three
  const pastScores = new Map<number, Map<number, number>>([
    [1, new Map([[1, 120], [2, 120], [3, 120]])], [2, new Map([[1, 100], [2, 100], [3, 100]])], [3, new Map([[1, 140], [2, 140], [3, 140]])],
    [4, new Map([[1, 90], [2, 90], [3, 90]])], [5, new Map([[1, 80], [2, 80], [3, 80]])], [6, new Map([[1, 70], [2, 70], [3, 70]])],
  ]);
  const empty = new Map<number, Map<number, number>>();
  const res = playoffScenarios({ teams, games, pastScores, pastH2H: { wins: empty, games: empty }, bracketSize: 2, rng: mulberry32(9), samples: 100 });
  const win = res.teams.get(1)!.buckets.find((b) => b.wins === 1)!;
  assert.ok(win.ties.length >= 2, `expected a tie variant for each of teams 2 and 3, got ${win.ties.length}`);
  const with2 = win.ties.find((t) => t.rivalIds.includes(2) && !t.rivalIds.includes(3))!;
  const with3 = win.ties.find((t) => t.rivalIds.includes(3) && !t.rivalIds.includes(2))!;
  assert.ok(with2 && with3);
  // team 1's combined record in the tie is not the same in the two: it beat team 2 and lost to team 3
  const me = (t: typeof with2) => t.table.find((r) => r.relation === 'self')!.everyWeek;
  assert.notDeepEqual(me(with2), me(with3));
});
