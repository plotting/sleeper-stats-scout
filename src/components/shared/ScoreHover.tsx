import { useMemo, type ReactNode } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { canHover } from "@/lib/touch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAllTimeScorePool } from "@/hooks/useAllTimeScorePool";
import { computeWinPct } from "@/utils/scorePercentile";

interface ScoreHoverProps {
  /** The raw score value to look up against the all-time pool. */
  score: number;
  /** Pass true when `score` is itself a historical game already in the pool. */
  excludeSelf?: boolean;
  children: ReactNode;
}

/** Wraps a displayed score with a hover tooltip showing how it stacks up
 * against every regular-season score ever recorded in the league. */
export function ScoreHover({ score, excludeSelf, children }: ScoreHoverProps) {
  const { pool, isLoading } = useAllTimeScorePool();
  // Phones have no hover, so the same detail opens on tap there.
  const hoverable = useMemo(() => typeof window === "undefined" || canHover(window.matchMedia.bind(window)), []);

  if (isLoading || pool.length === 0 || Number.isNaN(score)) {
    return <>{children}</>;
  }

  const result = computeWinPct(score, pool, excludeSelf);

  const text = (
    <p className="text-xs max-w-[220px]">
      Beats <span className="font-semibold">{result.pct.toFixed(1)}%</span> of all regular-season scores
      ever ({result.wins}{result.ties > 0 ? ` +${result.ties} tied` : ""} of {result.total})
    </p>
  );

  if (!hoverable) {
    return (
      <Popover>
        <PopoverTrigger asChild>
          <button type="button" className="underline decoration-dotted decoration-slate-600 underline-offset-4 py-1 -my-1">
            {children}
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-3">{text}</PopoverContent>
      </Popover>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="cursor-help underline decoration-dotted decoration-slate-600 underline-offset-4">
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent>{text}</TooltipContent>
    </Tooltip>
  );
}
