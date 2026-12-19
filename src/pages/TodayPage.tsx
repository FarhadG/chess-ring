import {
  Award,
  CalendarClock,
  CheckCircle2,
  Circle,
  Headphones,
  Lock,
  Mic,
  Play,
  RefreshCw,
} from 'lucide-react';
import type {
  ActiveGameSnapshot,
  DrillId,
  SessionRecord,
  TierLevel,
  UserSettings,
} from '../types/chess';
import {
  buildDailyRing,
  computeAllDrillSrs,
  computeRingMilestones,
  computeStreakDays,
  DRILL_ORDER,
  DRILLS,
  getActiveStage,
  getDayNumber,
  getStageProgress,
  getTodaySessions,
  getUpcomingReviews,
  SRS_BOX_LABELS,
  STAGES,
} from '../data/curriculum';
import { RingVisual } from '../components/RingVisual';

interface TodayPageProps {
  sessions: SessionRecord[];
  settings: UserSettings;
  activeGame: ActiveGameSnapshot | null;
  onResumeGame: () => void;
  onDiscardGame: () => void;
  onStartDrill: (drillId: DrillId, tier?: TierLevel) => void;
  onGoStages: () => void;
}

export function TodayPage({
  sessions,
  settings,
  activeGame,
  onResumeGame,
  onDiscardGame,
  onStartDrill,
  onGoStages,
}: TodayPageProps) {
  const srsMap = computeAllDrillSrs(sessions);
  const stageProgress = STAGES.map((st) => getStageProgress(st.id, sessions));
  const milestones = computeRingMilestones(sessions, settings.startDateIso);
  const closedRingsCount = milestones.filter((m) => m.closed).length;
  const activeStage = getActiveStage(sessions);
  const activeStageDef = STAGES.find((s) => s.id === activeStage) ?? STAGES[0];
  const dayNumber = getDayNumber(settings.startDateIso);
  const streakDays = computeStreakDays(sessions);
  const dailyBlocks = buildDailyRing(sessions);
  const upcomingReviews = getUpcomingReviews(sessions);
  const todaySessions = getTodaySessions(sessions);
  const minutesToday = Math.round(
    todaySessions.reduce((acc, s) => acc + s.durationSec, 0) / 60,
  );

  const actionableBlocks = dailyBlocks.filter((b) => b.kind !== 'locked');
  const dueReviewCount = dailyBlocks.filter((b) => b.kind === 'review' && !b.completed).length;
  const completedTodayCount = actionableBlocks.filter((b) => b.completed).length;
  const nextAction =
    actionableBlocks.find((b) => !b.completed) ?? actionableBlocks[0];
  const masteredCount = DRILL_ORDER.filter((id) => srsMap[id]?.mastered).length;

  return (
    <div className="space-y-8">
      {/* Hero: Signature ChessRing + Active Ring Summary */}
      <section className="flex flex-col sm:flex-row items-center sm:items-start gap-5 sm:gap-8 pb-6 border-b border-[var(--border-subtle)]">
        <RingVisual
          stageProgress={stageProgress}
          activeStage={activeStage}
          dayNumber={dayNumber}
          size={172}
        />

        <div className="flex-1 text-center sm:text-left space-y-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink-primary)] m-0">
              {activeStageDef.title}
            </h1>
            <p className="text-sm text-[var(--ink-secondary)] mt-1.5 max-w-xl m-0 leading-relaxed">
              {activeStageDef.goal}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-5 pt-1 text-sm">
            <div>
              <span className="text-[var(--ink-muted)]">Rings closed: </span>
              <strong className="text-[var(--ink-primary)]">{closedRingsCount} / 6</strong>
            </div>
            <div>
              <span className="text-[var(--ink-muted)]">Mastered: </span>
              <strong className="text-[var(--ink-primary)]">
                {masteredCount} / {DRILL_ORDER.length}
              </strong>
            </div>
            <div>
              <span className="text-[var(--ink-muted)]">Reviews due: </span>
              <strong
                className={
                  dueReviewCount > 0
                    ? 'text-[var(--accent-amber)]'
                    : 'text-[var(--ink-primary)]'
                }
              >
                {dueReviewCount}
              </strong>
            </div>
            <div>
              <span className="text-[var(--ink-muted)]">Today: </span>
              <strong className="text-[var(--ink-primary)]">
                {todaySessions.length} {todaySessions.length === 1 ? 'run' : 'runs'} ({minutesToday}m) · {streakDays}d streak
              </strong>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 pt-2">
            {nextAction && (
              <button
                type="button"
                onClick={() => onStartDrill(nextAction.drillId, nextAction.targetTier)}
                className="px-5 py-2.5 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                {nextAction.kind === 'review' && !nextAction.completed
                  ? `Review: ${DRILLS[nextAction.drillId].shortTitle}`
                  : `Continue: ${DRILLS[nextAction.drillId].shortTitle}`}
              </button>
            )}
            <button
              type="button"
              onClick={() => onStartDrill('square-colors', 2)}
              className="px-4 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] text-sm font-medium text-[var(--ink-primary)] inline-flex items-center gap-2 cursor-pointer"
            >
              <Headphones className="w-4 h-4 text-[var(--accent-ring)]" />
              Commute audio
            </button>
          </div>
        </div>
      </section>

      {/* Active unfinished game resume banner */}
      {activeGame && (
        <section className="bg-[var(--accent-amber-soft)] border border-[#E5CFA6] rounded-2xl px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-bold text-[var(--ink-primary)]">
              Game in progress ({DRILLS[activeGame.mode].shortTitle})
            </div>
            <div className="text-xs text-[var(--ink-secondary)] mt-0.5">
              Move {Math.max(1, Math.ceil(activeGame.history.length / 2))} · {activeGame.visibility} · {activeGame.botElo} Elo · {activeGame.peeksUsed} peeks used
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onDiscardGame}
              className="px-3 py-1.5 rounded-lg border border-[#D4BC91] bg-transparent text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={onResumeGame}
              className="px-3.5 py-1.5 rounded-lg bg-[var(--accent-amber)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              Resume game
            </button>
          </div>
        </section>
      )}

      {/* Progressive 3-Tier + Spaced Repetition Daily Ring */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--ink-primary)] m-0">
              Today’s progressive ring
            </h2>
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5 m-0">
              Due spaced reviews plus your exact next earned tier ({completedTodayCount}/{actionableBlocks.length} done today).
            </p>
          </div>
          <button
            type="button"
            onClick={onGoStages}
            className="text-xs font-medium text-[var(--accent-ring)] hover:underline cursor-pointer bg-transparent border-0 p-0 shrink-0"
          >
            View all 6 rings
          </button>
        </div>

        <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
          {dailyBlocks.map((block) => {
            const drill = DRILLS[block.drillId];
            const isLocked = block.kind === 'locked';
            const isDueReview = block.kind === 'review' && !block.completed;

            return (
              <div
                key={`${block.kind}-${block.drillId}`}
                className={`flex items-center justify-between gap-4 px-4 sm:px-5 py-4 transition-colors ${
                  isLocked
                    ? 'bg-[var(--surface-canvas)]/70 opacity-80'
                    : 'hover:bg-[var(--surface-canvas)]/50'
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="mt-0.5 shrink-0">
                    {isLocked ? (
                      <Lock className="w-5 h-5 text-[var(--ink-muted)]" />
                    ) : block.completed ? (
                      <CheckCircle2 className="w-5 h-5 text-[var(--accent-ring)]" />
                    ) : drill.isCapstone ? (
                      <Award className="w-5 h-5 text-[var(--accent-amber)]" />
                    ) : isDueReview ? (
                      <RefreshCw className="w-5 h-5 text-[var(--accent-amber)]" />
                    ) : (
                      <Circle className="w-5 h-5 text-[var(--accent-ring)]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-notation text-xs text-[var(--ink-muted)]">
                        {drill.stepCode}
                      </span>
                      <span className="text-sm font-semibold text-[var(--ink-primary)]">
                        {drill.title}
                      </span>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                          isDueReview
                            ? 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                            : isLocked
                              ? 'bg-[var(--surface-subtle)] text-[var(--ink-muted)]'
                              : block.completed
                                ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                                : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'
                        }`}
                      >
                        {block.label}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] mt-1 m-0 leading-relaxed">
                      {block.reason}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 mt-2 text-[11px] text-[var(--ink-muted)]">
                      {!drill.singleRung && (
                        <span className="inline-flex items-center gap-1">
                          {([1, 2, 3] as TierLevel[]).map((t) => (
                            <span
                              key={t}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                block.srs.tiersCompleted[t]
                                  ? 'bg-[var(--accent-ring)] text-white'
                                  : !isLocked && block.targetTier === t
                                    ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] border border-[#B9DFC9]'
                                    : 'bg-[var(--surface-subtle)] text-[var(--ink-muted)]'
                              }`}
                            >
                              T{t}
                            </span>
                          ))}
                        </span>
                      )}
                      <span>~{drill.estimatedMinutes} min</span>
                      {drill.supportsAudioOnly && (
                        <span className="inline-flex items-center gap-1">
                          <Headphones className="w-3 h-3" /> Audio
                        </span>
                      )}
                      {drill.supportsVoice && (
                        <span className="inline-flex items-center gap-1">
                          <Mic className="w-3 h-3" /> Voice
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {isLocked ? (
                  <span className="shrink-0 text-xs font-medium text-[var(--ink-muted)] px-2.5 py-1.5">
                    Locked
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onStartDrill(block.drillId, block.targetTier)}
                    className={`shrink-0 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                      block.completed
                        ? 'border border-[var(--border-strong)] bg-[var(--surface-panel)] text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]'
                        : isDueReview
                          ? 'bg-[var(--accent-amber)] text-white hover:opacity-90'
                          : 'bg-[var(--accent-ring)] text-white hover:bg-[var(--accent-ring-hover)]'
                    }`}
                  >
                    {block.completed
                      ? 'Practice'
                      : isDueReview
                        ? 'Review'
                        : drill.singleRung
                          ? 'Begin'
                          : `Play T${block.targetTier}`}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Upcoming Spaced Repetition Queue */}
      {upcomingReviews.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]">
            <CalendarClock className="w-4 h-4 text-[var(--accent-ring)]" />
            <span>Spaced repetition memory queue</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {upcomingReviews.slice(0, 6).map((st) => (
              <button
                key={st.drillId}
                type="button"
                onClick={() => onStartDrill(st.drillId, 3)}
                className="px-3 py-2 rounded-xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-left cursor-pointer"
              >
                <div className="text-xs font-semibold text-[var(--ink-primary)]">
                  {DRILLS[st.drillId].shortTitle}
                </div>
                <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                  {SRS_BOX_LABELS[st.box]} · in {st.daysUntilDue}d
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Compact 6-Ring Progression Map */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-[var(--ink-primary)] m-0">
          The 6 Rings to blindfold play
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {STAGES.map((st, idx) => {
            const pct = Math.round(stageProgress[idx] * 100);
            const isCurrent = st.id === activeStage;
            const milestone = milestones[idx];
            const ringUnlocked = st.drillIds.some((id) => srsMap[id]?.unlocked);
            const nextInRing =
              st.drillIds.find((id) => srsMap[id]?.unlocked && !srsMap[id]?.mastered) ??
              st.drillIds.find((id) => srsMap[id]?.unlocked);

            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  if (nextInRing) onStartDrill(nextInRing, srsMap[nextInRing].recommendedTier);
                  else onGoStages();
                }}
                className={`text-left p-3.5 rounded-xl border cursor-pointer transition-colors ${
                  milestone?.closed
                    ? 'bg-[var(--accent-ring-soft)]/70 border-[#9CCDB4]'
                    : isCurrent
                      ? 'bg-[var(--accent-ring-soft)] border-[var(--accent-ring)]'
                      : ringUnlocked
                        ? 'bg-[var(--surface-panel)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                        : 'bg-[var(--surface-canvas)] border-[var(--border-subtle)] opacity-75 hover:opacity-100'
                }`}
              >
                <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
                  <span>Ring {st.id}</span>
                  {milestone?.closed ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-ring)]" />
                  ) : ringUnlocked ? (
                    <span className="font-semibold text-[var(--ink-primary)]">{pct}%</span>
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                  )}
                </div>
                <div className="text-xs font-semibold text-[var(--ink-primary)] mt-1 leading-snug">
                  {st.ringName}
                </div>
                <div className="h-1.5 rounded-full bg-[var(--surface-subtle)] mt-2.5 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--accent-ring)]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
