import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface ProgressionStageOption<T extends string> {
  id: T;
  label: string;
  description?: string;
}

interface ProgressionControlProps<T extends string> {
  /** True when the drill automatically advances through all stages in sequence. */
  isAuto: boolean;
  /** Which stage is currently active (live phase when Auto is on, or user-locked stage when manual). */
  activeStageId: T;
  /** Ordered sequence of stages in the progressive ramp. */
  stages: ReadonlyArray<ProgressionStageOption<T>>;
  /** Called when the user selects automatic progression. */
  onSelectAuto: () => void;
  /** Called when the user manually picks a single stage to practice. */
  onSelectStage: (stageId: T) => void;
  /** Optional standalone extra mode listed under Manual practice (e.g. Paint dark squares). */
  extraMode?: {
    id: string;
    label: string;
    description?: string;
    active: boolean;
    onClick: () => void;
  };
}

/**
 * Cleanly separates live automatic progression (left 3-segment progress bar)
 * from manual mode selection (right dropdown menu), avoiding cramped inline
 * arrows or mixed stepper/tab metaphors.
 */
export function ProgressionControl<T extends string>({
  isAuto,
  activeStageId,
  stages,
  onSelectAuto,
  onSelectStage,
  extraMode,
}: ProgressionControlProps<T>) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const inExtra = Boolean(extraMode?.active);
  const activeIdx = Math.max(
    0,
    stages.findIndex((s) => s.id === activeStageId),
  );
  const currentStage = stages[activeIdx] ?? stages[0];
  const autoSequenceLabel = stages.map((s) => s.label).join(' → ');

  const triggerLabel = inExtra
    ? extraMode!.label
    : isAuto
      ? 'Auto'
      : currentStage.label;

  return (
    <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
      {/* Left: Clean non-interactive phase indicator */}
      {isAuto && !inExtra ? (
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="flex items-center gap-1 shrink-0"
            aria-label={`Stage ${activeIdx + 1} of ${stages.length}`}
          >
            {stages.map((st, idx) => {
              const filled = idx <= activeIdx;
              const isCurrent = idx === activeIdx;
              return (
                <span
                  key={st.id}
                  className={`h-1.5 rounded-full transition-all duration-200 ${
                    isCurrent
                      ? 'w-6 bg-[var(--accent-ring)]'
                      : filled
                        ? 'w-4 bg-[var(--accent-ring)]/55'
                        : 'w-4 bg-[var(--border-strong)]/65'
                  }`}
                />
              );
            })}
          </div>
          <span className="text-xs font-semibold text-[var(--ink-primary)] truncate">
            <span className="font-notation text-[var(--accent-ring)]">
              {activeIdx + 1}/{stages.length}
            </span>{' '}
            {currentStage.label}
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[10.5px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-md bg-[var(--surface-well)] text-[var(--ink-secondary)] shrink-0">
            Manual
          </span>
          <span className="text-xs font-semibold text-[var(--ink-primary)] truncate">
            {inExtra ? extraMode!.label : currentStage.label}
          </span>
        </div>
      )}

      {/* Right: Single clean Mode dropdown button */}
      <div className="relative shrink-0" ref={menuRef}>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={open}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
            isAuto && !inExtra
              ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] border-[#B9DFC9] hover:bg-[#D5ECDF]'
              : 'bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]'
          }`}
        >
          <span>{triggerLabel}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          />
        </button>

        {open && (
          <div
            role="menu"
            className="absolute right-0 top-9 w-60 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-panel)] shadow-lg p-1.5 z-50 space-y-1"
          >
            {/* Automatic progression option */}
            <button
              type="button"
              role="menuitemradio"
              aria-checked={isAuto && !inExtra}
              onClick={() => {
                setOpen(false);
                onSelectAuto();
              }}
              className={`w-full text-left px-2.5 py-2 rounded-xl flex items-start justify-between gap-2 transition-colors cursor-pointer ${
                isAuto && !inExtra
                  ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                  : 'hover:bg-[var(--surface-subtle)] text-[var(--ink-primary)]'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-bold leading-tight">Auto (all {stages.length} stages)</div>
                <div
                  className={`text-[10.5px] leading-snug mt-0.5 ${
                    isAuto && !inExtra ? 'text-[var(--accent-ring)]/85' : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {autoSequenceLabel}
                </div>
              </div>
              {isAuto && !inExtra && <Check className="w-3.5 h-3.5 shrink-0 mt-0.5 stroke-[2.75]" />}
            </button>

            <div className="border-t border-[var(--border-subtle)] my-1" />

            <div className="px-2.5 pt-0.5 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              Manual practice
            </div>

            {stages.map((st) => {
              const selected = !isAuto && !inExtra && st.id === activeStageId;
              return (
                <button
                  key={st.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => {
                    setOpen(false);
                    onSelectStage(st.id);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[var(--surface-well)] text-[var(--ink-primary)] font-bold'
                      : 'hover:bg-[var(--surface-subtle)] text-[var(--ink-primary)]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold leading-tight">{st.label}</div>
                    {st.description && (
                      <div className="text-[10.5px] text-[var(--ink-muted)] leading-snug">
                        {st.description}
                      </div>
                    )}
                  </div>
                  {selected && <Check className="w-3.5 h-3.5 text-[var(--accent-ring)] shrink-0 stroke-[2.75]" />}
                </button>
              );
            })}

            {extraMode && (
              <button
                type="button"
                role="menuitemradio"
                aria-checked={inExtra}
                onClick={() => {
                  setOpen(false);
                  extraMode.onClick();
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  inExtra
                    ? 'bg-[var(--surface-well)] text-[var(--ink-primary)] font-bold'
                    : 'hover:bg-[var(--surface-subtle)] text-[var(--ink-primary)]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold leading-tight">{extraMode.label}</div>
                  {extraMode.description && (
                    <div className="text-[10.5px] text-[var(--ink-muted)] leading-snug">
                      {extraMode.description}
                    </div>
                  )}
                </div>
                {inExtra && <Check className="w-3.5 h-3.5 text-[var(--accent-ring)] shrink-0 stroke-[2.75]" />}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
