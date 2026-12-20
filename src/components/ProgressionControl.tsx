import { Check, ChevronRight } from 'lucide-react';

export interface ProgressionStageOption<T extends string> {
  id: T;
  label: string;
}

interface ProgressionControlProps<T extends string> {
  /** True when the drill automatically advances through all stages in sequence. */
  isAuto: boolean;
  /** Which stage is currently active (live phase when Auto is on, or user-locked stage when manual). */
  activeStageId: T;
  /** Ordered sequence of stages in the progressive ramp. */
  stages: ReadonlyArray<ProgressionStageOption<T>>;
  /** Called when the user turns Auto progression back on. */
  onSelectAuto: () => void;
  /** Called when the user manually picks a single stage to lock onto. */
  onSelectStage: (stageId: T) => void;
  /** Optional standalone extra mode cleanly separated from the progressive ramp (e.g. Paint). */
  extraMode?: {
    id: string;
    label: string;
    active: boolean;
    onClick: () => void;
  };
}

/**
 * Clearly separates automatic step-by-step progression ("Auto") from manual
 * single-stage selection. In Auto mode, the stage pills act as a live progress
 * indicator showing which phase you are on; tapping any stage locks you to it.
 */
export function ProgressionControl<T extends string>({
  isAuto,
  activeStageId,
  stages,
  onSelectAuto,
  onSelectStage,
  extraMode,
}: ProgressionControlProps<T>) {
  const activeIdx = stages.findIndex((s) => s.id === activeStageId);
  const inExtra = Boolean(extraMode?.active);

  return (
    <div className="inline-flex items-center gap-1.5 shrink-0">
      {/* Explicit Auto-progression toggle pill */}
      <button
        type="button"
        onClick={onSelectAuto}
        aria-pressed={isAuto && !inExtra}
        title="Automatically advance through all stages in sequence"
        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          isAuto && !inExtra
            ? 'bg-[var(--accent-ring)] text-white border-[var(--accent-ring)] shadow-[0_1px_2px_rgba(20,28,22,0.12)]'
            : 'bg-[var(--surface-panel)] text-[var(--ink-secondary)] border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
        }`}
      >
        {isAuto && !inExtra && <Check className="w-3 h-3 stroke-[2.75]" />}
        <span>Auto</span>
      </button>

      {/* Live stage stepper (also clickable to lock a single manual level) */}
      <div
        role="group"
        aria-label="Practice stages (tap any stage to lock manually)"
        className="inline-flex items-center p-[2.5px] rounded-xl bg-[var(--surface-well)] border border-[var(--border-subtle)]/80 shrink-0"
      >
        {stages.map((stage, idx) => {
          const isCurrent = !inExtra && stage.id === activeStageId;
          const isCompletedInAuto = isAuto && !inExtra && activeIdx > idx;

          return (
            <div key={stage.id} className="inline-flex items-center">
              <button
                type="button"
                onClick={() => onSelectStage(stage.id)}
                aria-pressed={!isAuto && isCurrent}
                title={`Practice only ${stage.label}`}
                className={`px-2 sm:px-2.5 py-[3.5px] rounded-[9px] text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  isCurrent
                    ? isAuto
                      ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] ring-1 ring-[var(--accent-ring)]/35'
                      : 'bg-[var(--surface-panel)] text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(20,28,22,0.1)]'
                    : isCompletedInAuto
                      ? 'text-[var(--accent-ring)]/80 hover:text-[var(--ink-primary)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {stage.label}
              </button>
              {idx < stages.length - 1 && (
                <ChevronRight
                  className={`w-3 h-3 -mx-0.5 shrink-0 pointer-events-none ${
                    isAuto && !inExtra ? 'text-[var(--accent-ring)]/65' : 'text-[var(--ink-muted)]/55'
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Optional standalone practice drill cleanly separated from the progressive track */}
      {extraMode && (
        <button
          type="button"
          onClick={extraMode.onClick}
          aria-pressed={extraMode.active}
          className={`px-2.5 py-1 rounded-xl text-[11px] sm:text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            extraMode.active
              ? 'bg-[var(--ink-primary)] text-white border-[var(--ink-primary)]'
              : 'bg-[var(--surface-panel)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:text-[var(--ink-primary)]'
          }`}
        >
          {extraMode.label}
        </button>
      )}
    </div>
  );
}
