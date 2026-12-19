import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { Grid2X2, Paintbrush, Sparkles, Volume2 } from 'lucide-react';
import type {
  DrillSrsState,
  SessionRecord,
  SquareStat,
  TierLevel,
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
import { TierSelector } from '../components/TierSelector';
import { VoiceControl } from '../components/VoiceControl';

type ColorMapMode = 'quadrant' | 'full-wireframe' | 'fading-grid' | 'paint';

interface ColorMapDrillProps {
  settings: UserSettings;
  squareStats: Record<string, SquareStat>;
  srs?: DrillSrsState;
  initialTier?: TierLevel;
  onRecordSquare: (sq: string, correct: boolean, ms: number) => void;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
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
  srs,
  initialTier,
  onRecordSquare,
  onComplete,
  onBack,
  onToggleAudio,
}: ColorMapDrillProps) {
  const defaultTier: TierLevel = initialTier ?? srs?.recommendedTier ?? 1;
  const [tier, setTier] = useState<TierLevel>(defaultTier);
  const [subMode, setSubMode] = useState<ColorMapMode>(
    defaultTier === 1 ? 'paint' : defaultTier === 2 ? 'quadrant' : 'fading-grid',
  );
  const [quadrantId, setQuadrantId] = useState<QuadrantId>('a1-d4');
  const [showLandmarkDots, setShowLandmarkDots] = useState(true);
  const [started, setStarted] = useState(false);

  const handleSelectTier = (t: TierLevel) => {
    setTier(t);
    if (t === 1) setSubMode('paint');
    else if (t === 2) setSubMode('quadrant');
    else setSubMode('fading-grid');
  };

  // Quiz state (modes: quadrant, full-wireframe, fading-grid)
  const [targetSq, setTargetSq] = useState<Square>('d4');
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

  // Paint mode state (tap all 8 dark squares in selected quadrant)
  const [paintedDark, setPaintedDark] = useState<Set<string>>(() => new Set());
  const [paintMissSq, setPaintMissSq] = useState<Square | null>(null);
  const [paintMistakes, setPaintMistakes] = useState(0);

  const [summary, setSummary] = useState<SessionRecord | null>(null);
  const startedAtRef = useRef(Date.now());
  const promptAtRef = useRef(Date.now());
  const statsRef = useRef(squareStats);
  statsRef.current = squareStats;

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

  useEffect(() => {
    return () => soundEngine.stopSpeech();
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

  const startSession = () => {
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
    setStarted(true);

    if (subMode !== 'paint') {
      const first = pickWeightedFromPool(quizPool, statsRef.current);
      setTargetSq(first);
      if (settings.audioEnabled) {
        void soundEngine.speakSquare(first, settings.speechRate);
      }
    }
  };

  const submitQuizAnswer = useCallback(
    (choseLight: boolean) => {
      if (!started || summary || feedback || subMode === 'paint') return;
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
            tier: subMode === 'fading-grid' ? 3 : 2,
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
      started,
      streak,
      subMode,
      summary,
      targetSq,
      totalMs,
    ],
  );

  const handlePaintClick = (sq: Square) => {
    if (!started || summary || subMode !== 'paint') return;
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
          tier: 1,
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

  // Keyboard shortcuts for quiz modes (D/L or Left/Right)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!started || summary || feedback || subMode === 'paint') return;
      const k = e.key.toLowerCase();
      if (k === 'd' || k === 'arrowleft') submitQuizAnswer(false);
      if (k === 'l' || k === 'arrowright') submitQuizAnswer(true);
      if (k === 'r') void soundEngine.speakSquare(targetSq, settings.speechRate);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [feedback, settings.speechRate, started, subMode, submitQuizAnswer, summary, targetSq]);

  const handleVoice = useCallback(
    (raw: string) => {
      const parsed = parseSpokenBinary(raw, 'color');
      if (parsed !== null) submitQuizAnswer(parsed);
    },
    [submitQuizAnswer],
  );

  // Compute wireframe, opacity, revealed color squares, and highlights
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
      if (showLandmarkDots) map[activeQuadrantInfo.cornerDark] = 'anchor';
      if (paintMissSq) map[paintMissSq] = 'wrong';
      return map;
    }

    if (showLandmarkDots && !feedback) {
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
  }, [
    activeQuadrantInfo.cornerDark,
    feedback,
    paintMissSq,
    showLandmarkDots,
    subMode,
    targetSq,
  ]);

  return (
    <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
      <DrillHeader
        title="Color Landmarks"
        subtitle={
          started && !summary
            ? subMode === 'paint'
              ? `Tier 1 · Paint ${quadrantId} · ${paintedDark.size}/${quadrantDarkTargets.length}`
              : `Tier ${tier} · ${index + 1} of ${QUIZ_TOTAL} · ${correct} correct`
            : 'Ring 1 · Step 1.2'
        }
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <SessionSummary
          drillId="color-map"
          record={summary}
          onRepeat={startSession}
          onDone={onBack}
        />
      ) : !started ? (
        <div className="max-w-xl mx-auto w-full px-4 py-6">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold m-0 text-[var(--ink-primary)]">
                Map square colors visually before going blind
              </h2>
              <p className="text-sm text-[var(--ink-secondary)] mt-1 m-0 leading-relaxed">
                See where a square sits on a colorless grid without seeing its checkerboard color, then picture its color using landmarks: every square on <strong className="font-notation text-[var(--ink-primary)]">a1–h8</strong> is dark, and all four 4×4 quadrants share the exact same color layout (bottom-left dark).
              </p>
            </div>

            <TierSelector
              drillId="color-map"
              selectedTier={tier}
              srs={srs}
              onSelectTier={handleSelectTier}
            />

            {/* Mode selector */}
            <div className="space-y-2">
              <div className="text-xs font-medium text-[var(--ink-secondary)]">
                Mode detail
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(
                  [
                    [
                      'quadrant',
                      '1. 4×4 Quadrant Wireframe',
                      'Focus on 16 squares at a time; full quadrant paints in color on every answer.',
                      Grid2X2,
                    ],
                    [
                      'paint',
                      '2. Paint the Dark Squares',
                      'Tap all 8 dark squares in a colorless 4×4 quadrant to lock in the pattern.',
                      Paintbrush,
                    ],
                    [
                      'full-wireframe',
                      '3. Full 64-Square Wireframe',
                      'See the highlighted location across all 64 squares; anchor diagonal reveals on answer.',
                      Grid2X2,
                    ],
                    [
                      'fading-grid',
                      '4. Fading Ghost Grid',
                      'Wireframe fades away as your streak grows until you answer purely in your mind.',
                      Sparkles,
                    ],
                  ] as const
                ).map(([m, label, desc, Icon]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSubMode(m)}
                    className={`text-left p-3 rounded-xl border cursor-pointer transition-colors ${
                      subMode === m
                        ? 'bg-[var(--accent-ring-soft)] border-[var(--accent-ring)]'
                        : 'bg-[var(--surface-panel)] border-[var(--border-subtle)] hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--ink-primary)]">
                      <Icon className="w-4 h-4 text-[var(--accent-ring)] shrink-0" />
                      <span>{label}</span>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] mt-1 m-0 leading-snug">
                      {desc}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {(subMode === 'quadrant' || subMode === 'paint') && (
              <div>
                <div className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Choose 4×4 quadrant (all four have the exact same color pattern)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {QUADRANTS.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setQuadrantId(q.id)}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                        quadrantId === q.id
                          ? 'bg-[var(--accent-ring)] text-white border-[var(--accent-ring)]'
                          : 'bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)]'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <label className="flex items-center justify-between py-2 border-t border-[var(--border-subtle)] cursor-pointer">
              <span className="text-sm text-[var(--ink-primary)]">
                Show dark landmark dots (a1–h8 / quadrant corner)
              </span>
              <input
                type="checkbox"
                checked={showLandmarkDots}
                onChange={(e) => setShowLandmarkDots(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent-ring)]"
              />
            </label>

            <button
              type="button"
              onClick={startSession}
              className="w-full py-3 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-sm cursor-pointer"
            >
              {subMode === 'paint'
                ? `Paint dark squares in ${quadrantId}`
                : `Start ${QUIZ_TOTAL}-square color map`}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 max-w-4xl mx-auto w-full px-4 py-4 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6">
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
            <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)] px-1">
              <span>
                {subMode === 'fading-grid'
                  ? `Grid visibility: ${Math.round(gridOpacity * 100)}% (streak ${streak})`
                  : subMode === 'paint'
                    ? `Anchor: ${activeQuadrantInfo.cornerDark} is always dark`
                    : 'Amber outline = target square (color hidden until you answer)'}
              </span>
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
                  Start from <strong className="font-notation text-[var(--ink-primary)]">{activeQuadrantInfo.cornerDark}</strong> (always dark) and alternate across each rank and file. Each dark square speaks its coordinate as you paint it.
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
      )}
    </div>
  );
}
