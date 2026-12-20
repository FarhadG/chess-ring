export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
}

interface SegmentedTabsProps<T extends string> {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
}

/**
 * Tactile pill-track segmented control shared across all drill top bars.
 */
export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel = 'Drill mode',
}: SegmentedTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex items-center p-[2px] rounded-xl bg-[var(--surface-well)] shrink-0"
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={`px-2.5 py-1 rounded-[9px] text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              active
                ? 'bg-[var(--surface-panel)] text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(20,28,22,0.12)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
