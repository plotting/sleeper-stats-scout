import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { PointsAgainstRow } from "@/utils/pointsAgainst";

const rec = (r: PointsAgainstRow) => `${r.wins}-${r.losses}${r.ties > 0 ? `-${r.ties}` : ""}`;

function SeasonTable({ rows, yearMap, tone }: { rows: PointsAgainstRow[]; yearMap: Map<number, number>; tone: "most" | "fewest" }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-8">#</TableHead>
          <TableHead>Team</TableHead>
          <TableHead>Season</TableHead>
          <TableHead className="text-right">Points against</TableHead>
          <TableHead className="text-right">Per game</TableHead>
          <TableHead className="text-right">Record</TableHead>
          <TableHead className="text-right">Points for</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r, i) => (
          <TableRow key={`${r.season}-${r.teamId}`}>
            <TableCell className="text-slate-500">{i + 1}</TableCell>
            <TableCell className="font-medium">{r.team}</TableCell>
            <TableCell className="whitespace-nowrap">{`S${r.season}`}{r.season != null && yearMap.get(r.season) ? <span className="text-slate-500"> ({yearMap.get(r.season)})</span> : null}</TableCell>
            <TableCell className={cn("text-right font-mono font-semibold", tone === "most" ? "text-red-400" : "text-emerald-400")}>{r.pa.toFixed(1)}</TableCell>
            <TableCell className="text-right font-mono text-slate-400">{r.paPerGame.toFixed(1)}</TableCell>
            <TableCell className="text-right font-mono">{rec(r)}</TableCell>
            <TableCell className="text-right font-mono text-slate-400">{r.pf.toFixed(1)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** Points against: single seasons (most and fewest) and career totals. */
export function PointsAgainstSection({ most, fewest, career, yearMap }: { most: PointsAgainstRow[]; fewest: PointsAgainstRow[]; career: PointsAgainstRow[]; yearMap: Map<number, number> }) {
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
        <div>
          <h3 className="text-sm font-semibold text-red-300 mb-1">Most points against, one season</h3>
          <p className="text-xs text-slate-500 mb-3">Regular season only, finished seasons.</p>
          <SeasonTable rows={most} yearMap={yearMap} tone="most" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-emerald-300 mb-1">Fewest points against, one season</h3>
          <p className="text-xs text-slate-500 mb-3">Regular season only, finished seasons.</p>
          <SeasonTable rows={fewest} yearMap={yearMap} tone="fewest" />
        </div>
      </div>
      <div>
        <h3 className="text-sm font-semibold text-slate-200 mb-1">Career points against</h3>
        <p className="text-xs text-slate-500 mb-3">Every regular-season game to date, most first.</p>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8">#</TableHead>
              <TableHead>Team</TableHead>
              <TableHead className="text-right">Points against</TableHead>
              <TableHead className="text-right">Per game</TableHead>
              <TableHead className="text-right">Games</TableHead>
              <TableHead className="text-right">Seasons</TableHead>
              <TableHead className="text-right">Points for</TableHead>
              <TableHead className="text-right" title="Points for minus points against">Margin</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {career.map((r, i) => (
              <TableRow key={r.teamId}>
                <TableCell className="text-slate-500">{i + 1}</TableCell>
                <TableCell className="font-medium">{r.team}</TableCell>
                <TableCell className="text-right font-mono font-semibold">{r.pa.toFixed(1)}</TableCell>
                <TableCell className="text-right font-mono text-slate-400">{r.paPerGame.toFixed(1)}</TableCell>
                <TableCell className="text-right text-slate-400">{r.games}</TableCell>
                <TableCell className="text-right text-slate-400">{r.seasons}</TableCell>
                <TableCell className="text-right font-mono text-slate-400">{r.pf.toFixed(1)}</TableCell>
                <TableCell className={cn("text-right font-mono", r.pf - r.pa >= 0 ? "text-emerald-400" : "text-red-400")}>{r.pf - r.pa >= 0 ? "+" : ""}{(r.pf - r.pa).toFixed(1)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
