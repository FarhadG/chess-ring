import { useMemo, useState } from 'react';
import { Delete, CornerDownLeft } from 'lucide-react';
import { FILES, RANKS } from '../engine/chessHelpers';

interface SanKeypadProps {
  /** Full SAN mode (for games/tactics) or Square-only mode (for coordinates, sister squares, collisions). */
  mode?: 'san' | 'square';
  /** Optional list of legal SANs to show quick one-tap disambiguation pills when typing. */
  legalSans?: string[];
  onSubmit: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
}

const PIECES = ['N', 'B', 'R', 'Q', 'K'] as const;

export function SanKeypad({
  mode = 'san',
  legalSans,
  onSubmit,
  disabled = false,
  placeholder,
}: SanKeypadProps) {
  const [draft, setDraft] = useState('');

  const matchingSans = useMemo(() => {
    if (mode !== 'san' || !legalSans || !draft) return [];
    const low = draft.toLowerCase();
    return legalSans
      .filter((s) => s.replace(/[+#]/g, '').toLowerCase().startsWith(low))
      .slice(0, 4);
  }, [draft, legalSans, mode]);

  const append = (tok: string) => {
    if (disabled) return;
    if (mode === 'square') {
      if (FILES.includes(tok as (typeof FILES)[number])) {
        setDraft(tok);
      } else if (RANKS.includes(tok as (typeof RANKS)[number])) {
        if (draft.length === 1 && /^[a-h]$/.test(draft)) {
          const sq = `${draft}${tok}`;
          setDraft('');
          onSubmit(sq);
        }
      }
      return;
    }

    if (tok === 'O-O' || tok === 'O-O-O') {
      setDraft('');
      onSubmit(tok);
      return;
    }

    setDraft((prev) => {
      const next = prev + tok;
      return next.length <= 7 ? next : prev;
    });
  };

  const handleSubmit = () => {
    const val = draft.trim();
    if (!val || disabled) return;
    onSubmit(val);
    setDraft('');
  };

  return (
    <div className="san-keypad surface-card w-full rounded-2xl select-none">
      {/* Draft display + integrated Play trigger */}
      <div className="san-keypad-draft flex items-center gap-1.5">
        <div className="flex-1 flex items-center justify-between px-3 py-1 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)]">
          <span
            className={`font-notation text-xs sm:text-sm font-semibold truncate ${
              draft ? 'text-[var(--ink-primary)]' : 'text-[var(--ink-muted)] font-normal'
            }`}
          >
            {draft || placeholder || (mode === 'square' ? 'Tap file then rank' : 'Enter move (e.g. Nf3)')}
          </span>
          {draft && (
            <button
              type="button"
              onClick={() => setDraft((d) => d.slice(0, -1))}
              aria-label="Backspace"
              className="p-0.5 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <Delete className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {mode === 'san' && (
          <button
            type="button"
            disabled={!draft || disabled}
            onClick={handleSubmit}
            className="px-3.5 py-1 rounded-xl font-semibold text-xs sm:text-sm text-white bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] disabled:opacity-40 flex items-center gap-1 shadow-[0_1px_0_rgba(0,0,0,0.2)] cursor-pointer"
          >
            <CornerDownLeft className="w-3.5 h-3.5" />
            Play
          </button>
        )}
      </div>

      {/* Live legal SAN completions */}
      {matchingSans.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-1">
          {matchingSans.map((san) => (
            <button
              key={san}
              type="button"
              disabled={disabled}
              onClick={() => {
                setDraft('');
                onSubmit(san);
              }}
              className="font-notation text-xs font-semibold px-2.5 py-0.5 rounded-lg bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] border border-[#B9DFC9] hover:bg-[#D1EADF] cursor-pointer"
            >
              {san}
            </button>
          ))}
        </div>
      )}

      {/* Piece & action row (SAN mode only) */}
      {mode === 'san' && (
        <div className="grid grid-cols-8 gap-1 mb-1">
          {PIECES.map((p) => (
            <button
              key={p}
              type="button"
              disabled={disabled}
              onClick={() => append(p)}
              className="san-keypad-key tactile-key font-notation rounded-lg font-bold !bg-[#EEF3EC] text-[var(--ink-primary)] cursor-pointer"
            >
              {p}
            </button>
          ))}
          <button
            type="button"
            disabled={disabled}
            onClick={() => append('x')}
            className="san-keypad-key font-notation rounded-lg font-bold bg-[var(--accent-amber-soft)] border border-[#E7CFA6] text-[var(--accent-amber)] shadow-[0_1px_0_rgba(184,115,20,0.18)] cursor-pointer"
            title="Capture"
          >
            ×
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => append('O-O')}
            className="san-keypad-key tactile-key font-notation rounded-lg font-semibold !text-[10.5px] !bg-[#EEF3EC] text-[var(--ink-primary)] cursor-pointer"
            title="Castle kingside"
          >
            O-O
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => append('O-O-O')}
            className="san-keypad-key tactile-key font-notation rounded-lg font-semibold !text-[9.5px] !bg-[#EEF3EC] text-[var(--ink-primary)] cursor-pointer"
            title="Castle queenside"
          >
            O-O-O
          </button>
        </div>
      )}

      {/* Files a–h */}
      <div className="grid grid-cols-8 gap-1 mb-1">
        {FILES.map((f) => {
          const active = mode === 'square' && draft === f;
          return (
            <button
              key={f}
              type="button"
              disabled={disabled}
              onClick={() => append(f)}
              className={`san-keypad-key font-notation rounded-lg font-semibold cursor-pointer ${
                active
                  ? 'bg-[var(--accent-ring)] text-white border border-[var(--accent-ring)] shadow-[0_1px_0_rgba(0,0,0,0.18)]'
                  : 'tactile-key text-[var(--ink-primary)]'
              }`}
            >
              {f}
            </button>
          );
        })}
      </div>

      {/* Ranks 1–8 */}
      <div className="grid grid-cols-8 gap-1">
        {RANKS.map((r) => (
          <button
            key={r}
            type="button"
            disabled={disabled}
            onClick={() => append(r)}
            className="san-keypad-key tactile-key font-notation rounded-lg font-semibold text-[var(--ink-primary)] cursor-pointer"
          >
            {r}
          </button>
        ))}
      </div>
    </div>
  );
}
