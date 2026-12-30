// How close are games? Buckets every played game by winning margin, regular season vs playoff/consolation.

export const MARGIN_BUCKETS = [
  { label: 'Under 5', min: 0, max: 5 },
  { label: '5 to 10', min: 5, max: 10 },
  { label: '10 to 15', min: 10, max: 15 },
  { label: '15 to 25', min: 15, max: 25 },
  { label: '25+', min: 25, max: Infinity },
] as const;

export interface MarginBucketRow {
  label: string;
  regular: number;
  postseason: number;
  all: number;
  /** share of that column's total games, 0-100 */
  regularPct: number;
  postseasonPct: number;
  allPct: number;
}

export interface MarginBuckets {
  total: { regular: number; postseason: number; all: number };
  buckets: MarginBucketRow[];
}

type Game = { home_score: number | null; away_score: number | null; is_playoff?: boolean | null; is_consolation?: boolean | null };

export function marginBuckets(games: Game[]): MarginBuckets {
  const counts = MARGIN_BUCKETS.map(() => ({ regular: 0, postseason: 0 }));
  let regular = 0;
  let postseason = 0;
  for (const m of games) {
    if (m.home_score == null || m.away_score == null) continue;
    if (m.home_score === 0 && m.away_score === 0) continue; // not played yet
    const margin = Math.abs(m.home_score - m.away_score);
    const i = MARGIN_BUCKETS.findIndex((b) => margin >= b.min && margin < b.max);
    if (m.is_playoff || m.is_consolation) { postseason++; counts[i].postseason++; } else { regular++; counts[i].regular++; }
  }
  const all = regular + postseason;
  const pct = (n: number, d: number) => (d > 0 ? (n / d) * 100 : 0);
  return {
    total: { regular, postseason, all },
    buckets: MARGIN_BUCKETS.map((b, i) => ({
      label: b.label,
      regular: counts[i].regular,
      postseason: counts[i].postseason,
      all: counts[i].regular + counts[i].postseason,
      regularPct: pct(counts[i].regular, regular),
      postseasonPct: pct(counts[i].postseason, postseason),
      allPct: pct(counts[i].regular + counts[i].postseason, all),
    })),
  };
}
