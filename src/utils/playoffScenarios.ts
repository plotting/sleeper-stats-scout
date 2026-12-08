// "What does each team need?": with only a few games left the results can be enumerated exactly (2^games outcomes) instead of
// simulated, so we can say who has clinched, who controls their own destiny and who needs help from whom.
//
// Playoff spots go by wins. A tie across the cutoff is broken by this league's rules, in order:
//   1. combined record if the tied teams played every tied team every regular-season week (each week's scores compared)
//   2. total points scored
//   3. head-to-head record in the games they actually played each other
//   4. coin flip
// Tiebreakers 1-2 depend on scores nobody has scored yet, so within each win/loss outcome the future scores are sampled
// (conditioned on who won each game) and a tied team's chance is the share of samples where it came out on top.

import type { SimFutureGame } from './playoffSimCore';
import { matchupWinProb } from './playoffSimModel';
import { gameKey, type GameLock } from './seasonSim';

export interface ScenarioTeam { teamId: number; wins: number /* ties count 0.5 */; pf: number }

export interface ScenarioRequest {
  teams: ScenarioTeam[];
  /** games still to play, with each team's projected mean/std */
  games: SimFutureGame[];
  /** results already fixed (the user's picks): not enumerated */
  locks?: Map<string, GameLock>;
  /** regular-season scores so far: teamId -> week -> score */
  pastScores: Map<number, Map<number, number>>;
  /** games already played between two teams: wins[a][b] = a's wins over b, games[a][b] = how many times they met */
  pastH2H: { wins: Map<number, Map<number, number>>; games: Map<number, Map<number, number>> };
  bracketSize: number;
  /** tiebreak score samples per outcome (default scales down as outcomes grow) */
  samples?: number;
  /** refuse above this many open games (default 15) */
  maxOpenGames?: number;
  rng?: () => number;
}

export interface TeamScenario {
  teamId: number;
  /** chance of a playoff spot, weighting each outcome by how likely its games are */
  odds: number;
  /** in the playoffs under every outcome */
  clinched: boolean;
  /** out under every outcome */
  eliminated: boolean;
  openGames: number;
  /** if the team wins every game it has left (others playing out normally) */
  winOut: { pct: number; min: number; max: number } | null;
  /** chance in, given the team ends with exactly k of its open games won, best result first, with what settles it */
  buckets: Bucket[];
  /** same numbers, kept short */
  byWins: Array<{ wins: number; pct: number }>;
  /** other teams whose loss (in a game not against this team) settles it when this team wins out */
  help: { kind: 'any' | 'both'; teamIds: number[] } | null;
  /** when winning out still leaves a tie to be broken: the tie that costs this team the most, and where it stands in it today */
  tie: TieScenario | null;
  status: 'clinched' | 'own' | 'hunt' | 'long-shot' | 'eliminated';
}

export interface Bucket {
  /** the team wins this many of its open games */
  wins: number;
  /** chance of a spot (outcomes weighted by how likely their games are) */
  pct: number;
  /** worst and best case over the other results */
  min: number;
  max: number;
  /** settled whatever else happens, with no tiebreaker involved (a chance found only by sampling scores is not counted) */
  sure: 'in' | 'out' | null;
  /** in for certain (no tiebreaker involved) if ... */
  safeIf: { kind: 'any' | 'both'; teamIds: number[] } | null;
  /** out for certain if these teams win (all their other games) */
  outIf: { kind: 'any' | 'both'; teamIds: number[] } | null;
  /** otherwise a tie decides it: the one that costs this team the most */
  tie: TieScenario | null;
  /** every tie that matters (up to three), most likely first: results elsewhere can put different teams in it */
  ties: TieScenario[];
}

export interface TieRow {
  teamId: number;
  /** combined record against all the other tied teams over the weeks played so far (the first tiebreaker's number today) */
  everyWeek: { wins: number; losses: number; ties: number };
  /** total points so far */
  pf: number;
  /** actual games played against the other tied teams */
  h2h: { wins: number; games: number };
  /** relative to the team this tie is about */
  relation: 'self' | 'ahead' | 'behind' | 'contested';
}

