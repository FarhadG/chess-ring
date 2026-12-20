import type { ReactNode } from 'react';

/**
 * Single canonical board dimensions used across EVERY drill (Steps 1–23)
 * so the chessboard always sits at the exact same size and exact same screen position.
 */
export const FIXED_BOARD_CLASS =
  'w-[min(86vw,34dvh,320px)] lg:w-[min(48vw,calc(100dvh-132px),480px)]';

interface DrillStageProps {
  /** Compact fixed-height single-line strip above the stage (always 32px tall). */
  topBar?: ReactNode;
  /** Optional floating overlay (e.g. game options drawer) that never shifts the board. */
  overlay?: ReactNode;
  /** The chessboard (or blind hidden-surface board) rendered in the fixed canonical slot. */
  board: ReactNode;
  /** Optional tiny status line directly below the board (fixed height when present). */
  boardFooter?: ReactNode;
  /** Action dock: sits below the board on mobile, and fixed right column (360px) on desktop. */
  panel: ReactNode;
}

export function DrillStage({
  topBar,
  overlay,
  board,
  boardFooter,
  panel,
}: DrillStageProps) {
  return (
    <div className="relative flex-1 min-h-0 max-w-[888px] mx-auto w-full px-3 py-2 flex flex-col gap-2">
      {/* Always-constant 32px top strip so the board top Y never shifts across drills */}
      <div className="h-8 shrink-0 flex items-center justify-between gap-2 overflow-x-auto">
        {topBar}
      </div>

      {overlay}

      {/* Fixed-position stage: board stays anchored at identical (x, y) and identical px size */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row items-center lg:items-start justify-start lg:justify-center gap-2 lg:gap-6 lg:pt-1">
        <div className="shrink-0 flex flex-col items-center">
          <div className={FIXED_BOARD_CLASS}>{board}</div>
          {boardFooter && (
            <div className={`${FIXED_BOARD_CLASS} mt-1`}>{boardFooter}</div>
          )}
        </div>

        <div className="w-full max-w-[420px] lg:w-[360px] flex flex-col gap-2 shrink-0">
          {panel}
        </div>
      </div>
    </div>
  );
}
