import { ArrowRight, Award, CheckCircle2, Compass, RefreshCw, RotateCcw } from 'lucide-react';
import type { Color, DrillId, SessionRecord } from '../types/chess';
import {
  DRILL_ORDER,
  DRILLS,
  getNextStepId,
  sessionMeetsMastery,
  STAGES,
} from '../data/curriculum';
import { SidePip } from './SideSwitcher';

interface SessionSummaryProps {
  drillId: DrillId;
  record: SessionRecord;
  onRepeat: () => void;
  onDone: () => void;
  onNextStep?: (nextId: DrillId) => void;
  /** Optional CTA to immediately replay this step from the opposite chair (e.g. Black after White). */
  onPlayOppositeSide?: (side: Color) => void;
}

function buildDriftRecommendation(record: SessionRecord): string {
  const safeCode = DRILLS['safe-navigation'].stepCode;
  const sprintCode = DRILLS['opening-sprint'].stepCode;
  if ((record.illegalAttempts ?? 0) >= 3) {
    return `Multiple illegal attempts suggest rays or blocked paths drifted — revisit Step ${safeCode} (Safe Navigation) or Step ${sprintCode} (Opening Sprint).`;
  }
  if (record.firstPeekMove && record.firstPeekMove <= 8) {
    return `Mental board drifted early (Move ${record.firstPeekMove}) — run Step ${sprintCode} (Opening Sprint) to solidify moves 1–6.`;
  }
  if ((record.peeksUsed ?? 0) >= 2) {
    return 'Try using Verbal Anchor or Query Piece before spending a full peek to keep your mental picture intact.';
  }
  return 'Clean spatial tracking — ready for the next step or the opposite side.';
}

