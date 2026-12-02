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
  /** chance in, given the team ends with exactly k of its open games won */
  byWins: Array<{ wins: number; pct: number }>;
  /** other teams whose loss (in a game not against this team) settles it when this team wins out */
  help: { kind: 'any' | 'both'; teamIds: number[] } | null;
  /** when winning out still leaves a tie to be broken: the tie that costs this team the most, and where it stands in it today */
  tie: TieScenario | null;
  status: 'clinched' | 'own' | 'own-tiebreak' | 'help' | 'long-shot' | 'eliminated';
}

export interface TieScenario {
  /** the other teams in the tie */
  rivalIds: number[];
  /** spots left for the tied teams (including this one) */
  slots: number;
  /** wins the tied teams finish on */
  wins: number;
  /** share of this team's missed chances (when it wins out) that come from this tie */
  share: number;
  /** how many of the rivals this team has to finish ahead of in the tiebreakers to get a spot */
  mustBeat: number;
  /** today's standing against each rival: every-week record so far, points-for gap (this team minus rival), actual head-to-head so far */
  vs: Array<{ teamId: number; everyWeek: { wins: number; losses: number; ties: number }; pfGap: number; h2h: { wins: number; games: number } }>;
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
  const probIn = new Float32Array(outcomes * n);
  const tieMask = new Uint32Array(outcomes); // who was in the tiebreak
  const tieSlots = new Uint8Array(outcomes);
  const tieWins = new Float32Array(outcomes);
  const weight = new Float64Array(outcomes);
  const wins = new Float64Array(n);
  const mat = baseMat.map((r) => r.slice());
  const pfS = new Float64Array(n);
  const hw = new Float64Array(n * n), hg = new Float64Array(n * n);
  const winner = new Int8Array(all.length);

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
    let oi = 0;
    all.forEach((g, gi) => { winner[gi] = g.fixed != null ? g.fixed : (c >> oi++) & 1; });
    hw.set(h2hW); hg.set(h2hG);
    all.forEach((g, gi) => {
      const hWon = winner[gi] === 0;
      hg[g.h * n + g.a]++; hg[g.a * n + g.h]++;
      if (hWon) hw[g.h * n + g.a]++; else hw[g.a * n + g.h]++;
    });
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
    for (const i of group) probIn[base + i] = hits[i] / K;
  }

  // ----- summaries -----
  let totalW = 0;
  for (let c = 0; c < outcomes; c++) totalW += weight[c];
  const out = new Map<number, TeamScenario>();
  const myOpen = (ti: number) => open.map((g, i) => (g.h === ti || g.a === ti ? i : -1)).filter((i) => i >= 0);
  const wonBy = (c: number, i: number, ti: number) => (((c >> i) & 1) === 0 ? open[i].h : open[i].a) === ti;

  teams.forEach((t, ti) => {
    let odds = 0, lo = 1, hi = 0;
    for (let c = 0; c < outcomes; c++) { const p = probIn[c * n + ti]; odds += weight[c] * p; lo = Math.min(lo, p); hi = Math.max(hi, p); }
    odds /= totalW;
    const mine = myOpen(ti);
    const byWinsAcc = Array.from({ length: mine.length + 1 }, () => ({ w: 0, pw: 0 }));
    let woW = 0, woPw = 0, woMin = 1, woMax = 0, woAny = false;
    const woCombos: number[] = [];
    for (let c = 0; c < outcomes; c++) {
      const k = mine.filter((i) => wonBy(c, i, ti)).length;
      byWinsAcc[k].w += weight[c]; byWinsAcc[k].pw += weight[c] * probIn[c * n + ti];
      if (k === mine.length) {
        woAny = true; woW += weight[c]; woPw += weight[c] * probIn[c * n + ti];
        woMin = Math.min(woMin, probIn[c * n + ti]); woMax = Math.max(woMax, probIn[c * n + ti]);
        woCombos.push(c);
      }
    }
    const winOut = woAny ? { pct: woW > 0 ? woPw / woW : 0, min: woMin, max: woMax } : null;

    // who has to lose (in a game not against this team) for winning out to be enough
    let help: TeamScenario['help'] = null;
    if (winOut && winOut.min < OWN && winOut.max >= OWN) {
      const others = teams.map((_, oi) => oi).filter((oi) => oi !== ti);
      const loses = (c: number, oi: number) => open.some((g, i) => (g.h === oi || g.a === oi) && g.h !== ti && g.a !== ti && !wonBy(c, i, oi));
      const sufficient = (cond: (c: number) => boolean) => {
        let any = false;
        for (const c of woCombos) { if (!cond(c)) continue; any = true; if (probIn[c * n + ti] < OWN) return false; }
        return any;
      };
      const singles = others.filter((oi) => sufficient((c) => loses(c, oi)));
      if (singles.length > 0) help = { kind: 'any', teamIds: singles.map((oi) => teams[oi].teamId) };
      else {
        outer: for (let x = 0; x < others.length; x++) for (let y = x + 1; y < others.length; y++) {
          if (sufficient((c) => loses(c, others[x]) && loses(c, others[y]))) { help = { kind: 'both', teamIds: [teams[others[x]].teamId, teams[others[y]].teamId] }; break outer; }
        }
      }
    }

    // the tie that costs this team the most when it wins out
    let tie: TeamScenario['tie'] = null;
    if (winOut && winOut.min < 0.9999) {
      const lost = new Map<number, number>(); // tie mask -> weighted missed chance
      let lostAll = 0;
      for (const c of woCombos) {
        if (!(tieMask[c] & (1 << ti))) continue;
        const miss = weight[c] * (1 - probIn[c * n + ti]);
        lost.set(tieMask[c], (lost.get(tieMask[c]) ?? 0) + miss); lostAll += miss;
      }
      let bestMask = 0, bestLost = 0;
      for (const [m, v] of lost) if (v > bestLost) { bestLost = v; bestMask = m; }
      if (bestMask !== 0 && lostAll > 0) {
        const rep = woCombos.find((c) => tieMask[c] === bestMask && probIn[c * n + ti] < 0.9999)!;
        const rivals = teams.map((_, i) => i).filter((i) => i !== ti && (bestMask & (1 << i)) !== 0);
        const groupSize = rivals.length + 1;
        const vs = rivals.map((ri) => {
          let w = 0, l = 0, tt = 0;
          const mine = req.pastScores.get(t.teamId), theirs = req.pastScores.get(teams[ri].teamId);
          if (mine && theirs) for (const [wk, sc] of mine) { const o = theirs.get(wk); if (o == null) continue; if (sc > o) w++; else if (sc < o) l++; else tt++; }
          return {
            teamId: teams[ri].teamId, everyWeek: { wins: w, losses: l, ties: tt }, pfGap: t.pf - teams[ri].pf,
            h2h: { wins: h2hW[ti * n + ri], games: h2hG[ti * n + ri] },
          };
        });
        tie = { rivalIds: rivals.map((i) => teams[i].teamId), slots: tieSlots[rep], wins: tieWins[rep], share: bestLost / lostAll, mustBeat: Math.max(1, groupSize - tieSlots[rep]), vs };
      }
    }

    const clinched = lo >= 0.9999, eliminated = hi <= 0.0001;
    let status: TeamScenario['status'];
    if (clinched) status = 'clinched';
    else if (eliminated) status = 'eliminated';
    else if (winOut && winOut.min >= OWN) status = 'own';
    else if (winOut && winOut.max >= OWN) status = 'help';
    else if (winOut && winOut.pct >= 0.5) status = 'own-tiebreak';
    else status = 'long-shot';

    out.set(t.teamId, {
      teamId: t.teamId, odds, clinched, eliminated, openGames: mine.length, winOut,
      byWins: byWinsAcc.map((a, k) => ({ wins: k, pct: a.w > 0 ? a.pw / a.w : NaN })).filter((b) => Number.isFinite(b.pct)),
      help, tie, status,
    });
  });

  return { feasible: true, openGames: Gn, outcomes, teams: out };
}
