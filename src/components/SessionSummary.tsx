import { Award, CheckCircle2, Compass, RotateCcw } from 'lucide-react';
import type { DrillId, SessionRecord } from '../types/chess';
import {
  DRILL_ORDER,
  DRILLS,
  sessionMeetsMastery,
  sessionMeetsTierPass,
} from '../data/curriculum';

interface SessionSummaryProps {
  drillId: DrillId;
  record: SessionRecord;
  onRepeat: () => void;
  onDone: () => void;
}

function buildDriftRecommendation(record: SessionRecord): string {
  if ((record.illegalAttempts ?? 0) >= 3) {
    return 'Multiple illegal attempts suggest rays or blocked paths drifted — reinforce Ring 2 (Safe Rays) or Ring 3 (Opening Sprints).';
  }
  if (record.firstPeekMove && record.firstPeekMove <= 8) {
    return `Mental board drifted early (Move ${record.firstPeekMove}) — run Ring 3 Step 3.3 (Opening Sprints) to solidify moves 1–10.`;
  }
  if ((record.peeksUsed ?? 0) >= 2) {
    return 'Try using Verbal Anchor or Query Piece before spending a full peek to keep your mental picture intact.';
  }
  return 'Clean spatial tracking — ready to tighten peek budget or raise bot Elo on your next run.';
}

export function SessionSummary({
  drillId,
  record,
  onRepeat,
  onDone,
}: SessionSummaryProps) {
  const def = DRILLS[drillId];
  const tier = record.tier ?? (def.singleRung ? 3 : 2);
  const pct = Math.round(record.accuracy * 100);
  const avgSec = (record.avgResponseMs / 1000).toFixed(2);
  const passedTier = sessionMeetsTierPass(drillId, record, tier);
  const passedMastery = sessionMeetsMastery(drillId, record);

  const nextIdx = DRILL_ORDER.indexOf(drillId) + 1;
  const nextDrill = nextIdx > 0 && nextIdx < DRILL_ORDER.length ? DRILLS[DRILL_ORDER[nextIdx]] : null;
  const isGameRecord = record.botElo !== undefined;

  let headlineNote = `Goal: ${def.mastery.description}`;
  if (def.isCapstone && passedMastery) {
    headlineNote = `Ring ${def.stage} closed! Your milestone is logged in the 90-Day Log.`;
  } else if (passedMastery) {
    headlineNote = 'Tier 3 mastery reached — graduated into Spaced Repetition (1d → 3d → 7d → 14d → 30d).';
  } else if (passedTier && tier === 2 && nextDrill) {
    headlineNote = `Tier 2 passed — unlocked ${nextDrill.stepCode} ${nextDrill.shortTitle}!`;
  } else if (passedTier && tier === 1) {
    headlineNote = `Tier 1 complete — ready for Tier 2 (${def.tierLabels[1].replace(/^T\d:\s*/, '')}).`;
  }

  return (
    <div className="max-w-lg mx-auto my-8 px-4">
      <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[var(--ink-primary)] m-0">
              {def.title} complete
            </h2>
            <p className="text-sm text-[var(--ink-secondary)] mt-1 m-0 leading-relaxed">
              {headlineNote}
            </p>
          </div>
          {passedMastery ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] shrink-0">
              {def.isCapstone ? <Award className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              {def.isCapstone ? `Ring ${def.stage} Closed` : 'SRS Mastered'}
            </span>
          ) : passedTier ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Tier {tier} Passed
            </span>
          ) : null}
        </div>

        <div className="grid grid-cols-3 gap-3 border-y border-[var(--border-subtle)] py-4">
          <div>
            <div className="text-xs text-[var(--ink-muted)]">
              {isGameRecord ? 'Clean moves' : 'Accuracy'}
            </div>
            <div className="text-2xl font-bold text-[var(--ink-primary)] mt-0.5">{pct}%</div>
            <div className="text-xs text-[var(--ink-secondary)]">
              {record.correct} / {record.attempts}
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--ink-muted)]">
              {isGameRecord ? 'Peeks used' : 'Avg speed'}
            </div>
            <div className="text-2xl font-bold text-[var(--ink-primary)] mt-0.5">
              {isGameRecord ? (record.peeksUsed ?? 0) : `${avgSec}s`}
            </div>
            <div className="text-xs text-[var(--ink-secondary)]">
              {isGameRecord ? `${record.illegalAttempts ?? 0} illegal` : 'per prompt'}
            </div>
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
              {record.botElo ? `${record.botElo} Elo` : `Tier ${tier}`}
            </div>
          </div>
        </div>

        {/* Post-Game Drift Report for Ring 3 & Ring 6 games */}
        {isGameRecord && (
          <div className="rounded-xl bg-[var(--surface-subtle)] p-4 space-y-2 text-xs">
            <div className="font-semibold text-[var(--ink-primary)] flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-[var(--accent-ring)]" />
              Post-game drift report
            </div>
            <div className="grid grid-cols-2 gap-2 text-[var(--ink-secondary)]">
              <div>
                First peek:{' '}
                <strong className="text-[var(--ink-primary)]">
                  {record.firstPeekMove ? `Move ${record.firstPeekMove}` : 'None'}
                </strong>
              </div>
              <div>
                First illegal:{' '}
                <strong className="text-[var(--ink-primary)]">
                  {record.firstIllegalMove ? `Move ${record.firstIllegalMove}` : 'None'}
                </strong>
              </div>
            </div>
            <p className="text-[var(--ink-secondary)] m-0 leading-relaxed pt-1 border-t border-[var(--border-subtle)]">
              {buildDriftRecommendation(record)}
            </p>
          </div>
        )}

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
            Continue track
          </button>
        </div>
      </div>
    </div>
  );
}
