import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { MarginBuckets } from "@/utils/marginBuckets";

const pct = (n: number) => `${n.toFixed(1)}%`;

/** How many games finish within 5, 10, 15, 25 points, regular season vs playoffs/consolation. */
export function MarginBucketsSection({ data }: { data: MarginBuckets }) {
  const { total, buckets } = data;
  return (
    <div>
      <p className="text-xs text-slate-500 mb-3">Winning margin of every played game. Percentages are each column's share of its own total.</p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Margin</TableHead>
            <TableHead className="text-right">Regular</TableHead>
            <TableHead className="text-right">%</TableHead>
            <TableHead className="text-right">Playoff / consolation</TableHead>
            <TableHead className="text-right">%</TableHead>
            <TableHead className="text-right">All games</TableHead>
            <TableHead className="text-right">%</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow className="font-semibold bg-white/5">
            <TableCell>Total games</TableCell>
            <TableCell className="text-right font-mono">{total.regular}</TableCell>
            <TableCell className="text-right font-mono text-slate-400">100%</TableCell>
            <TableCell className="text-right font-mono">{total.postseason}</TableCell>
            <TableCell className="text-right font-mono text-slate-400">100%</TableCell>
            <TableCell className="text-right font-mono">{total.all}</TableCell>
            <TableCell className="text-right font-mono text-slate-400">100%</TableCell>
          </TableRow>
          {buckets.map((b) => (
            <TableRow key={b.label}>
              <TableCell className="font-medium whitespace-nowrap">{b.label}</TableCell>
              <TableCell className="text-right font-mono">{b.regular}</TableCell>
              <TableCell className="text-right font-mono text-slate-400">{pct(b.regularPct)}</TableCell>
              <TableCell className="text-right font-mono">{b.postseason}</TableCell>
              <TableCell className="text-right font-mono text-slate-400">{pct(b.postseasonPct)}</TableCell>
              <TableCell className="text-right font-mono">{b.all}</TableCell>
              <TableCell className="text-right font-mono text-slate-400">{pct(b.allPct)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
