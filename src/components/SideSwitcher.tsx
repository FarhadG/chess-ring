import type { Color, PerspectiveMode } from '../types/chess';

interface SideSwitcherProps {
  value: PerspectiveMode;
  onChange: (next: PerspectiveMode) => void;
  /** Optional override label for the third option (e.g. "Auto" on Master Games vs "Mix" on drills). */
  randomLabel?: string;
  /** Optional subtle visual highlight on a side recommended next (e.g. Black after passing White). */
  recommendedSide?: Color | null;
}

export function SidePip({ side, size = 10 }: { side: Color | 'mixed'; size?: number }) {
  if (side === 'w') {
    return (
      <span
        aria-hidden="true"
        className="inline-block rounded-full border border-[#312E2B]/55 bg-[#FFFFFF] shadow-[inset_0_-1px_0_rgba(0,0,0,0.08)] shrink-0"
        style={{ width: size, height: size }}
      />
    );
  }
  if (side === 'b') {
    return (
      <span
        aria-hidden="true"
        className="inline-block rounded-full border border-[#141C18] bg-[#2D2B28] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] shrink-0"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="inline-block rounded-full border border-[#312E2B]/55 shrink-0 overflow-hidden"
      style={{
        width: size,
        height: size,
        background: 'linear-gradient(90deg, #FFFFFF 50%, #2D2B28 50%)',
      }}
    />
  );
}

/**
 * Unified iOS-style segmented control for switching board perspective (White / Black / Mix).
 */
export function SideSwitcher({
  value,
  onChange,
  randomLabel = 'Mix',
  recommendedSide = null,
}: SideSwitcherProps) {
  const options: Array<{ id: PerspectiveMode; label: string; pip: Color | 'mixed'; title: string }> = [
    { id: 'w', label: 'W', pip: 'w', title: 'White perspective (a1 bottom-left)' },
    { id: 'b', label: 'B', pip: 'b', title: 'Black perspective (h8 bottom-left)' },
    { id: 'random', label: randomLabel, pip: 'mixed', title: `${randomLabel} White and Black` },
  ];

  return (
    <div
      role="radiogroup"
      aria-label="Board side perspective"
      className="inline-flex items-center p-[2px] rounded-xl bg-[var(--surface-well)] shrink-0"
    >
      {options.map((opt) => {
        const active = value === opt.id;
        const isRecommended = !active && recommendedSide && opt.id === recommendedSide;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            title={opt.title}
            onClick={() => onChange(opt.id)}
            className={`relative inline-flex items-center gap-1 px-2 py-1 rounded-[9px] text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              active
                ? 'bg-[var(--surface-panel)] text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(20,28,22,0.12)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <SidePip side={opt.pip} size={9} />
            <span>{opt.label}</span>
            {isRecommended && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-[var(--accent-amber)] shrink-0"
                title={`Try ${opt.id === 'b' ? 'Black' : 'White'} next`}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Compact orientation indicator shown cleanly inside drill prompt headers whenever
 * perspective can flip between White (a1 bottom-left) and Black (h8 bottom-left).
 */
export function OrientationChip({
  orientation,
  compact = false,
}: {
  orientation: Color;
  compact?: boolean;
}) {
  const isBlack = orientation === 'b';
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 border ${
        isBlack
          ? 'bg-[#2B2926] text-[#F4F3EE] border-[#3E3B36]'
          : 'bg-[var(--surface-subtle)] text-[var(--ink-primary)] border-[var(--border-subtle)]'
      }`}
    >
      <SidePip side={orientation} size={8} />
      <span>
        {compact
          ? isBlack
            ? 'Black · h8'
            : 'White · a1'
          : isBlack
            ? 'Black’s view · h8 bottom-left'
            : 'White’s view · a1 bottom-left'}
      </span>
    </span>
  );
}
