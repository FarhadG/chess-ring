import { Check, Clock, Play, RotateCcw } from 'lucide-react';
import type {
  ActiveGameSnapshot,
  DrillId,
  SessionRecord,
  UserSettings,
} from '../types/chess';
import {
  computeAllDrillSrs,
  computeStreakDays,
  DRILL_ORDER,
  DRILLS,
  getActiveStage,
  getCurrentStepId,
  getDayNumber,
  getDueReviews,
  getStageProgress,
  SRS_BOX_LABELS,
  STAGES,
} from '../data/curriculum';
import { RingVisual } from '../components/RingVisual';

interface PathPageProps {
  sessions: SessionRecord[];
  settings: UserSettings;
  activeGame: ActiveGameSnapshot | null;
  onResumeGame: () => void;
  onDiscardGame: () => void;
  onStartDrill: (drillId: DrillId) => void;
}

export function PathPage({
  sessions,
  settings,
  activeGame,
  onResumeGame,
  onDiscardGame,
  onStartDrill,
}: PathPageProps) {
  const srsMap = computeAllDrillSrs(sessions);
  const stageProgress = STAGES.map((s) => getStageProgress(s.id, sessions));
  const activeStage = getActiveStage(sessions);
  const currentStepId = getCurrentStepId(sessions);
  const currentStep = DRILLS[currentStepId];
  const dayNumber = getDayNumber(settings.startDateIso);
  const streak = computeStreakDays(sessions);
  const dueReviews = getDueReviews(sessions);
  const completedCount = DRILL_ORDER.filter((id) => srsMap[id]?.mastered).length;
  const allComplete = completedCount === DRILL_ORDER.length;

  return (
    <div className="space-y-6">
      {/* Compact Top Progress Strip */}
      <section className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <RingVisual
            stageProgress={stageProgress}
            activeStage={activeStage}
            dayNumber={dayNumber}
            completedSteps={completedCount}
            totalSteps={DRILL_ORDER.length}
            size={78}
          />
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink-primary)] m-0">
              Blindfold Chess Path
            </h1>
            <p className="text-xs sm:text-sm text-[var(--ink-secondary)] mt-1 m-0">
              Day {dayNumber} of 90 · {completedCount} of {DRILL_ORDER.length} steps complete
              {streak > 0 ? ` · ${streak}d streak` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onStartDrill(currentStepId)}
          className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current shrink-0" />
          <span>
            {allComplete
              ? `Play Step ${DRILL_ORDER.length}: Pure Blindfold`
              : completedCount === 0
                ? `Start Step 1: ${currentStep.shortTitle}`
                : `Continue Step ${currentStep.stepCode}: ${currentStep.shortTitle}`}
          </span>
        </button>
      </section>

      {/* Active Unfinished Game Banner */}
      {activeGame && (
        <section className="bg-[var(--accent-amber-soft)] border border-[#E5CFA6] rounded-2xl px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-[var(--ink-primary)]">
              Game in progress: {DRILLS[activeGame.mode]?.shortTitle ?? activeGame.mode}
            </div>
            <div className="text-xs text-[var(--ink-secondary)] mt-0.5">
              {activeGame.history.length} plies played · {activeGame.visibility} · {activeGame.botElo} Elo
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDiscardGame}
              className="px-3 py-1.5 rounded-lg border border-[#D4BC91] text-xs font-medium text-[var(--ink-secondary)] cursor-pointer bg-transparent"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={onResumeGame}
              className="px-3.5 py-1.5 rounded-lg bg-[var(--accent-amber)] text-white text-xs font-semibold cursor-pointer"
            >
              Resume game
            </button>
          </div>
        </section>
      )}

      {/* Due Spaced Repetition Reviews (only shown when something is due) */}
      {dueReviews.length > 0 && (
        <section className="bg-[var(--accent-amber-soft)] border border-[#E5CFA6] rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]">
              <RotateCcw className="w-4 h-4 text-[var(--accent-amber)]" />
              <span>Due for spaced review ({dueReviews.length})</span>
            </div>
            <span className="text-xs text-[var(--ink-secondary)]">
              1d → 3d → 7d → 14d → 30d
            </span>
          </div>

          <div className="space-y-2">
            {dueReviews.slice(0, 3).map((st) => {
              const def = DRILLS[st.drillId];
              return (
                <div
                  key={st.drillId}
                  className="bg-[var(--surface-panel)] border border-[#E5CFA6] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--ink-primary)] truncate">
                      Step {def.stepCode}: {def.title}
                    </div>
                    <div className="text-xs text-[var(--ink-secondary)]">
                      {SRS_BOX_LABELS[st.box]} · Quick refresh to lock it in
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartDrill(st.drillId)}
                    className="shrink-0 px-3.5 py-1.5 rounded-lg bg-[var(--accent-amber)] text-white text-xs font-semibold cursor-pointer"
                  >
                    Review
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Connected Vertical Timeline: Stages 1–6 (Steps 1–20) */}
      <div className="space-y-8">
        {STAGES.map((stage) => {
          const doneInStage = stage.drillIds.filter((id) => srsMap[id]?.mastered).length;
          const stageDone = doneInStage === stage.drillIds.length;

          return (
            <section key={stage.id} className="space-y-3">
              {/* Stage Header */}
              <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-base sm:text-lg font-bold tracking-tight text-[var(--ink-primary)] m-0">
                      {stage.title}
                    </h2>
                    <span className="text-xs text-[var(--ink-muted)]">{stage.weeksLabel}</span>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] mt-0.5 m-0">
                    {stage.goal}
                  </p>
                </div>
                <span
                  className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                    stageDone
                      ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                      : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {doneInStage} / {stage.drillIds.length} done
                </span>
              </div>

              {/* Vertical Timeline Rail for Steps in This Stage */}
              <div className="relative pl-1">
                {stage.drillIds.map((drillId, idx) => {
                  const def = DRILLS[drillId];
                  const st = srsMap[drillId];
                  const isCurrent = drillId === currentStepId && !allComplete;
                  const isDone = st.mastered;
                  const isDue = st.dueNow;
                  const isLastInStage = idx === stage.drillIds.length - 1;

                  const bestPct =
                    st.bestAccuracy !== null ? Math.round(st.bestAccuracy * 100) : null;

                  return (
                    <div key={drillId} className="relative flex gap-3.5 sm:gap-4 pb-3 last:pb-0">
                      {/* Left Timeline Column: Seamless Connector Line + Node */}
                      <div className="relative flex flex-col items-center shrink-0 w-8">
                        {/* Vertical line above circle center */}
                        {idx > 0 && (
                          <div
                            className={`absolute top-0 left-1/2 -translate-x-1/2 w-0.5 h-7 ${
                              isDone || isCurrent
                                ? 'bg-[var(--accent-ring)]'
                                : 'bg-[var(--border-strong)]'
                            }`}
                          />
                        )}

                        {/* Vertical line below circle center (extends across row bottom padding) */}
                        {!isLastInStage && (
                          <div
                            className={`absolute top-7 -bottom-3 left-1/2 -translate-x-1/2 w-0.5 ${
                              isDone ? 'bg-[var(--accent-ring)]' : 'bg-[var(--border-strong)]'
                            }`}
                          />
                        )}

                        {/* Node Circle */}
                        <div
                          className={`relative z-10 mt-3 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
                            isDue
                              ? 'bg-[var(--accent-amber)] text-white'
                              : isDone
                                ? 'bg-[var(--accent-ring)] text-white'
                                : isCurrent
                                  ? 'bg-[var(--accent-ring)] text-white ring-4 ring-[var(--accent-ring-soft)]'
                                  : 'bg-[var(--surface-panel)] border-2 border-[var(--border-strong)] text-[var(--ink-muted)]'
                          }`}
                        >
                          {isDone ? (
                            <Check className="w-4 h-4 stroke-[2.75]" />
                          ) : (
                            <span>{def.stepCode}</span>
                          )}
                        </div>
                      </div>

                      {/* Right Step Row Card */}
                      <div
                        className={`flex-1 min-w-0 rounded-2xl border px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                          isCurrent
                            ? 'bg-[var(--surface-panel)] border-[var(--accent-ring)] shadow-xs'
                            : isDue
                              ? 'bg-[var(--surface-panel)] border-[#E5CFA6]'
                              : isDone
                                ? 'bg-[var(--surface-panel)] border-[var(--border-subtle)]'
                                : 'bg-[#FAFBF9] border-[var(--border-subtle)]'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3
                              className={`text-sm sm:text-base font-bold m-0 leading-snug ${
                                isCurrent || isDone || isDue
                                  ? 'text-[var(--ink-primary)]'
                                  : 'text-[var(--ink-secondary)]'
                              }`}
                            >
                              {def.title}
                            </h3>

                            {isCurrent && (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]">
                                Up next
                              </span>
                            )}
                            {isDue && (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]">
                                Review due
                              </span>
                            )}
                            {isDone && !isDue && st.daysUntilDue !== null && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[var(--ink-secondary)]">
                                <Clock className="w-3 h-3" />
                                Review in {st.daysUntilDue}d
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-[var(--ink-secondary)] m-0 leading-relaxed">
                            {def.summary}
                          </p>

                          <div className="text-[11px] text-[var(--ink-muted)] flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                            <span>Pass: {def.mastery.description}</span>
                            <span>·</span>
                            <span>~{def.estimatedMinutes} min</span>
                            {bestPct !== null && (
                              <>
                                <span>·</span>
                                <span className="font-medium text-[var(--ink-secondary)]">
                                  Best {bestPct}%
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0 self-start sm:self-center">
                          {isCurrent ? (
                            <button
                              type="button"
                              onClick={() => onStartDrill(drillId)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white text-xs font-semibold cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5 fill-current" />
                              Start
                            </button>
                          ) : isDue ? (
                            <button
                              type="button"
                              onClick={() => onStartDrill(drillId)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--accent-amber)] text-white text-xs font-semibold cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Review
                            </button>
                          ) : isDone ? (
                            <button
                              type="button"
                              onClick={() => onStartDrill(drillId)}
                              className="px-3.5 py-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] text-[var(--ink-primary)] text-xs font-semibold cursor-pointer"
                            >
                              Redo
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onStartDrill(drillId)}
                              className="px-3.5 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] text-xs font-medium cursor-pointer"
                            >
                              Try
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