export interface TieScenario {
  /** every other team in the tie */
  rivalIds: number[];
  /** rivals already ahead of this team for good on the first tiebreaker (more than the games left can change): they take spots */
  sureAhead: number[];
  /** rivals the games left could still put on either side of this team */
  contested: number[];
  /** spots left for the tied teams (including this one) */
  slots: number;
  /** wins the tied teams finish on */
  wins: number;
  /** share of this team's missed chances that come from this tie */
  share: number;
  /** this tie can't cost the team a spot: it is ahead of enough rivals by more than the weeks still to play can change */
  safe: boolean;
  /** of the contested rivals, how many this team has to finish ahead of (after the sure-ahead rivals take their spots) */
  mustBeat: number;
  /** every tied team, best first by today's first tiebreaker then points */
  table: TieRow[];
}

export interface ScenarioResult {
  feasible: boolean;
  reason?: string;
  openGames: number;
  outcomes: number;
  teams: Map<number, TeamScenario>;
}

// ---------------------------------------------------------------------------------------------------------------------
// Tiebreak ordering (exported for testing)
// ---------------------------------------------------------------------------------------------------------------------

export interface TieContext {
  /** scoreMat[week][teamIndex], NaN when a team has no score that week */
  scoreMat: Float64Array[];
  pf: ArrayLike<number>;
  /** actual head-to-head: h2hWins[a * n + b], h2hGames[a * n + b] */
  h2hWins: ArrayLike<number>;
  h2hGames: ArrayLike<number>;
  n: number;
}

/** Orders tied teams (indexes) best first by the league's rules. `coin` breaks a full tie. */
export function tieBreakOrder(group: number[], ctx: TieContext, coin: () => number): number[] {
  const { scoreMat, pf, h2hWins, h2hGames, n } = ctx;
  const allPlay = new Map<number, number>(group.map((a) => [a, 0]));
  for (const a of group) {
    let w = 0;
    for (const b of group) {
      if (a === b) continue;
      for (const wk of scoreMat) {
        const sa = wk[a], sb = wk[b];
        if (Number.isNaN(sa) || Number.isNaN(sb)) continue;
        w += sa > sb ? 1 : sa === sb ? 0.5 : 0;
      }
    }
    allPlay.set(a, w);
  }
  const h2h = new Map<number, number>(group.map((a) => [a, 0]));
  for (const a of group) {
    let w = 0, g = 0;
    for (const b of group) { if (a !== b) { w += h2hWins[a * n + b]; g += h2hGames[a * n + b]; } }
    h2h.set(a, g > 0 ? w / g : 0.5);
  }
  const flip = new Map<number, number>(group.map((a) => [a, coin()]));
  const eps = 1e-9;
  return [...group].sort((x, y) =>
    (allPlay.get(y)! - allPlay.get(x)!) ||
    (Math.abs(pf[y] - pf[x]) > eps ? pf[y] - pf[x] : 0) ||
    (Math.abs(h2h.get(y)! - h2h.get(x)!) > eps ? h2h.get(y)! - h2h.get(x)! : 0) ||
    (flip.get(y)! - flip.get(x)!));
}

/** "Controls its own destiny": winning out puts a team in at least this often even in its worst case (a tiebreaker that goes against it). */
const OWN = 0.95;

// ---------------------------------------------------------------------------------------------------------------------

function normal(rng: () => number) {
  let spare: number | null = null;
  return (mean: number, std: number) => {
    if (spare !== null) { const v = spare; spare = null; return mean + std * v; }
    let u = 0, v = 0, s = 0;
    do { u = rng() * 2 - 1; v = rng() * 2 - 1; s = u * u + v * v; } while (s === 0 || s >= 1);
    const mul = Math.sqrt((-2 * Math.log(s)) / s);
    spare = v * mul;
    return mean + std * (u * mul);
  };
}

