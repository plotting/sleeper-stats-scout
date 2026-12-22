import { useMemo } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import type { MatchupScoresView } from "@/types/database";
import type { SimFutureGame } from "@/utils/playoffSimCore";
import type { GameLock } from "@/utils/seasonSim";
import { playoffScenarios, type Bucket, type TeamScenario, type TieRow, type TieScenario } from "@/utils/playoffScenarios";
import { actualMatrix, weeklyScores } from "@/utils/seasonH2h";
import { fmtOdds } from "@/utils/oddsFormat";

function seeded(seed: number) {
  let a = seed;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const STATUS: Record<TeamScenario["status"], { label: string; className: string }> = {
  clinched: { label: "Clinched", className: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  own: { label: "Controls own destiny", className: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20" },
  hunt: { label: "In the hunt", className: "bg-amber-500/10 text-amber-300 border-amber-500/20" },
  "long-shot": { label: "Long shot", className: "bg-orange-500/10 text-orange-300 border-orange-500/20" },
  eliminated: { label: "Eliminated", className: "bg-red-500/10 text-red-300 border-red-500/20" },
};

export default function PlayoffScenarios({
  matchups,
  teams,
  games,
  locks,
  bracketSize,
  names,
}: {
  matchups: MatchupScoresView[];
  teams: Array<{ teamId: number; wins: number; ties: number; pf: number }>;
  games: SimFutureGame[];
  locks: Map<string, GameLock>;
  bracketSize: number;
  names: Map<number, string>;
}) {
  const result = useMemo(() => {
    const ids = teams.map((t) => t.teamId);
    const played = actualMatrix(matchups, ids, "regular");
    const wins = new Map<number, Map<number, number>>(), gamesMap = new Map<number, Map<number, number>>();
    for (const [a, row] of played) {
      wins.set(a, new Map([...row].map(([b, c]) => [b, c.wins + c.ties * 0.5])));
      gamesMap.set(a, new Map([...row].map(([b, c]) => [b, c.games])));
    }
    return playoffScenarios({
      teams: teams.map((t) => ({ teamId: t.teamId, wins: t.wins + t.ties * 0.5, pf: t.pf })),
      games,
      locks,
      pastScores: new Map([...weeklyScores(matchups, "regular")].map(([tid, byWeek]) => [tid, new Map([...byWeek].map(([w, v]) => [w, v.score]))])),
      pastH2H: { wins, games: gamesMap },
      bracketSize,
      rng: seeded(12345),
    });
  }, [matchups, teams, games, locks, bracketSize]);

  const nameOf = (id: number) => names.get(id) ?? `Team ${id}`;
  const rows = [...result.teams.values()].sort((a, b) => b.odds - a.odds || a.teamId - b.teamId);
  const list = (ids: number[], joiner: string) => {
    const n = ids.map(nameOf);
    return n.length <= 2 ? n.join(` ${joiner} `) : `${n.slice(0, -1).join(", ")}, ${joiner} ${n[n.length - 1]}`;
  };
  const pctClass = (p: number) => (p >= 0.9999 ? "text-emerald-300" : p <= 0.0001 ? "text-red-300" : p >= 0.5 ? "text-slate-100" : "text-amber-200");

  const bucketLabel = (b: Bucket, open: number) => {
    if (open === 1) return b.wins === 1 ? "If they win" : "If they lose";
    if (b.wins === open) return `Win out (${b.wins}-0)`;
    if (b.wins === 0) return `Lose out (0-${open})`;
    return `${b.wins}-${open - b.wins}`;
  };

  const ord = (r: number) => (r === 1 ? "1st" : r === 2 ? "2nd" : r === 3 ? "3rd" : `${r}th`);
  const rec = (e: { wins: number; losses: number; ties: number }) => `${e.wins}-${e.losses}${e.ties > 0 ? `-${e.ties}` : ""}`;

  // One tie: who is in it, where the team stands today on the combined record among them, and (if it isn't settled) what it takes.
  // Different results elsewhere put different teams in the tie, so a bucket can have several of these.
  const tieBlock = (t: TeamScenario, tie: TieScenario, hasSafe: boolean, several: boolean, index: number) => {
    const me = nameOf(t.teamId);
    const size = tie.rivalIds.length + 1;
    const rank = tie.table.findIndex((r) => r.relation === "self") + 1;
    const behind = tie.table.filter((r) => r.relation === "behind").map((r) => r.teamId);
    const spotsLeft = tie.slots - tie.sureAhead.length;
    const need = tie.mustBeat >= tie.contested.length
      ? `outscore ${list(tie.contested, "and")}`
      : tie.mustBeat === 1 ? `outscore ${list(tie.contested, "or")}` : `finish ahead of at least ${tie.mustBeat} of ${list(tie.contested, "and")}`;
    // points only matter between teams level on the combined record
    const level = (r: TieRow) => tie.table.some((o) => o !== r && o.everyWeek.wins === r.everyWeek.wins && o.everyWeek.ties === r.everyWeek.ties);
    return (
      <li key={`tie-${index}`}>
        <span className="font-medium text-slate-100">
          {several ? (index === 0 ? "Most likely" : "Or") + ": " : ""}{size === 2 ? "a two-way tie" : `a ${size}-way tie for ${tie.slots} spot${tie.slots > 1 ? "s" : ""}`} with {list(tie.rivalIds, "and")}
        </span>
        <span className="text-slate-400"> on {tie.wins} wins</span>
        <div className="mt-0.5 flex flex-wrap gap-1">
          {tie.table.map((r) => (
            <span
              key={r.teamId}
              title={`Combined every-week record against the other tied teams so far; ${r.pf.toFixed(0)} points${r.h2h.games > 0 ? `; head-to-head ${r.h2h.wins}-${r.h2h.games - r.h2h.wins}` : ""}`}
              className={cn("font-mono text-[11px] px-1.5 py-0.5 rounded border",
                r.relation === "self" ? "border-primary/50 bg-primary/10 text-slate-100" : r.relation === "ahead" ? "border-white/10 text-slate-300" : "border-white/5 text-slate-400")}
            >
              {nameOf(r.teamId)} {rec(r.everyWeek)}{level(r) ? ` · ${r.pf.toFixed(0)} pts` : ""}{r.relation === "ahead" ? " ✓" : ""}
            </span>
          ))}
        </div>
        <span className="block mt-0.5 text-slate-300">
          {tie.safe ? (
            <>Can't cost {me} a spot: already ahead of {behind.length > 0 ? list(behind, "and") : "enough of them"} on the every-week record by more than the games left can change.</>
          ) : (
            <>
              Today {me} is {ord(rank)} of {size} on that record{rank <= tie.slots ? "" : ", outside the spots"}.
              {tie.sureAhead.length > 0 && <> {list(tie.sureAhead, "and")} {tie.sureAhead.length > 1 ? "are" : "is"} already ahead for good, so {tie.sureAhead.length > 1 ? "they take" : "that takes"} {tie.sureAhead.length} of the {tie.slots} spots.</>}
              {" "}{hasSafe && !several ? "Otherwise, " : ""}For {tie.sureAhead.length > 0 ? (spotsLeft === 1 ? "the last spot" : `the last ${spotsLeft} spots`) : (spotsLeft === 1 ? "the spot" : `one of the ${spotsLeft} spots`)}, {me} has to <span className="font-medium text-slate-100">{need}</span>.
            </>
          )}
        </span>
      </li>
    );
  };

  if (!result.feasible) {
    return (
      <div>
        <h3 className="text-sm font-semibold text-slate-300 mb-1">What each team needs</h3>
        <p className="text-sm text-slate-400">{result.reason}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-slate-300 mb-1">What each team needs to make the playoffs</h3>
        <p className="text-xs text-slate-500">
          Top {bracketSize} get in. Worked out from every possible result of the {result.openGames} game{result.openGames === 1 ? "" : "s"} still open ({result.outcomes.toLocaleString()} combinations), including any results you picked above.
          Ties in wins use the league's order: combined record if all the tied teams played all the other tied teams every week (the numbers next to each name; the games left add to it), then total points, then the games they actually played each other, then a coin flip. A ✓ means that team is already ahead of this one for good. Which teams are tied depends on results elsewhere, so each possible tie gets its own line.
          Tiebreakers that depend on points not yet scored are estimated from the same projections as the odds, so the percentages inside a tie are estimates; "in whatever else happens" and "out whatever else happens" are exact.
        </p>
      </div>
      <div className="space-y-2">
        {rows.map((t) => {
          const st = STATUS[t.status];
          return (
            <div key={t.teamId} className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Link to={`/team/${t.teamId}`} className="text-primary hover:underline font-semibold">{nameOf(t.teamId)}</Link>
                <span className={cn("text-[11px] px-2 py-0.5 rounded-full border", st.className)}>{st.label}</span>
                <span className="ml-auto font-mono text-sm">{fmtOdds(t.odds)}</span>
              </div>
              {t.status === "clinched" && !t.buckets.some((b) => b.tie) && <p className="mt-2 text-sm text-slate-400">In whatever else happens.</p>}
              {t.status === "eliminated" && <p className="mt-2 text-sm text-slate-400">Out whatever else happens.</p>}
              {t.status !== "eliminated" && (t.status !== "clinched" || t.buckets.some((b) => b.tie)) && (
                <div className="mt-2 grid grid-cols-1 gap-3 md:[grid-template-columns:var(--cols)]" style={{ ['--cols' as string]: `repeat(${Math.max(1, t.buckets.length)}, minmax(0, 1fr))` }}>
                  {t.buckets.map((b) => (
                    <div key={b.wins} className="rounded-md border border-white/5 bg-black/20 p-2 min-w-[210px]">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs text-slate-400">{bucketLabel(b, t.openGames)}</span>
                        <span className={cn("font-mono text-sm font-semibold", pctClass(b.pct))}>{fmtOdds(b.pct)}</span>
                      </div>
                      <ul className="mt-1.5 space-y-1.5 list-disc pl-4 text-xs text-slate-300 marker:text-slate-600">
                        {b.sure === "in" && <li className="text-emerald-300">In whatever else happens.</li>}
                        {b.sure === "in" && b.ties.map((tie, i) => tieBlock(t, tie, false, b.ties.length > 1, i))}
                        {b.sure === "out" && <li className="text-red-300">Out whatever else happens.</li>}
                        {b.sure == null && (
                          <>
                            {b.safeIf && (
                              <li>
                                In for certain if <span className="font-medium text-slate-100">{b.safeIf.kind === "any" ? list(b.safeIf.teamIds, "or") : `both ${list(b.safeIf.teamIds, "and")}`}</span>{" "}
                                {b.safeIf.kind === "both" ? "lose" : "loses"} (in their other games).
                              </li>
                            )}
                            {b.outIf && (
                              <li>
                                Out for certain if <span className="font-medium text-slate-100">{b.outIf.kind === "any" ? list(b.outIf.teamIds, "or") : `both ${list(b.outIf.teamIds, "and")}`}</span>{" "}
                                win{b.outIf.kind === "any" ? "s" : ""} (their other games).
                              </li>
                            )}
                            {b.ties.map((tie, i) => tieBlock(t, tie, !!b.safeIf, b.ties.length > 1, i))}
                            {!b.safeIf && !b.outIf && b.ties.length === 0 && <li>Depends on a particular mix of other results.</li>}
                          </>
                        )}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
