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
    <div className="w-full bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-xl p-2.5 select-none">
      {/* Draft display + quick match pills */}
      <div className="flex items-center gap-2 mb-2 min-h-[38px]">
        <div className="flex-1 flex items-center justify-between px-3 py-1.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-subtle)]">
          <span
            className={`font-notation text-base font-medium ${
              draft ? 'text-[var(--ink-primary)]' : 'text-[var(--ink-muted)]'
            }`}
          >
            {draft || placeholder || (mode === 'square' ? 'Tap file then rank' : 'Enter move (e.g. Nf3)')}
          </span>
          {draft && (
            <button
              type="button"
              onClick={() => setDraft((d) => d.slice(0, -1))}
              aria-label="Backspace"
              className="p-1 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              <Delete className="w-4 h-4" />
            </button>
          )}
        </div>

        {mode === 'san' && (
          <button
            type="button"
            disabled={!draft || disabled}
            onClick={handleSubmit}
            className="px-3.5 py-2 rounded-lg font-medium text-sm text-white bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
          >
            <CornerDownLeft className="w-4 h-4" />
            Play
          </button>
        )}
      </div>

      {/* Live legal SAN completions */}
      {matchingSans.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {matchingSans.map((san) => (
            <button
              key={san}
              type="button"
              disabled={disabled}
              onClick={() => {
                setDraft('');
                onSubmit(san);
              }}
              className="font-notation text-xs font-medium px-2.5 py-1 rounded-md bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] border border-[#B9DFC9] hover:bg-[#D1EADF] cursor-pointer"
            >
              {san}
            </button>
          ))}
        </div>
      )}

      {/* Piece & action row (SAN mode only) */}
      {mode === 'san' && (
        <div className="grid grid-cols-8 gap-1 mb-1.5">
          {PIECES.map((p) => (
            <button
              key={p}
              type="button"
              disabled={disabled}
              onClick={() => append(p)}
              className="font-notation h-10 rounded-lg font-semibold text-sm bg-[#EAF0EC] hover:bg-[#DCE6DF] text-[var(--ink-primary)] active:scale-95 cursor-pointer"
            >
              {p}
            </button>
          ))}
          <button
            type="button"
            disabled={disabled}
            onClick={() => append('x')}
            className="font-notation h-10 rounded-lg font-semibold text-sm bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] active:scale-95 cursor-pointer"
            title="Capture"
          >
            ×
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => append('O-O')}
            className="font-notation h-10 rounded-lg font-medium text-xs bg-[var(--surface-subtle)] hover:bg-[#DCE6DF] text-[var(--ink-primary)] active:scale-95 cursor-pointer"
            title="Castle kingside"
          >
            O-O
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => append('O-O-O')}
            className="font-notation h-10 rounded-lg font-medium text-[11px] bg-[var(--surface-subtle)] hover:bg-[#DCE6DF] text-[var(--ink-primary)] active:scale-95 cursor-pointer"
            title="Castle queenside"
          >
            O-O-O
          </button>
        </div>
      )}

      {/* Files a–h */}
      <div className="grid grid-cols-8 gap-1 mb-1.5">
        {FILES.map((f) => {
          const active = mode === 'square' && draft === f;
          return (
            <button
              key={f}
              type="button"
              disabled={disabled}
              onClick={() => append(f)}
              className={`font-notation h-10 rounded-lg font-semibold text-sm active:scale-95 cursor-pointer transition-colors ${
                active
                  ? 'bg-[var(--accent-ring)] text-white'
                  : 'bg-[var(--surface-subtle)] hover:bg-[#DCE6DF] text-[var(--ink-primary)]'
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
            className="font-notation h-10 rounded-lg font-semibold text-sm bg-[var(--surface-subtle)] hover:bg-[#DCE6DF] text-[var(--ink-primary)] active:scale-95 cursor-pointer"
          >
            {r}
          </button>
        ))}
      </div>
    </div>
  );
}
