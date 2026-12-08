import { useMemo } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import type { MatchupScoresView } from "@/types/database";
import type { SimFutureGame } from "@/utils/playoffSimCore";
import type { GameLock } from "@/utils/seasonSim";
import { playoffScenarios, type Bucket, type TeamScenario, type TieScenario } from "@/utils/playoffScenarios";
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

  const tieBlock = (t: TeamScenario, tie: TieScenario, hasSafe: boolean) => {
    const me = nameOf(t.teamId);
    const size = tie.rivalIds.length + 1;
    const where = size === 2 ? "a two-way tie" : `a ${size}-way tie for ${tie.slots} spot${tie.slots > 1 ? "s" : ""}`;
    const behind = tie.table.filter((r) => r.relation === "behind").map((r) => r.teamId);
    const spotsLeft = tie.slots - tie.sureAhead.length;
    const need = tie.mustBeat >= tie.contested.length
      ? `outscore ${list(tie.contested, "and")}`
      : tie.mustBeat === 1 ? `outscore ${list(tie.contested, "or")}` : `finish ahead of at least ${tie.mustBeat} of ${list(tie.contested, "and")}`;
    const relationLabel: Record<string, string> = { self: "this team", ahead: "ahead for good", behind: "behind for good", contested: "still in play" };
    return (
      <li>
        {tie.safe ? (
          <>{where.charAt(0).toUpperCase() + where.slice(1)} on {tie.wins} wins is possible, but it can't cost {me} a spot: already ahead of <span className="font-medium text-slate-100">{behind.length > 0 ? list(behind, "and") : "enough of them"}</span> on the every-week record by more than the games left can change.</>
        ) : (
          <>
            {hasSafe ? "Otherwise" : "Comes down to"} {where} on {tie.wins} wins.
            {tie.sureAhead.length > 0 && <> {list(tie.sureAhead, "and")} {tie.sureAhead.length > 1 ? "are" : "is"} already ahead of {me} for good on the every-week record, so {tie.sureAhead.length > 1 ? "they take" : `${nameOf(tie.sureAhead[0])} takes`} {tie.sureAhead.length} of the {tie.slots} spots and beating {tie.sureAhead.length > 1 ? "them" : nameOf(tie.sureAhead[0])} doesn't help.</>}
            {" "}{tie.sureAhead.length > 0 ? `For the last ${spotsLeft === 1 ? "spot" : `${spotsLeft} spots`}` : `For ${spotsLeft === 1 ? "the spot" : `one of the ${spotsLeft} spots`}`}, {me} has to <span className="font-medium text-slate-100">{need}</span>.
          </>
        )}
        <table className="mt-1 text-[11px] text-slate-400">
          <thead>
            <tr className="text-slate-500">
              <th className="pr-3 text-left font-normal"></th>
              <th className="pr-3 text-left font-normal" title="Record if every tied team played every other tied team every week so far">Every week, tied teams</th>
              <th className="pr-3 text-left font-normal" title="Total points scored so far">Points</th>
              <th className="pr-3 text-left font-normal" title="Games actually played between the tied teams">Head-to-head</th>
              <th className="text-left font-normal"></th>
            </tr>
          </thead>
          <tbody>
            {tie.table.map((r) => (
              <tr key={r.teamId} className={r.relation === "self" ? "text-slate-100" : undefined}>
                <td className={cn("pr-3", r.relation === "self" ? "font-medium" : "text-slate-300")}>{nameOf(r.teamId)}</td>
                <td className="pr-3 font-mono">{r.everyWeek.wins}-{r.everyWeek.losses}{r.everyWeek.ties > 0 ? `-${r.everyWeek.ties}` : ""}</td>
                <td className="pr-3 font-mono">{r.pf.toFixed(0)}</td>
                <td className="pr-3 font-mono">{r.h2h.games > 0 ? `${r.h2h.wins}-${r.h2h.games - r.h2h.wins}` : "—"}</td>
                <td className="text-[10px] text-slate-500">{relationLabel[r.relation]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <span className="block mt-1 text-[10px] text-slate-500">
          Tied teams are ranked on the combined every-week record against all the other tied teams (the games left add to it: each team scores a win for every tied team it outscores that week), then total points, then head-to-head, then a coin flip.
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
          Ties in wins use the league's order: record if the tied teams played each other every week, then total points, then the games they actually played each other, then a coin flip.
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
                <div className="mt-2 grid gap-3" style={{ gridTemplateColumns: `repeat(${Math.max(1, t.buckets.length)}, minmax(0, 1fr))` }}>
                  {t.buckets.map((b) => (
                    <div key={b.wins} className="rounded-md border border-white/5 bg-black/20 p-2 min-w-[210px]">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs text-slate-400">{bucketLabel(b, t.openGames)}</span>
                        <span className={cn("font-mono text-sm font-semibold", pctClass(b.pct))}>{fmtOdds(b.pct)}</span>
                      </div>
                      <ul className="mt-1.5 space-y-1.5 list-disc pl-4 text-xs text-slate-300 marker:text-slate-600">
                        {b.sure === "in" && <li className="text-emerald-300">In whatever else happens.</li>}
                        {b.sure === "in" && b.tie && tieBlock(t, b.tie, false)}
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
                            {b.tie && tieBlock(t, b.tie, !!b.safeIf)}
                            {!b.safeIf && !b.outIf && !b.tie && <li>Depends on a particular mix of other results.</li>}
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
