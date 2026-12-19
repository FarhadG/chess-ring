import type { StageId } from '../types/chess';

interface RingVisualProps {
  /** Array of 6 progress ratios (0..1) for Stages 1–6. */
  stageProgress: number[];
  activeStage: StageId;
  dayNumber: number;
  size?: number;
  completedSteps?: number;
  totalSteps?: number;
}

/**
 * Signature 6-segment ChessRing radial progress indicator.
 * Each arc maps cleanly to one stage of the 90-day blindfold curriculum.
 */
export function RingVisual({
  stageProgress,
  activeStage,
  dayNumber,
  size = 188,
  completedSteps,
  totalSteps,
}: RingVisualProps) {
  const compact = size < 120;
  const cx = 100;
  const cy = 100;
  const r = 78;
  const strokeWidth = compact ? 16 : 13;
  const circumference = 2 * Math.PI * r;
  const segments = 6;
  const gapPx = compact ? 14 : 10;
  const segLen = circumference / segments - gapPx;

  const overallPct = Math.round(
    (stageProgress.reduce((a, b) => a + b, 0) / segments) * 100,
  );

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-label={`Blindfold Track progress ${overallPct} percent, Day ${dayNumber} of 90`}
    >
      <svg viewBox="0 0 200 200" className="w-full h-full">
        {Array.from({ length: segments }).map((_, idx) => {
          const pct = Math.max(0, Math.min(1, stageProgress[idx] ?? 0));
          const rotation = -90 + idx * (360 / segments) + 3;
          const fillLen = segLen * pct;
          const isCurrent = idx + 1 === activeStage;

          return (
            <g key={idx} transform={`rotate(${rotation} ${cx} ${cy})`}>
              {/* Background track arc */}
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke={isCurrent ? '#C9DCD1' : '#DCE4DF'}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={`${segLen} ${circumference}`}
              />
              {/* Filled mastery arc */}
              {pct > 0.01 && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke={pct >= 0.99 ? '#1F6F50' : '#2C8C66'}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={`${fillLen} ${circumference}`}
                />
              )}
            </g>
          );
        })}
      </svg>

      {/* Center readout */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
        {compact ? (
          <>
            <span className="text-base font-bold tracking-tight text-[var(--ink-primary)] leading-none">
              {completedSteps !== undefined && totalSteps !== undefined
                ? `${completedSteps}/${totalSteps}`
                : `${overallPct}%`}
            </span>
            <span className="text-[10px] font-medium text-[var(--ink-muted)] mt-0.5">
              steps
            </span>
          </>
        ) : (
          <>
            <span className="text-xs font-medium text-[var(--ink-secondary)]">
              Day {dayNumber} of 90
            </span>
            <span className="text-3xl font-bold tracking-tight text-[var(--ink-primary)] leading-tight">
              {overallPct}%
            </span>
            <span className="text-xs text-[var(--ink-muted)] mt-0.5">
              Stage {activeStage} active
            </span>
          </>
        )}
      </div>
    </div>
  );
}
