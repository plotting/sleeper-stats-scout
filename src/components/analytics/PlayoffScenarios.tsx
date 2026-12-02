import { useMemo } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import type { MatchupScoresView } from "@/types/database";
import type { SimFutureGame } from "@/utils/playoffSimCore";
import type { GameLock } from "@/utils/seasonSim";
import { playoffScenarios, type TeamScenario } from "@/utils/playoffScenarios";
import { actualMatrix, weeklyScores } from "@/utils/seasonH2h";
import { fmtOdds } from "@/utils/oddsFormat";

function seeded(seed: number) {
  let a = seed;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const STATUS: Record<TeamScenario["status"], { label: string; className: string }> = {
  clinched: { label: "Clinched", className: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  own: { label: "Controls own destiny", className: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20" },
  "own-tiebreak": { label: "Wins out, tiebreaker", className: "bg-sky-500/10 text-sky-300 border-sky-500/20" },
  help: { label: "Needs help", className: "bg-amber-500/10 text-amber-300 border-amber-500/20" },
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
  const list = (ids: number[], joiner: string) => ids.map(nameOf).join(ids.length > 2 ? ", " : ` ${joiner} `);

  // the tie that costs a team the most when it wins out: who it has to outscore, and where it stands today
  const tieText = (t: TeamScenario): string => {
    const tie = t.tie;
    if (!tie) return "";
    const rivals = tie.rivalIds;
    const size = rivals.length + 1;
    const need = tie.mustBeat >= rivals.length
      ? `outscore ${list(rivals, "and")}`
      : tie.mustBeat === 1 ? `outscore ${list(rivals, "or")}` : `finish ahead of at least ${tie.mustBeat} of ${list(rivals, "and")}`;
    const where = size === 2 ? "a two-way tie" : `a ${size}-way tie for ${tie.slots} spot${tie.slots > 1 ? "s" : ""}`;
    const so = tie.vs.map((v) => {
      const gap = Math.abs(v.pfGap).toFixed(0);
      const meet = v.h2h.games > 0 ? `, head-to-head ${v.h2h.wins}-${v.h2h.games - v.h2h.wins}` : "";
      return `vs ${nameOf(v.teamId)} ${v.everyWeek.wins}-${v.everyWeek.losses}${v.everyWeek.ties > 0 ? `-${v.everyWeek.ties}` : ""} every week, ${v.pfGap >= 0 ? "ahead" : "behind"} by ${gap} pts${meet}`;
    }).join("; ");
    return ` If ${list(rivals, "and")} also finish on ${tie.wins} wins (${where}), ${nameOf(t.teamId)} has to ${need}: record if they all played each other every week first, then total points. So far: ${so}.`;
  };

  const takes = (t: TeamScenario): string => {
    if (t.status === "clinched") return "Clinched a spot.";
    if (t.status === "eliminated") return "Can't make it.";
    const wo = t.winOut;
    if (!wo) return `${fmtOdds(t.odds)} with the results picked.`;
    switch (t.status) {
      case "own": return t.openGames === 0 ? "In." : wo.min >= 0.9999 ? "Wins out and is in, whatever else happens." : `Wins out and is in (${fmtOdds(wo.min)} in the worst case, if every tiebreaker goes against them).${tieText(t)}`;
      case "own-tiebreak": return `Wins out and is in ${fmtOdds(wo.pct)} of the time; a tiebreaker decides the rest.${tieText(t)}`;
      case "help":
        if (t.help?.kind === "any") return `Wins out and needs ${t.help.teamIds.length === 1 ? `${nameOf(t.help.teamIds[0])} to lose` : `any one of ${list(t.help.teamIds, "or")} to lose`} (in their other games). Winning out is in ${fmtOdds(wo.pct)} overall.${tieText(t)}`;
        if (t.help?.kind === "both") return `Wins out and needs both ${list(t.help.teamIds, "and")} to lose. Winning out is in ${fmtOdds(wo.pct)} overall.${tieText(t)}`;
        return `Wins out and needs a particular mix of other results (${fmtOdds(wo.pct)} given the odds of each).${tieText(t)}`;
      default: return `Even winning out only gets in ${fmtOdds(wo.pct)} of the time; needs a lot of help.${tieText(t)}`;
    }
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
          Tiebreakers that depend on points not yet scored are estimated from the same projections as the odds.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="text-xs text-slate-500 text-left">
              <th className="py-2 pr-3 font-normal">Team</th>
              <th className="py-2 pr-3 font-normal">Status</th>
              <th className="py-2 pr-3 font-normal text-right">Odds</th>
              <th className="py-2 pr-3 font-normal">By the games they win</th>
              <th className="py-2 font-normal">What it takes</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => {
              const s = STATUS[t.status];
              return (
                <tr key={t.teamId} className="border-t border-white/5 align-top">
                  <td className="py-2 pr-3 whitespace-nowrap"><Link to={`/team/${t.teamId}`} className="text-primary hover:underline font-medium">{nameOf(t.teamId)}</Link></td>
                  <td className="py-2 pr-3 whitespace-nowrap"><span className={cn("text-[11px] px-2 py-0.5 rounded-full border", s.className)}>{s.label}</span></td>
                  <td className="py-2 pr-3 text-right font-mono">{fmtOdds(t.odds)}</td>
                  <td className="py-2 pr-3">
                    {t.openGames > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {[...t.byWins].reverse().map((b) => (
                          <span key={b.wins} className="font-mono text-[11px] px-1.5 py-0.5 rounded border border-white/10 text-slate-300" title={`Wins ${b.wins} of their ${t.openGames} open games`}>
                            {b.wins}-{t.openGames - b.wins}: <span className={b.pct >= 0.99 ? "text-emerald-300" : b.pct <= 0.01 ? "text-red-300" : "text-slate-200"}>{fmtOdds(b.pct)}</span>
                          </span>
                        ))}
                      </div>
                    ) : <span className="text-slate-600">—</span>}
                  </td>
                  <td className="py-2 text-slate-300">{takes(t)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
