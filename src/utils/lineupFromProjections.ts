// A team's lineup chosen before the week (by projection), scored with what those players actually scored.

const ELIGIBLE: Record<string, string[]> = {
  QB: ['QB'], RB: ['RB'], WR: ['WR'], TE: ['TE'], DEF: ['DEF'], K: ['K'],
  WRRB_FLEX: ['RB', 'WR'], REC_FLEX: ['WR', 'TE'], FLEX: ['RB', 'WR', 'TE'], SUPER_FLEX: ['QB', 'RB', 'WR', 'TE'],
};

export interface LineupPlayer {
  id: string;
  pos: string;
  /** Pre-week projection; null (or 0) when he has no game / isn't expected to play. */
  proj: number | null;
  /** What he actually scored that week. */
  pts: number;
}

export function projectedLineupScore(
  players: LineupPlayer[],
  rosterPositions: string[],
): { score: number; chosen: LineupPlayer[] } {
  const slots = rosterPositions.map((slot, i) => ({ slot, i })).filter((s) => s.slot in ELIGIBLE);
  // Dedicated slots first, then wider flex slots, so a flex-eligible player isn't spent where a dedicated slot needs him.
  slots.sort((a, b) => ELIGIBLE[a.slot].length - ELIGIBLE[b.slot].length || a.i - b.i);
  const pool = players.filter((x) => x.proj != null && x.proj > 0).sort((a, b) => (b.proj ?? 0) - (a.proj ?? 0));
  const used = new Set<string>();
  const chosen: LineupPlayer[] = [];
  for (const { slot } of slots) {
    const pick = pool.find((x) => !used.has(x.id) && ELIGIBLE[slot].includes(x.pos));
    if (pick) { used.add(pick.id); chosen.push(pick); }
  }
  return { score: chosen.reduce((s, x) => s + x.pts, 0), chosen };
}
