import type { ReactNode } from 'react';

interface DrillStageProps {
  /** Compact fixed-height single-line strip above the stage. */
  topBar?: ReactNode;
  /** Optional floating overlay (e.g. game options drawer) that never shifts the board. */
  overlay?: ReactNode;
  /** The chessboard (or blind hidden-surface board) rendered in the fixed canonical slot. */
  board: ReactNode;
  /** Optional tiny status line directly below the board. */
  boardFooter?: ReactNode;
  /** Action dock: sits below the board on portrait screens, and in the right column on landscape/desktop. */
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
    <div className="drill-stage-shell relative flex-1 min-h-0 w-full flex flex-col items-center">
      {/* Constant-height top bar flush with the stage content width (overflow visible for mode menu) */}
      <div className="drill-stage-topbar relative z-20 shrink-0 flex items-center justify-between gap-2">
        {topBar}
      </div>

      {overlay}

      {/* Canonical stage: board keeps identical (left, top, width, height) across Steps 1–23 */}
      <div className="drill-stage-body flex-1 min-h-0">
        <div className="shrink-0 flex flex-col items-center">
          <div className="drill-stage-board-slot">{board}</div>
          {boardFooter && (
            <div className="drill-stage-board-footer mt-1">{boardFooter}</div>
          )}
        </div>

        <div className="drill-stage-panel">{panel}</div>
      </div>
    </div>
  );
}