export function playoffScenarios(req: ScenarioRequest): ScenarioResult {
  const { teams, bracketSize } = req;
  const rng = req.rng ?? Math.random;
  const n = teams.length;
  const idx = new Map(teams.map((t, i) => [t.teamId, i]));
  const maxOpen = req.maxOpenGames ?? 15;

  type G = { h: number; a: number; week: number; g: SimFutureGame; fixed: 0 | 1 | null; pHome: number };
  const all: G[] = [];
  for (const g of req.games) {
    const h = idx.get(g.homeId), a = idx.get(g.awayId);
    if (h == null || a == null) continue;
    const lock = req.locks?.get(gameKey(g));
    all.push({ h, a, week: g.week, g, fixed: lock === 'home' ? 0 : lock === 'away' ? 1 : null, pHome: matchupWinProb(g.homeMean, g.homeStd, g.awayMean, g.awayStd) });
  }
  const open = all.filter((g) => g.fixed == null);
  const Gn = open.length;
  const empty = (reason: string): ScenarioResult => ({ feasible: false, reason, openGames: Gn, outcomes: 0, teams: new Map() });
  if (all.length === 0) return empty('No games left.');
  if (Gn > maxOpen) return empty(`${Gn} games are still open; pick results for ${Gn - maxOpen} or more of them (or wait for fewer weeks) to see exact scenarios.`);

  const outcomes = 1 << Gn;
  const K = req.samples ?? Math.max(12, Math.min(200, Math.floor(1_500_000 / (outcomes * 6))));
  const baseWins = Float64Array.from(teams.map((t) => t.wins));
  const basePf = Float64Array.from(teams.map((t) => t.pf));
  for (const g of all) if (g.fixed != null) baseWins[g.fixed === 0 ? g.h : g.a] += 1;

  // base score matrix from the weeks already played; future weeks get filled per sample
  const weeks = [...new Set([...all.map((g) => g.week), ...[...req.pastScores.values()].flatMap((m) => [...m.keys()])])].sort((x, y) => x - y);
  const weekIdx = new Map(weeks.map((w, i) => [w, i]));
  const baseMat = weeks.map(() => new Float64Array(n).fill(NaN));
  for (const [tid, byWeek] of req.pastScores) {
    const ti = idx.get(tid);
    if (ti == null) continue;
    for (const [w, s] of byWeek) baseMat[weekIdx.get(w)!][ti] = s;
  }
  const h2hW = new Float64Array(n * n), h2hG = new Float64Array(n * n);
  for (const [a, row] of req.pastH2H.wins) for (const [b, v] of row) { const ai = idx.get(a), bi = idx.get(b); if (ai != null && bi != null) h2hW[ai * n + bi] = v; }
  for (const [a, row] of req.pastH2H.games) for (const [b, v] of row) { const ai = idx.get(a), bi = idx.get(b); if (ai != null && bi != null) h2hG[ai * n + bi] = v; }

  const sample = normal(rng);
  const winner = new Int8Array(all.length);
  const winnersFor = (c: number) => { let oi = 0; all.forEach((g, gi) => { winner[gi] = g.fixed != null ? g.fixed : (c >> oi++) & 1; }); };

  // Can the weeks still to play change who comes out ahead on tiebreaker 1? Bound each tied team's combined every-week
  // wins: what it has now, plus between 0 and (tied teams playing that week - 1) per week still to play, and at least one
  // for a game already decided in its favour against a tied team (call winnersFor first).
  const boundsFor = (group: number[]) => {
    const lower = new Map<number, number>(), upper = new Map<number, number>();
    for (const a of group) {
      let wv = 0;
      for (const b of group) if (a !== b) for (const row of baseMat) { const sa = row[a], sb = row[b]; if (!Number.isNaN(sa) && !Number.isNaN(sb)) wv += sa > sb ? 1 : sa === sb ? 0.5 : 0; }
      lower.set(a, wv); upper.set(a, wv);
    }
    for (const wk of new Set(all.map((g) => g.week))) {
      const playing = new Set<number>();
      all.forEach((g) => { if (g.week === wk) { playing.add(g.h); playing.add(g.a); } });
      const P = group.filter((a) => playing.has(a)).length;
      for (const a of group) {
        if (!playing.has(a)) continue;
        let minG = 0, maxG = P - 1;
        all.forEach((g, gi) => {
          if (g.week !== wk) return;
          const win = winner[gi] === 0 ? g.h : g.a, lose = winner[gi] === 0 ? g.a : g.h;
          if (win === a && group.includes(lose)) minG = 1;
          if (lose === a && group.includes(win)) maxG -= 1;
        });
        lower.set(a, lower.get(a)! + minG); upper.set(a, upper.get(a)! + maxG);
      }
    }
    return { lower, upper };
  };
  const probIn = new Float32Array(outcomes * n);
  const tieMask = new Uint32Array(outcomes); // who was in the tiebreak
  const tieSureIn = new Uint32Array(outcomes); // tied teams whose spot can't be lost to the tiebreakers, whatever the unplayed weeks bring
  const tieSureOut = new Uint32Array(outcomes);
  const tieSlots = new Uint8Array(outcomes);
  const tieWins = new Float32Array(outcomes);
  const weight = new Float64Array(outcomes);
  const wins = new Float64Array(n);
  const mat = baseMat.map((r) => r.slice());
  const pfS = new Float64Array(n);
  const hw = new Float64Array(n * n), hg = new Float64Array(n * n);

  for (let c = 0; c < outcomes; c++) {
    wins.set(baseWins);
    let w = 1;
    open.forEach((g, i) => {
      const side = (c >> i) & 1; // 0 = home wins
      wins[side === 0 ? g.h : g.a] += 1;
      w *= side === 0 ? g.pHome : 1 - g.pHome;
    });
    weight[c] = w;

    // who is in on wins alone, and who is tied across the cutoff
    const order = Array.from({ length: n }, (_, i) => i).sort((x, y) => wins[y] - wins[x]);
    const cut = wins[order[Math.min(bracketSize, n) - 1]];
    const above = order.filter((i) => wins[i] > cut).length;
    const group = order.filter((i) => wins[i] === cut);
    const slots = Math.min(bracketSize, n) - above;
    const base = c * n;
    for (const i of order) if (wins[i] > cut) probIn[base + i] = 1;
    if (group.length <= slots) { for (const i of group) probIn[base + i] = 1; continue; }

    tieMask[c] = group.reduce((m, i) => m | (1 << i), 0); tieSlots[c] = slots; tieWins[c] = cut;

    // tiebreak: sample scores for the open games given their results, plus the fixed ones
    winnersFor(c);
    hw.set(h2hW); hg.set(h2hG);
    all.forEach((g, gi) => {
      const hWon = winner[gi] === 0;
      hg[g.h * n + g.a]++; hg[g.a * n + g.h]++;
      if (hWon) hw[g.h * n + g.a]++; else hw[g.a * n + g.h]++;
    });

    // a team that is ahead of enough rivals even in the worst case keeps its spot (or loses it) whatever the scores turn out to be
    {
      const { lower, upper } = boundsFor(group);
      for (const a of group) {
        let couldBeAhead = 0, surelyAhead = 0;
        for (const b of group) {
          if (a === b) continue;
          if (!(lower.get(a)! > upper.get(b)!)) couldBeAhead++;
          if (lower.get(b)! > upper.get(a)!) surelyAhead++;
        }
        if (1 + couldBeAhead <= slots) tieSureIn[c] |= 1 << a;
        if (surelyAhead >= slots) tieSureOut[c] |= 1 << a;
      }
    }
    const hits = new Float64Array(n);
    for (let k = 0; k < K; k++) {
      for (let r = 0; r < mat.length; r++) mat[r].set(baseMat[r]);
      pfS.set(basePf);
      all.forEach((g, gi) => {
        let hs = 0, as = 0, tries = 0;
        do { hs = sample(g.g.homeMean, g.g.homeStd); as = sample(g.g.awayMean, g.g.awayStd); tries++; }
        while (tries < 25 && (winner[gi] === 0 ? hs <= as : as <= hs));
        if (winner[gi] === 0 ? hs <= as : as <= hs) [hs, as] = [as, hs];
        const row = mat[weekIdx.get(g.week)!];
        row[g.h] = hs; row[g.a] = as;
        pfS[g.h] += hs; pfS[g.a] += as;
      });
      const ranked = tieBreakOrder(group, { scoreMat: mat, pf: pfS, h2hWins: hw, h2hGames: hg, n }, rng);
      for (let r = 0; r < slots; r++) hits[ranked[r]]++;
    }
    for (const i of group) probIn[base + i] = (tieSureIn[c] >> i) & 1 ? 1 : (tieSureOut[c] >> i) & 1 ? 0 : hits[i] / K;
  }

  // ----- summaries -----
  let totalW = 0;
  for (let c = 0; c < outcomes; c++) totalW += weight[c];
  const out = new Map<number, TeamScenario>();
  const myOpen = (ti: number) => open.map((g, i) => (g.h === ti || g.a === ti ? i : -1)).filter((i) => i >= 0);
  const wonBy = (c: number, i: number, ti: number) => (((c >> i) & 1) === 0 ? open[i].h : open[i].a) === ti;
  const SURE = 0.9999;

  teams.forEach((t, ti) => {
    let odds = 0;
    for (let c = 0; c < outcomes; c++) odds += weight[c] * probIn[c * n + ti];
    odds /= totalW;
    const mine = myOpen(ti);

    // group the outcomes by how many of its own games the team wins
    const combosByWins: number[][] = Array.from({ length: mine.length + 1 }, () => []);
    for (let c = 0; c < outcomes; c++) combosByWins[mine.filter((i) => wonBy(c, i, ti)).length].push(c);

    const wins_ = (c: number, oi: number) => {
      const theirs = open.map((g, i) => (g.h === oi || g.a === oi) && g.h !== ti && g.a !== ti ? i : -1).filter((i) => i >= 0);
      return theirs.length > 0 && theirs.every((i) => wonBy(c, i, oi));
    };
    const loses = (c: number, oi: number) => open.some((g, i) => (g.h === oi || g.a === oi) && g.h !== ti && g.a !== ti && !wonBy(c, i, oi));
    const others = teams.map((_, oi) => oi).filter((oi) => oi !== ti);

    // settled by wins alone: in/out regardless of how the tiebreakers' scores fall
    const detIn = (c: number) => probIn[c * n + ti] === 1 && (!(tieMask[c] & (1 << ti)) || !!(tieSureIn[c] & (1 << ti)));
    const detOut = (c: number) => probIn[c * n + ti] === 0 && (!(tieMask[c] & (1 << ti)) || !!(tieSureOut[c] & (1 << ti)));

    const analyse = (k: number): Bucket | null => {
      const combos = combosByWins[k];
      let w = 0, pw = 0, mn = 1, mx = 0;
      for (const c of combos) { w += weight[c]; pw += weight[c] * probIn[c * n + ti]; mn = Math.min(mn, probIn[c * n + ti]); mx = Math.max(mx, probIn[c * n + ti]); }
      if (combos.length === 0) return null;

      const allIn = combos.every(detIn), allOut = combos.every(detOut);
      // what makes it certain: which other teams have to lose (in games not against this team)
      let safeIf: Bucket['safeIf'] = null;
      if (!allIn && combos.some(detIn)) {
        const sufficient = (cond: (c: number) => boolean) => {
          let any = false;
          for (const c of combos) { if (!cond(c)) continue; any = true; if (!detIn(c)) return false; }
          return any;
        };
        const singles = others.filter((oi) => sufficient((c) => loses(c, oi)));
        if (singles.length > 0) safeIf = { kind: 'any', teamIds: singles.map((oi) => teams[oi].teamId) };
        else {
          outer: for (let x = 0; x < others.length; x++) for (let y = x + 1; y < others.length; y++) {
            if (sufficient((c) => loses(c, others[x]) && loses(c, others[y]))) { safeIf = { kind: 'both', teamIds: [teams[others[x]].teamId, teams[others[y]].teamId] }; break outer; }
          }
        }
      }

      // what puts it out for certain: which other teams winning (all their other games) ends it
      let outIf: Bucket['outIf'] = null;
      if (!allOut && combos.some(detOut)) {
        const sufficientOut = (cond: (c: number) => boolean) => {
          let any = false;
          for (const c of combos) { if (!cond(c)) continue; any = true; if (!detOut(c)) return false; }
          return any;
        };
        const singles = others.filter((oi) => sufficientOut((c) => wins_(c, oi)));
        if (singles.length > 0) outIf = { kind: 'any', teamIds: singles.map((oi) => teams[oi].teamId) };
        else {
          outer2: for (let x = 0; x < others.length; x++) for (let y = x + 1; y < others.length; y++) {
            if (sufficientOut((c) => wins_(c, others[x]) && wins_(c, others[y]))) { outIf = { kind: 'both', teamIds: [teams[others[x]].teamId, teams[others[y]].teamId] }; break outer2; }
          }
        }
      }

      // the tie that costs the most when it isn't settled
      let tie: TieScenario | null = null;
      let ties: TieScenario[] = [];
      if (!allOut) {
        // which tie matters most: by the chance it costs the team a spot, or, when the tiebreakers always go its way, by how likely it is
        const lost = new Map<number, number>(), seen = new Map<number, number>();
        let lostAll = 0, seenAll = 0;
        for (const c of combos) {
          if (!(tieMask[c] & (1 << ti))) continue;
          const miss = weight[c] * (1 - probIn[c * n + ti]);
          lost.set(tieMask[c], (lost.get(tieMask[c]) ?? 0) + miss); lostAll += miss;
          seen.set(tieMask[c], (seen.get(tieMask[c]) ?? 0) + weight[c]); seenAll += weight[c];
        }
        const useMiss = lostAll > 0;
        const makeTie = (mask: number, share: number): TieScenario => {
          const withMask = combos.filter((c) => tieMask[c] === mask);
          const rep = withMask.find((c) => !detIn(c)) ?? withMask[0];
          const group = teams.map((_, i) => i).filter((i) => (mask & (1 << i)) !== 0);
          winnersFor(rep);
          const { lower, upper } = boundsFor(group);
          const rivals = group.filter((i) => i !== ti);
          const sureAhead = rivals.filter((b) => lower.get(b)! > upper.get(ti)!);
          const sureBehind = rivals.filter((b) => lower.get(ti)! > upper.get(b)!);
          const contested = rivals.filter((b) => !sureAhead.includes(b) && !sureBehind.includes(b));
          const slotsLeft = tieSlots[rep] - sureAhead.length;
          const rows: TieRow[] = group.map((x) => {
            let wn = 0, ls = 0, tt = 0, hwn = 0, hgn = 0;
            const mine2 = req.pastScores.get(teams[x].teamId);
            for (const y of group) {
              if (y === x) continue;
              const theirs = req.pastScores.get(teams[y].teamId);
              if (mine2 && theirs) for (const [wk, sc] of mine2) { const o = theirs.get(wk); if (o == null) continue; if (sc > o) wn++; else if (sc < o) ls++; else tt++; }
              hwn += h2hW[x * n + y]; hgn += h2hG[x * n + y];
            }
            return {
              teamId: teams[x].teamId, everyWeek: { wins: wn, losses: ls, ties: tt }, pf: teams[x].pf, h2h: { wins: hwn, games: hgn },
              relation: (x === ti ? 'self' : sureAhead.includes(x) ? 'ahead' : sureBehind.includes(x) ? 'behind' : 'contested') as TieRow['relation'],
            };
          }).sort((p, q) => (q.everyWeek.wins + q.everyWeek.ties * 0.5) - (p.everyWeek.wins + p.everyWeek.ties * 0.5) || q.pf - p.pf);
          return {
            rivalIds: rivals.map((i) => teams[i].teamId), sureAhead: sureAhead.map((i) => teams[i].teamId), contested: contested.map((i) => teams[i].teamId),
            slots: tieSlots[rep], wins: tieWins[rep], share, safe: withMask.every(detIn),
            mustBeat: Math.max(1, contested.length + 1 - slotsLeft), table: rows,
          };
        };
        // different results elsewhere put different teams in the tie (say CJ or Marshall, whichever loses their game), and the
        // combined record among the tied teams is different for each group, so every group that matters gets its own tie
        // (picked by how often they happen, so a group that costs the team nothing but changes who it is up against still shows;
        //  the one that costs the most comes first)
        const masks = [...seen].filter(([m, v]) => m !== 0 && seenAll > 0 && v / seenAll >= 0.1)
          .sort((x, y) => (lost.get(y[0]) ?? 0) - (lost.get(x[0]) ?? 0) || y[1] - x[1]).slice(0, 3);
        ties = masks.map(([m, v]) => makeTie(m, v / seenAll));
        tie = ties[0] ?? null;
      }
      return { wins: k, pct: w > 0 ? pw / w : NaN, min: mn, max: mx, sure: allIn ? 'in' : allOut ? 'out' : null, safeIf, outIf, tie, ties };
    };

    const buckets = combosByWins.map((_, k) => analyse(k)).filter((b): b is Bucket => b != null && Number.isFinite(b.pct)).sort((a, b) => b.wins - a.wins);
    const best = buckets.find((b) => b.wins === mine.length) ?? null;
    const winOut = best ? { pct: best.pct, min: best.min, max: best.max } : null;

    const clinched = Array.from({ length: outcomes }, (_, c) => c).every(detIn), eliminated = Array.from({ length: outcomes }, (_, c) => c).every(detOut);
    let status: TeamScenario['status'];
    if (clinched) status = 'clinched';
    else if (eliminated) status = 'eliminated';
    else if (winOut && winOut.min >= OWN) status = 'own';
    else if (odds < 0.05) status = 'long-shot';
    else status = 'hunt';

    out.set(t.teamId, {
      teamId: t.teamId, odds, clinched, eliminated, openGames: mine.length, winOut, buckets,
      byWins: [...buckets].reverse().map((b) => ({ wins: b.wins, pct: b.pct })),
      help: best?.safeIf ?? null, tie: best?.tie ?? null, status,
    });
  });

  return { feasible: true, openGames: Gn, outcomes, teams: out };
}
