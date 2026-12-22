import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { SeasonTeamPoints } from "@/utils/playoffPoints";

const ord = (n: number) => (n % 100 >= 11 && n % 100 <= 13 ? `${n}th` : `${n}${["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10]}`);

function PointsTable({ rows, yearMap, tone }: { rows: SeasonTeamPoints[]; yearMap: Map<number, number>; tone: "high" | "low" }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-8">#</TableHead>
          <TableHead>Team</TableHead>
          <TableHead>Season</TableHead>
          <TableHead className="text-right">Points</TableHead>
          <TableHead className="text-right">PPG</TableHead>
          <TableHead className="text-right">Record</TableHead>
          <TableHead className="text-right" title="Where the season's points rank in the league">Points rank</TableHead>
          <TableHead className="text-right" title="Where the record ranks in the league (wins, then points)">Standing</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r, i) => (
          <TableRow key={`${r.season}-${r.teamId}`}>
            <TableCell className="text-slate-500">{i + 1}</TableCell>
            <TableCell className="font-medium">{r.team}</TableCell>
            <TableCell className="whitespace-nowrap">{`S${r.season}`}{yearMap.get(r.season) ? <span className="text-slate-500"> ({yearMap.get(r.season)})</span> : null}</TableCell>
            <TableCell className={cn("text-right font-mono font-semibold", tone === "high" ? "text-emerald-400" : "text-red-400")}>{r.points.toFixed(1)}</TableCell>
            <TableCell className="text-right font-mono text-slate-400">{r.ppg.toFixed(1)}</TableCell>
            <TableCell className="text-right font-mono">{r.wins}-{r.losses}{r.ties > 0 ? `-${r.ties}` : ""}</TableCell>
            <TableCell className="text-right text-slate-300">{ord(r.pointsRank)} of {r.teams}</TableCell>
            <TableCell className="text-right text-slate-300">{ord(r.standingRank)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** Regular-season points vs the playoffs: the most points that still missed, the fewest that still got in. */
export function PlayoffPointsSection({ missedMost, madeLeast, yearMap }: { missedMost: SeasonTeamPoints[]; madeLeast: SeasonTeamPoints[]; yearMap: Map<number, number> }) {
  return (
    <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
      <div>
        <h3 className="text-sm font-semibold text-red-300 mb-1">Most points to miss the playoffs</h3>
        <p className="text-xs text-slate-500 mb-3">Highest-scoring regular seasons by a team that wasn't in the playoff bracket.</p>
        {missedMost.length === 0 ? <p className="text-sm text-slate-500">Not enough completed seasons.</p> : <PointsTable rows={missedMost} yearMap={yearMap} tone="high" />}
      </div>
      <div>
        <h3 className="text-sm font-semibold text-emerald-300 mb-1">Fewest points to make the playoffs</h3>
        <p className="text-xs text-slate-500 mb-3">Lowest-scoring regular seasons by a team that was in the playoff bracket.</p>
        {madeLeast.length === 0 ? <p className="text-sm text-slate-500">Not enough completed seasons.</p> : <PointsTable rows={madeLeast} yearMap={yearMap} tone="low" />}
      </div>
    </div>
  );
}
