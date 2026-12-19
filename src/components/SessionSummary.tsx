import { CheckCircle2, RotateCcw } from 'lucide-react';
import type { DrillId, SessionRecord } from '../types/chess';
import { DRILLS } from '../data/curriculum';

interface SessionSummaryProps {
  drillId: DrillId;
  record: SessionRecord;
  onRepeat: () => void;
  onDone: () => void;
}

export function SessionSummary({
  drillId,
  record,
  onRepeat,
  onDone,
}: SessionSummaryProps) {
  const def = DRILLS[drillId];
  const pct = Math.round(record.accuracy * 100);
  const avgSec = (record.avgResponseMs / 1000).toFixed(2);
  const passedAccuracy = record.accuracy >= def.mastery.minAccuracy;
  const passedSpeed = !def.mastery.maxAvgMs || record.avgResponseMs <= def.mastery.maxAvgMs;
  const passedDepth =
    !def.mastery.minStreakOrDepth ||
    (record.maxBlindPlies ?? 0) >= def.mastery.minStreakOrDepth;
  const passedGate = passedAccuracy && passedSpeed && passedDepth;

  return (
    <div className="max-w-lg mx-auto my-8 px-4">
      <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[var(--ink-primary)] m-0">
              {def.title} complete
            </h2>
            <p className="text-sm text-[var(--ink-secondary)] mt-1 m-0">
              {passedGate
                ? 'Mastery benchmark reached for this drill.'
                : `Goal: ${def.mastery.description}`}
            </p>
          </div>
          {passedGate && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Mastered
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3 border-y border-[var(--border-subtle)] py-4">
          <div>
            <div className="text-xs text-[var(--ink-muted)]">Accuracy</div>
            <div className="text-2xl font-bold text-[var(--ink-primary)] mt-0.5">
              {pct}%
            </div>
            <div className="text-xs text-[var(--ink-secondary)]">
              {record.correct} / {record.attempts}
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--ink-muted)]">Avg speed</div>
            <div className="text-2xl font-bold text-[var(--ink-primary)] mt-0.5">
              {avgSec}s
            </div>
            <div className="text-xs text-[var(--ink-secondary)]">per prompt</div>
          </div>
          <div>
            <div className="text-xs text-[var(--ink-muted)]">
              {record.maxBlindPlies !== undefined ? 'Max blind depth' : 'Time'}
            </div>
            <div className="text-2xl font-bold text-[var(--ink-primary)] mt-0.5">
              {record.maxBlindPlies !== undefined
                ? `${record.maxBlindPlies}p`
                : `${record.durationSec}s`}
            </div>
            <div className="text-xs text-[var(--ink-secondary)]">
              {record.peeksUsed !== undefined
                ? `${record.peeksUsed} peeks`
                : 'session'}
            </div>
          </div>
        </div>

        {record.mistakeNotes && record.mistakeNotes.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-[var(--ink-secondary)]">
              Review notes
            </div>
            <ul className="m-0 pl-4 text-xs text-[var(--ink-secondary)] space-y-1">
              {record.mistakeNotes.slice(0, 4).map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onRepeat}
            className="flex-1 py-2.5 px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] text-sm font-semibold text-[var(--ink-primary)] flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Run again
          </button>
          <button
            type="button"
            onClick={onDone}
            className="flex-1 py-2.5 px-4 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-sm font-semibold text-white cursor-pointer"
          >
            Finish session
          </button>
        </div>
      </div>
    </div>
  );
}
