import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { Volume2 } from 'lucide-react';
import type {
  DrillId,
  SessionRecord,
  SquareStat,
  UserSettings,
} from '../types/chess';
import {
  ALL_SQUARES,
  getQuadrantSquares,
  getSquareColor,
  getSquareVisualAnchor,
  QUADRANTS,
  type QuadrantId,
} from '../engine/chessHelpers';
import { parseSpokenBinary } from '../engine/voiceParser';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { SessionSummary } from '../components/SessionSummary';
import { VoiceControl } from '../components/VoiceControl';

type ColorMapMode = 'quadrant' | 'paint' | 'full-wireframe' | 'fading-grid';

interface ColorMapDrillProps {
  settings: UserSettings;
  squareStats: Record<string, SquareStat>;
  onRecordSquare: (sq: string, correct: boolean, ms: number) => void;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
  onNextStep?: (nextId: DrillId) => void;
}

const QUIZ_TOTAL = 16;

function pickWeightedFromPool(
  pool: Square[],
  stats: Record<string, SquareStat>,
  exclude?: string,
): Square {
  const candidates = pool.filter((s) => s !== exclude);
  const weights = candidates.map((sq) => {
    const st = stats[sq];
    if (!st || st.attempts === 0) return 2.2;
    const acc = st.correct / st.attempts;
    return 1 + (1 - acc) * 4;
  });
  const sum = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * sum;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

export function ColorMapDrill({
  settings,
  squareStats,
  onRecordSquare,
  onComplete,
  onBack,
  onToggleAudio,
  onNextStep,
}: ColorMapDrillProps) {
  const [subMode, setSubMode] = useState<ColorMapMode>('quadrant');
  const [quadrantId, setQuadrantId] = useState<QuadrantId>('a1-d4');

  const activeQuadrantSquares = useMemo(
    () => getQuadrantSquares(quadrantId),
    [quadrantId],
  );
  const activeQuadrantSet = useMemo(
    () => new Set<string>(activeQuadrantSquares),
    [activeQuadrantSquares],
  );
  const quadrantDarkTargets = useMemo(
    () => activeQuadrantSquares.filter((sq) => getSquareColor(sq) === 'dark'),
    [activeQuadrantSquares],
  );
  const activeQuadrantInfo = useMemo(
    () => QUADRANTS.find((q) => q.id === quadrantId) ?? QUADRANTS[0],
    [quadrantId],
  );
  const quizPool = useMemo(
    () => (subMode === 'quadrant' ? activeQuadrantSquares : ALL_SQUARES),
    [activeQuadrantSquares, subMode],
  );

  // Quiz state
  const [targetSq, setTargetSq] = useState<Square>(() =>
    pickWeightedFromPool(getQuadrantSquares('a1-d4'), squareStats),
  );
  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [streak, setStreak] = useState(0);
  const [totalMs, setTotalMs] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    square: Square;
    explanation: string;
    anchorSquares: Square[];
  } | null>(null);

  // Paint mode state
  const [paintedDark, setPaintedDark] = useState<Set<string>>(() => new Set());
  const [paintMissSq, setPaintMissSq] = useState<Square | null>(null);
  const [paintMistakes, setPaintMistakes] = useState(0);

  const [summary, setSummary] = useState<SessionRecord | null>(null);
  const startedAtRef = useRef(Date.now());
  const promptAtRef = useRef(Date.now());
  const statsRef = useRef(squareStats);
  statsRef.current = squareStats;

  const resetFor = useCallback(
    (nextMode: ColorMapMode, nextQuad: QuadrantId) => {
      void soundEngine.preload();
      setSummary(null);
      setIndex(0);
      setCorrect(0);
      setStreak(0);
      setTotalMs(0);
      setMistakes([]);
      setFeedback(null);
      setPaintedDark(new Set());
      setPaintMissSq(null);
      setPaintMistakes(0);
      startedAtRef.current = Date.now();
      promptAtRef.current = Date.now();

      if (nextMode !== 'paint') {
        const pool = nextMode === 'quadrant' ? getQuadrantSquares(nextQuad) : ALL_SQUARES;
        const first = pickWeightedFromPool(pool, statsRef.current);
        setTargetSq(first);
        if (settings.audioEnabled) {
          void soundEngine.speakSquare(first, settings.speechRate);
        }
      }
    },
    [settings.audioEnabled, settings.speechRate],
  );

  useEffect(() => {
    void soundEngine.preload().then(() => {
      if (settings.audioEnabled) {
        void soundEngine.speakSquare(targetSq, settings.speechRate);
      }
    });
    return () => soundEngine.stopSpeech();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nextQuizPrompt = useCallback(
    (prevSq?: string) => {
      const sq = pickWeightedFromPool(quizPool, statsRef.current, prevSq);
      setTargetSq(sq);
      setFeedback(null);
      promptAtRef.current = Date.now();
      if (settings.audioEnabled) {
        void soundEngine.speakSquare(sq, settings.speechRate);
      }
    },
    [quizPool, settings.audioEnabled, settings.speechRate],
  );

  const submitQuizAnswer = useCallback(
    (choseLight: boolean) => {
      if (summary || feedback || subMode === 'paint') return;
      const elapsed = Date.now() - promptAtRef.current;
      const anchor = getSquareVisualAnchor(targetSq);
      const isLight = anchor.color === 'light';
      const ok = choseLight === isLight;

      onRecordSquare(targetSq, ok, elapsed);
      if (settings.soundEffectsEnabled) {
        soundEngine.playChime(ok ? 'correct' : 'wrong');
      }

      const nextCorrect = correct + (ok ? 1 : 0);
      const nextStreak = ok ? streak + 1 : 0;
      const nextMs = totalMs + elapsed;
      const nextIdx = index + 1;
      const nextMistakes = ok ? mistakes : [...mistakes, anchor.explanation];

      setCorrect(nextCorrect);
      setStreak(nextStreak);
      setTotalMs(nextMs);
      setIndex(nextIdx);
      setMistakes(nextMistakes);
      setFeedback({
        ok,
        square: targetSq,
        explanation: anchor.explanation,
        anchorSquares: anchor.anchorSquares,
      });

      window.setTimeout(() => {
        if (nextIdx >= QUIZ_TOTAL) {
          const rec: SessionRecord = {
            id: crypto.randomUUID(),
            drillId: 'color-map',
            stage: 1,
            startedAt: startedAtRef.current,
            completedAt: Date.now(),
            durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
            attempts: QUIZ_TOTAL,
            correct: nextCorrect,
            accuracy: nextCorrect / QUIZ_TOTAL,
            avgResponseMs: Math.round(nextMs / QUIZ_TOTAL),
            mistakeNotes: nextMistakes,
          };
          setSummary(rec);
          onComplete(rec);
        } else {
          nextQuizPrompt(targetSq);
        }
      }, ok ? 1050 : 1850);
    },
    [
      correct,
      feedback,
      index,
      mistakes,
      nextQuizPrompt,
      onComplete,
      onRecordSquare,
      settings.soundEffectsEnabled,
      streak,
      subMode,
      summary,
      targetSq,
      totalMs,
    ],
  );

  const handlePaintClick = (sq: Square) => {
    if (summary || subMode !== 'paint') return;
    if (!activeQuadrantSet.has(sq) || paintedDark.has(sq)) return;

    const isDark = getSquareColor(sq) === 'dark';
    const elapsed = Date.now() - promptAtRef.current;
    onRecordSquare(sq, isDark, Math.min(3000, elapsed));

    if (isDark) {
      if (settings.audioEnabled) void soundEngine.speakSquare(sq, settings.speechRate);
      if (settings.soundEffectsEnabled) soundEngine.playChime('correct');

      const nextSet = new Set(paintedDark);
      nextSet.add(sq);
      setPaintedDark(nextSet);
      setPaintMissSq(null);
      promptAtRef.current = Date.now();

      if (nextSet.size >= quadrantDarkTargets.length) {
        const totalTries = quadrantDarkTargets.length + paintMistakes;
        const rec: SessionRecord = {
          id: crypto.randomUUID(),
          drillId: 'color-map',
          stage: 1,
          startedAt: startedAtRef.current,
          completedAt: Date.now(),
          durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
          attempts: totalTries,
          correct: quadrantDarkTargets.length,
          accuracy: quadrantDarkTargets.length / Math.max(1, totalTries),
          avgResponseMs: Math.round(
            (Date.now() - startedAtRef.current) / quadrantDarkTargets.length,
          ),
          mistakeNotes:
            paintMistakes > 0
              ? [`Paint ${quadrantId}: ${paintMistakes} light square tap${paintMistakes === 1 ? '' : 's'}`]
              : [],
        };
        window.setTimeout(() => {
          setSummary(rec);
          onComplete(rec);
        }, 650);
      }
    } else {
      if (settings.soundEffectsEnabled) soundEngine.playChime('wrong');
      setPaintMissSq(sq);
      setPaintMistakes((m) => m + 1);
      setMistakes((prev) => [...prev, `${sq} is light, not dark.`]);
      window.setTimeout(() => setPaintMissSq(null), 900);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (summary || feedback || subMode === 'paint') return;
      const k = e.key.toLowerCase();
      if (k === 'd' || k === 'arrowleft') submitQuizAnswer(false);
      if (k === 'l' || k === 'arrowright') submitQuizAnswer(true);
      if (k === 'r') void soundEngine.speakSquare(targetSq, settings.speechRate);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [feedback, settings.speechRate, subMode, submitQuizAnswer, summary, targetSq]);

  const handleVoice = useCallback(
    (raw: string) => {
      const parsed = parseSpokenBinary(raw, 'color');
      if (parsed !== null) submitQuizAnswer(parsed);
    },
    [submitQuizAnswer],
  );

  const gridOpacity =
    subMode === 'fading-grid' ? Math.max(0.06, 0.72 - streak * 0.085) : 1;

  const revealedColorSquares = useMemo(() => {
    const set = new Set<string>();
    if (subMode === 'paint') {
      for (const s of paintedDark) set.add(s);
      if (paintMissSq) set.add(paintMissSq);
      return set;
    }
    if (feedback) {
      if (subMode === 'quadrant') {
        for (const s of activeQuadrantSquares) set.add(s);
      } else {
        set.add(feedback.square);
        for (const a of feedback.anchorSquares) set.add(a);
      }
    }
    return set;
  }, [activeQuadrantSquares, feedback, paintMissSq, paintedDark, subMode]);

  const highlights = useMemo(() => {
    const map: Record<string, 'prompt' | 'anchor' | 'correct' | 'wrong'> = {};
    if (subMode === 'paint') {
      map[activeQuadrantInfo.cornerDark] = 'anchor';
      if (paintMissSq) map[paintMissSq] = 'wrong';
      return map;
    }

    if (!feedback) {
      if (subMode === 'quadrant') {
        map[activeQuadrantInfo.cornerDark] = 'anchor';
      } else if (subMode === 'full-wireframe') {
        for (const d of ['a1', 'd4', 'e5', 'h8']) map[d] = 'anchor';
      }
    }

    if (feedback) {
      map[feedback.square] = feedback.ok ? 'correct' : 'wrong';
    } else {
      map[targetSq] = 'prompt';
    }
    return map;
  }, [activeQuadrantInfo.cornerDark, feedback, paintMissSq, subMode, targetSq]);

  const handleModeSwitch = (m: ColorMapMode) => {
    setSubMode(m);
    resetFor(m, quadrantId);
  };

  const handleQuadSwitch = (q: QuadrantId) => {
    setQuadrantId(q);
    resetFor(subMode, q);
  };

  return (
    <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
      <DrillHeader
        title="Color Map (4×4 Wireframe)"
        subtitle={
          !summary
            ? subMode === 'paint'
              ? `Step 3 · Paint ${quadrantId} · ${paintedDark.size}/${quadrantDarkTargets.length}`
              : `Step 3 · ${index + 1} of ${QUIZ_TOTAL} · ${correct} correct`
            : 'Step 3'
        }
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <SessionSummary
          drillId="color-map"
          record={summary}
          onRepeat={() => resetFor(subMode, quadrantId)}
          onDone={onBack}
          onNextStep={onNextStep}
        />
      ) : (
        <div className="flex-1 max-w-4xl mx-auto w-full px-4 py-4 space-y-4">
          {/* Compact inline mode & quadrant pills */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['quadrant', '4×4 Grid'],
                  ['paint', 'Paint Dark'],
                  ['full-wireframe', 'Full 64'],
                  ['fading-grid', 'Fading'],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleModeSwitch(m)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    subMode === m
                      ? 'bg-[var(--accent-ring)] text-white'
                      : 'bg-[var(--surface-panel)] border border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {(subMode === 'quadrant' || subMode === 'paint') && (
              <div className="flex flex-wrap gap-1">
                {QUADRANTS.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => handleQuadSwitch(q.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-notation font-semibold cursor-pointer ${
                      quadrantId === q.id
                        ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] bg-transparent'
                    }`}
                  >
                    {q.id}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6">
            {/* Wireframe Board */}
            <div className="w-full max-w-[460px] space-y-2">
              <ChessBoard
                wireframe
                gridOpacity={gridOpacity}
                activeRegion={
                  subMode === 'quadrant' || subMode === 'paint'
                    ? activeQuadrantSet
                    : null
                }
                revealedColorSquares={revealedColorSquares}
                showCoordinates
                highlightSquares={highlights}
                onSquareClick={subMode === 'paint' ? handlePaintClick : undefined}
                interactive={subMode === 'paint'}
              />
              <div className="text-xs text-[var(--ink-secondary)] px-1">
                {subMode === 'fading-grid'
                  ? `Grid visibility: ${Math.round(gridOpacity * 100)}% (streak ${streak})`
                  : subMode === 'paint'
                    ? `Anchor: ${activeQuadrantInfo.cornerDark} is always dark`
                    : `Amber outline = target square · ${activeQuadrantInfo.cornerDark} & a1–h8 are always dark`}
              </div>
            </div>

            {/* Right controls */}
            <div className="w-full max-w-[460px] lg:w-84 flex flex-col gap-3">
              {subMode === 'paint' ? (
                <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-5 space-y-3">
                  <h3 className="text-base font-bold text-[var(--ink-primary)] m-0">
                    Tap all 8 dark squares in {quadrantId}
                  </h3>
                  <p className="text-xs text-[var(--ink-secondary)] m-0 leading-relaxed">
                    Start from <strong className="font-notation text-[var(--ink-primary)]">{activeQuadrantInfo.cornerDark}</strong> (always dark) and alternate across each rank and file.
                  </p>
                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-sm">
                    <span className="text-[var(--ink-muted)]">Painted</span>
                    <strong className="text-[var(--accent-ring)]">
                      {paintedDark.size} / {quadrantDarkTargets.length}
                    </strong>
                  </div>
                  {paintMissSq && (
                    <div className="rounded-xl px-3.5 py-2.5 text-xs font-medium bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]">
                      {paintMissSq} is a light square.
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-5 text-center space-y-3">
                    <div className="text-xs text-[var(--ink-muted)]">
                      Picture the color of this highlighted square
                    </div>
                    <div className="font-notation text-5xl font-bold text-[var(--ink-primary)]">
                      {targetSq}
                    </div>
                    <button
                      type="button"
                      onClick={() => void soundEngine.speakSquare(targetSq, settings.speechRate)}
                      className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-secondary)] px-3 py-1.5 rounded-lg bg-[var(--surface-subtle)] cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Listen again
                    </button>

                    {feedback && (
                      <div
                        className={`rounded-xl px-3.5 py-2.5 text-xs font-medium text-left leading-relaxed ${
                          feedback.ok
                            ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                            : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                        }`}
                      >
                        <strong>{feedback.ok ? 'Correct — ' : 'Missed — '}</strong>
                        {feedback.explanation}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={Boolean(feedback)}
                      onClick={() => submitQuizAnswer(false)}
                      className="py-4 rounded-xl font-semibold text-base border bg-[#1F2D26] text-[#F1F5F2] border-[#1F2D26] hover:bg-[#293B32] cursor-pointer active:scale-[0.99]"
                    >
                      Dark
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(feedback)}
                      onClick={() => submitQuizAnswer(true)}
                      className="py-4 rounded-xl font-semibold text-base border bg-[#E7E3D5] text-[#141C18] border-[#C9C3B0] hover:bg-[#DDD8C7] cursor-pointer active:scale-[0.99]"
                    >
                      Light
                    </button>
                  </div>

                  <VoiceControl
                    onTranscript={handleVoice}
                    hint='Say "Dark" or "Light" (keys: D / L)'
                  />
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
