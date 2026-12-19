import { Award, CheckCircle2, Headphones, Lock, Mic, RefreshCw } from 'lucide-react';
import type { DrillId, SessionRecord, TierLevel } from '../types/chess';
import {
  computeAllDrillSrs,
  DRILLS,
  getStageProgress,
  SRS_BOX_LABELS,
  STAGES,
} from '../data/curriculum';

interface StagesPageProps {
  sessions: SessionRecord[];
  onStartDrill: (drillId: DrillId, tier?: TierLevel) => void;
}

export function StagesPage({ sessions, onStartDrill }: StagesPageProps) {
  const srsMap = computeAllDrillSrs(sessions);

  return (
    <div className="space-y-8">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] m-0">
          The 6 Rings — Progressive Blindfold Track
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] m-0 max-w-2xl">
          Every step fades one visual cue at a time across three tiers: pass <strong>Tier 2</strong> to unlock the next step, and pass <strong>Tier 3</strong> to graduate that skill into spaced repetition (1d → 3d → 7d → 14d → 30d). Close each Ring’s Capstone trial to unlock the next Ring.
        </p>
      </header>

      <div className="space-y-7">
        {STAGES.map((stage) => {
          const progressPct = Math.round(getStageProgress(stage.id, sessions) * 100);
          return (
            <section key={stage.id} className="space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[var(--ink-primary)] m-0">
                    {stage.title}{' '}
                    <span className="text-xs font-normal text-[var(--ink-muted)] ml-1">
                      ({stage.weeksLabel})
                    </span>
                  </h2>
                  <p className="text-xs text-[var(--ink-secondary)] mt-0.5 m-0">
                    {stage.goal}
                  </p>
                </div>
                <span className="text-xs font-semibold text-[var(--accent-ring)]">
                  {progressPct}% complete
                </span>
              </div>

              <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
                {stage.drillIds.map((drillId) => {
                  const drill = DRILLS[drillId];
                  const st = srsMap[drillId];
                  const isLocked = !st.unlocked;
                  const bestAcc =
                    st.bestAccuracy !== null ? Math.round(st.bestAccuracy * 100) : null;
                  const reqNames = st.missingPrerequisites
                    .map((id) => DRILLS[id]?.shortTitle ?? id)
                    .join(' & ');

                  return (
                    <div
                      key={drillId}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-5 py-3.5 ${
                        drill.isCapstone && !isLocked
                          ? 'bg-[var(--accent-amber-soft)]/35'
                          : isLocked
                            ? 'bg-[var(--surface-canvas)]/60'
                            : ''
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-notation text-xs font-semibold text-[var(--ink-muted)]">
                            {drill.stepCode}
                          </span>
                          {drill.isCapstone && (
                            <Award className="w-4 h-4 text-[var(--accent-amber)] shrink-0" />
                          )}
                          <span
                            className={`text-sm font-semibold ${
                              isLocked ? 'text-[var(--ink-secondary)]' : 'text-[var(--ink-primary)]'
                            }`}
                          >
                            {drill.title}
                          </span>

                          {st.status === 'review-due' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]">
                              <RefreshCw className="w-3 h-3" />
                              Review due · {SRS_BOX_LABELS[st.box]}
                            </span>
                          )}
                          {st.status === 'scheduled' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]">
                              <CheckCircle2 className="w-3 h-3" />
                              {drill.isCapstone ? 'Closed' : `${SRS_BOX_LABELS[st.box]} · in ${st.daysUntilDue}d`}
                            </span>
                          )}
                          {st.status === 'learning' && (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[var(--ink-secondary)]">
                              In progress
                            </span>
                          )}
                          {isLocked && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[var(--ink-muted)]">
                              <Lock className="w-3 h-3" />
                              After {reqNames}
                            </span>
                          )}

                          {drill.supportsAudioOnly && (
                            <Headphones className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                          )}
                          {drill.supportsVoice && (
                            <Mic className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                          )}
                        </div>

                        <p className="text-xs text-[var(--ink-secondary)] m-0">
                          {drill.summary}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-[var(--ink-muted)]">
                          {!drill.singleRung && (
                            <span className="inline-flex items-center gap-1">
                              {([1, 2, 3] as TierLevel[]).map((t) => (
                                <span
                                  key={t}
                                  title={drill.tierLabels[t - 1]}
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                    st.tiersCompleted[t]
                                      ? 'bg-[var(--accent-ring)] text-white'
                                      : !isLocked && st.recommendedTier === t
                                        ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                                        : 'bg-[var(--surface-subtle)] text-[var(--ink-muted)]'
                                  }`}
                                >
                                  T{t}
                                </span>
                              ))}
                            </span>
                          )}
                          <span>
                            {drill.mastery.description}
                            {bestAcc !== null ? ` · Best: ${bestAcc}% (${st.sessionsCount} runs)` : ''}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onStartDrill(drillId, st.recommendedTier)}
                        className={`shrink-0 self-start sm:self-center px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          st.status === 'review-due'
                            ? 'bg-[var(--accent-amber)] text-white hover:opacity-90'
                            : isLocked
                              ? 'border border-[var(--border-subtle)] bg-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
                              : 'bg-[var(--surface-subtle)] hover:bg-[var(--accent-ring)] hover:text-white text-[var(--ink-primary)]'
                        }`}
                      >
                        {st.status === 'review-due'
                          ? 'Review now'
                          : isLocked
                            ? 'Try anyway'
                            : drill.singleRung
                              ? st.mastered
                                ? 'Replay'
                                : 'Start trial'
                              : `Play T${st.recommendedTier}`}
                      </button>
                    </div>
                  );
                })}
              </div>

              {stage.id === 1 && (
                <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] text-xs">
                  <span className="text-[var(--ink-secondary)]">
                    <strong className="text-[var(--ink-primary)]">Optional bonus:</strong> Sister Squares (a1↔h8 180° center mirror for Black-side fluency)
                  </span>
                  <button
                    type="button"
                    onClick={() => onStartDrill('sister-squares')}
                    className="px-3 py-1 rounded-md bg-[var(--surface-subtle)] hover:bg-[var(--accent-ring)] hover:text-white text-[var(--ink-primary)] font-semibold cursor-pointer"
                  >
                    Practice
                  </button>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