export function SessionSummary({
  drillId,
  record,
  onRepeat,
  onDone,
  onNextStep,
  onPlayOppositeSide,
}: SessionSummaryProps) {
  const def = DRILLS[drillId];
  const pct = Math.round(record.accuracy * 100);
  const avgSec = (record.avgResponseMs / 1000).toFixed(2);
  const passed = sessionMeetsMastery(drillId, record);

  const nextId = getNextStepId(drillId);
  const nextDrill = nextId ? DRILLS[nextId] : null;
  const stageDef = STAGES.find((s) => s.id === def.stage);
  const closesStage = stageDef?.capstoneId === drillId;
  const isGameRecord = record.botElo !== undefined;
  const oppositeSide: Color | null =
    record.perspective === 'w' ? 'b' : record.perspective === 'b' ? 'w' : null;

  // Non-blocking sight-speed signal for Stage 1 board drills (<1.2s = direct sight, >1.8s = likely calculating)
  const sightSignal =
    def.stage === 1 && !isGameRecord
      ? record.avgResponseMs <= 1200
        ? { label: 'Instant sight (<1.2s)', tone: 'ring' as const }
        : record.avgResponseMs <= 1800
          ? { label: 'Steady visual recall', tone: 'neutral' as const }
          : { label: 'Slow — check if calculating (>1.8s)', tone: 'amber' as const }
      : null;

  let headlineNote = `Goal to pass: ${def.mastery.description}.`;
  if (passed && !nextDrill) {
    headlineNote = `You completed Step ${DRILL_ORDER.length} — full blindfold milestone logged in your 90-Day Log.`;
  } else if (passed && closesStage && nextDrill) {
    headlineNote = `Stage ${def.stage} complete. Step ${nextDrill.stepCode} (${nextDrill.shortTitle}) is unlocked and scheduled for spaced review in 1 day.`;
  } else if (passed && nextDrill) {
    headlineNote = `Step ${def.stepCode} passed. Step ${nextDrill.stepCode} (${nextDrill.shortTitle}) is ready, and this step is scheduled for spaced review in 1 day.`;
  } else if (passed) {
    headlineNote = 'Passed — scheduled for spaced review (1d → 3d → 7d → 14d → 30d).';
  }

  return (
    <div className="max-w-lg mx-auto my-6 sm:my-8 px-4">
      <div className="surface-card rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="text-xs font-semibold text-[var(--ink-muted)]">
                Step {def.stepCode} of {DRILL_ORDER.length}
              </span>
              {record.perspective && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[var(--ink-secondary)]">
                  <SidePip side={record.perspective} size={8} />
                  {record.perspective === 'w'
                    ? 'White'
                    : record.perspective === 'b'
                      ? 'Black'
                      : 'White & Black'}
                </span>
              )}
              {sightSignal && (
                <span
                  className={`inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                    sightSignal.tone === 'ring'
                      ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                      : sightSignal.tone === 'amber'
                        ? 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                        : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {sightSignal.label}
                </span>
              )}
            </div>
            <h2 className="text-xl font-extrabold tracking-[-0.02em] text-[var(--ink-primary)] m-0">
              {def.title}
            </h2>
            <p className="text-sm text-[var(--ink-secondary)] mt-1.5 m-0 leading-relaxed">
              {headlineNote}
            </p>
          </div>
          {passed && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] shrink-0">
              {closesStage ? <Award className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              {closesStage ? `Stage ${def.stage} done` : 'Passed'}
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl bg-[var(--surface-subtle)] p-3">
            <div className="text-[11px] font-medium text-[var(--ink-muted)]">
              {isGameRecord ? 'Clean moves' : 'Accuracy'}
            </div>
            <div className="text-2xl font-extrabold tracking-tight text-[var(--ink-primary)] mt-0.5">
              {pct}%
            </div>
            <div className="text-[11px] text-[var(--ink-secondary)]">
              {record.correct} / {record.attempts}
            </div>
          </div>
          <div className="rounded-2xl bg-[var(--surface-subtle)] p-3">
            <div className="text-[11px] font-medium text-[var(--ink-muted)]">
              {isGameRecord ? 'Peeks used' : 'Avg pace'}
            </div>
            <div className="text-2xl font-extrabold tracking-tight text-[var(--ink-primary)] mt-0.5">
              {isGameRecord ? (record.peeksUsed ?? 0) : `${avgSec}s`}
            </div>
            <div className="text-[11px] text-[var(--ink-secondary)]">
              {isGameRecord ? `${record.illegalAttempts ?? 0} illegal` : 'per prompt'}
            </div>
          </div>
          <div className="rounded-2xl bg-[var(--surface-subtle)] p-3">
            <div className="text-[11px] font-medium text-[var(--ink-muted)]">
              {record.maxBlindPlies !== undefined ? 'Blind depth' : 'Time'}
            </div>
            <div className="text-2xl font-extrabold tracking-tight text-[var(--ink-primary)] mt-0.5">
              {record.maxBlindPlies !== undefined
                ? `${record.maxBlindPlies}p`
                : `${record.durationSec}s`}
            </div>
            <div className="text-[11px] text-[var(--ink-secondary)]">
              {record.botElo ? `${record.botElo} Elo` : `Stage ${def.stage}`}
            </div>
          </div>
        </div>

        {/* Post-Game Drift Report for Stockfish games */}
        {isGameRecord && (
          <div className="rounded-2xl bg-[var(--surface-subtle)] p-4 space-y-2 text-xs">
            <div className="font-bold text-[var(--ink-primary)] flex items-center gap-1.5">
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
            <p className="text-[var(--ink-secondary)] m-0 leading-relaxed pt-1.5 border-t border-[var(--border-subtle)]">
              {buildDriftRecommendation(record)}
            </p>
          </div>
        )}

        {record.mistakeNotes && record.mistakeNotes.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[var(--ink-secondary)]">
              Review notes
            </div>
            <ul className="m-0 pl-4 text-xs text-[var(--ink-secondary)] space-y-1">
              {record.mistakeNotes.slice(0, 4).map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          {passed && nextDrill && onNextStep ? (
            <button
              type="button"
              onClick={() => onNextStep(nextDrill.id)}
              className="w-full py-3.5 px-4 rounded-2xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-sm font-bold text-white shadow-[0_2px_0_rgba(0,0,0,0.18)] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>
                Next: Step {nextDrill.stepCode} — {nextDrill.shortTitle}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : null}

          {onPlayOppositeSide && oppositeSide && (
            <button
              type="button"
              onClick={() => onPlayOppositeSide(oppositeSide)}
              className="w-full py-3 px-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] text-sm font-semibold text-[var(--ink-primary)] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 text-[var(--accent-ring)]" />
              <SidePip side={oppositeSide} size={10} />
              <span>Balance side: play as {oppositeSide === 'b' ? 'Black' : 'White'}</span>
            </button>
          )}

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onRepeat}
              className={`flex-1 py-3 px-4 rounded-2xl text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer ${
                !passed
                  ? 'bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white shadow-[0_2px_0_rgba(0,0,0,0.18)]'
                  : 'border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] text-[var(--ink-primary)]'
              }`}
            >
              <RotateCcw className="w-4 h-4" />
              Run again
            </button>
            <button
              type="button"
              onClick={onDone}
              className="flex-1 py-3 px-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] text-sm font-semibold text-[var(--ink-primary)] cursor-pointer"
            >
              Back to path
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
