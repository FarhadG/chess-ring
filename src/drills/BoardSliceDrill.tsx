import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { Volume2 } from 'lucide-react';
import type {
  Color,
  DrillId,
  SessionRecord,
  SquareStat,
  UserSettings,
} from '../types/chess';
import { DRILLS } from '../data/curriculum';
import {
  ALL_SQUARES,
  getRegionInfo,
  getSquareColor,
  getSquareVisualAnchor,
  type BoardRegionId,
} from '../engine/chessHelpers';
import { pickAdaptiveSquare } from '../engine/drillGenerators';
import { parseSpokenBinary } from '../engine/voiceParser';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { SessionSummary } from '../components/SessionSummary';
import { VoiceControl } from '../components/VoiceControl';

type SliceDrillId = 'q1-board' | 'q2-board' | 'full-board';
type SubMode = 'guided' | 'find' | 'color-map' | 'paint' | 'fading';

interface BoardSliceDrillProps {
  drillId: SliceDrillId;
  settings: UserSettings;
  squareStats: Record<string, SquareStat>;
  onRecordSquare: (sq: string, correct: boolean, ms: number) => void;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
  onNextStep?: (nextId: DrillId) => void;
}

const PHASE1_COUNT = 8;
const TOTAL_GUIDED = 16;
const TOTAL_SINGLE = 16;

export function BoardSliceDrill({
  drillId,
  settings,
  squareStats,
  onRecordSquare,
  onComplete,
  onBack,
  onToggleAudio,
  onNextStep,
}: BoardSliceDrillProps) {
  const def = DRILLS[drillId];
  const isFullStep = drillId === 'full-board';
  const primaryRegionId: BoardRegionId =
    drillId === 'q1-board' ? 'q1' : drillId === 'q2-board' ? 'q2' : 'upper-half';

  const primaryRegion = useMemo(() => getRegionInfo(primaryRegionId), [primaryRegionId]);
  const primaryRegionSet = useMemo(
    () => new Set<string>(primaryRegion.squares),
    [primaryRegion],
  );
  const darkTargets = useMemo(
    () => primaryRegion.squares.filter((sq) => getSquareColor(sq) === 'dark'),
    [primaryRegion],
  );

  const [subMode, setSubMode] = useState<SubMode>('guided');
  const [perspective, setPerspective] = useState<'w' | 'b' | 'random'>('w');
  const [orientation, setOrientation] = useState<Color>('w');

  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [streak, setStreak] = useState(0);
  const [totalMs, setTotalMs] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  // Active phase inside 'guided':
  // q1-board / q2-board: prompts 0..7 = Find in region, prompts 8..15 = Color Map wireframe in region
  // full-board: prompts 0..7 = Color Map wireframe in upper-half (a5-h8), prompts 8..17 = Find across full 64 (no labels)
  const totalPrompts =
    subMode === 'guided' ? (isFullStep ? 18 : TOTAL_GUIDED) : TOTAL_SINGLE;

  const activeTask: 'find' | 'color-map' | 'paint' = useMemo(() => {
    if (subMode === 'paint') return 'paint';
    if (subMode === 'find') return 'find';
    if (subMode === 'color-map' || subMode === 'fading') return 'color-map';
    // guided
    if (isFullStep) return index < PHASE1_COUNT ? 'color-map' : 'find';
    return index < PHASE1_COUNT ? 'find' : 'color-map';
  }, [index, isFullStep, subMode]);

  const activePool: readonly Square[] = useMemo(() => {
    if (isFullStep) {
      if (subMode === 'color-map') return primaryRegion.squares; // a5-h8
      if (subMode === 'fading' || subMode === 'find') return ALL_SQUARES;
      return index < PHASE1_COUNT ? primaryRegion.squares : ALL_SQUARES;
    }
    return primaryRegion.squares;
  }, [index, isFullStep, primaryRegion.squares, subMode]);

  const activeRegionOverlay: Set<string> | null = useMemo(() => {
    if (isFullStep) {
      if (activeTask === 'color-map' && subMode !== 'fading') return primaryRegionSet;
      return null;
    }
    return primaryRegionSet;
  }, [activeTask, isFullStep, primaryRegionSet, subMode]);

  const showEdgeCoords = !isFullStep || activeTask === 'color-map';

  const [targetSq, setTargetSq] = useState<Square>(() =>
    pickAdaptiveSquare(squareStats, undefined, primaryRegion.squares),
  );
  const [findFlash, setFindFlash] = useState<Record<string, 'correct' | 'wrong'>>({});
  const [colorEcho, setColorEcho] = useState<{ sq: Square; color: 'light' | 'dark' } | null>(null);
  const [colorFeedback, setColorFeedback] = useState<{
    ok: boolean;
    square: Square;
    explanation: string;
    anchorSquares: Square[];
  } | null>(null);

  // Paint mode state
  const [paintedDark, setPaintedDark] = useState<Set<string>>(() => new Set());
  const [paintMissSq, setPaintMissSq] = useState<Square | null>(null);
  const [paintMistakes, setPaintMistakes] = useState(0);

  const startedAtRef = useRef(Date.now());
  const promptAtRef = useRef(Date.now());
  const statsRef = useRef(squareStats);
  statsRef.current = squareStats;

  const speakSq = useCallback(
    (sq: Square) => {
      if (settings.audioEnabled) {
        void soundEngine.speakSquare(sq, settings.speechRate);
      }
    },
    [settings.audioEnabled, settings.speechRate],
  );

  const pickNextFor = useCallback(
    (nextIdx: number, modeVal: SubMode, prevSq?: string) => {
      const pool =
        isFullStep &&
        (modeVal === 'find' ||
          modeVal === 'fading' ||
          (modeVal === 'guided' && nextIdx >= PHASE1_COUNT))
          ? ALL_SQUARES
          : primaryRegion.squares;
      const sq = pickAdaptiveSquare(statsRef.current, prevSq, pool);
      const nextOrient: Color =
        isFullStep && (modeVal === 'find' || (modeVal === 'guided' && nextIdx >= PHASE1_COUNT))
          ? perspective === 'random'
            ? Math.random() < 0.5
              ? 'w'
              : 'b'
            : perspective
          : 'w';
      setOrientation(nextOrient);
      setTargetSq(sq);
      setFindFlash({});
      setColorFeedback(null);
      promptAtRef.current = Date.now();
      speakSq(sq);
    },
    [isFullStep, perspective, primaryRegion.squares, speakSq],
  );

  const resetSession = useCallback(
    (nextMode: SubMode = subMode) => {
      void soundEngine.preload();
      setSubMode(nextMode);
      setSummary(null);
      setIndex(0);
      setCorrect(0);
      setStreak(0);
      setTotalMs(0);
      setMistakes([]);
      setFindFlash({});
      setColorEcho(null);
      setColorFeedback(null);
      setPaintedDark(new Set());
      setPaintMissSq(null);
      setPaintMistakes(0);
      startedAtRef.current = Date.now();
      promptAtRef.current = Date.now();
      if (nextMode !== 'paint') {
        pickNextFor(0, nextMode);
      }
    },
    [pickNextFor, subMode],
  );

  useEffect(() => {
    resetSession('guided');
    return () => soundEngine.stopSpeech();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillId]);

  const finishSession = useCallback(
    (attempts: number, right: number, msSum: number, notes: string[]) => {
      const rec: SessionRecord = {
        id: crypto.randomUUID(),
        drillId,
        stage: 1,
        startedAt: startedAtRef.current,
        completedAt: Date.now(),
        durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
        attempts: Math.max(1, attempts),
        correct: right,
        accuracy: right / Math.max(1, attempts),
        avgResponseMs: Math.round(msSum / Math.max(1, attempts)),
        mistakeNotes: notes,
      };
      setSummary(rec);
      onComplete(rec);
    },
    [drillId, onComplete],
  );

  const handleFindClick = (sq: Square) => {
    if (summary || activeTask !== 'find' || Object.keys(findFlash).length > 0) return;
    const elapsed = Date.now() - promptAtRef.current;
    const isRight = sq === targetSq;
    onRecordSquare(targetSq, isRight, elapsed);
    if (settings.soundEffectsEnabled) soundEngine.playChime(isRight ? 'correct' : 'wrong');

    const nextCorrect = correct + (isRight ? 1 : 0);
    const nextMs = totalMs + elapsed;
    const nextIdx = index + 1;
    const nextMistakes = isRight ? mistakes : [...mistakes, `Target ${targetSq}: tapped ${sq}`];

    setCorrect(nextCorrect);
    setTotalMs(nextMs);
    setMistakes(nextMistakes);
    setColorEcho({ sq: targetSq, color: getSquareColor(targetSq) });
    setFindFlash(isRight ? { [sq]: 'correct' } : { [sq]: 'wrong', [targetSq]: 'correct' });

    window.setTimeout(() => {
      if (nextIdx >= totalPrompts) {
        finishSession(totalPrompts, nextCorrect, nextMs, nextMistakes);
      } else {
        setIndex(nextIdx);
        pickNextFor(nextIdx, subMode, targetSq);
      }
    }, isRight ? 380 : 760);
  };

  const submitColorAnswer = useCallback(
    (choseLight: boolean) => {
      if (summary || activeTask !== 'color-map' || colorFeedback) return;
      const elapsed = Date.now() - promptAtRef.current;
      const anchor = getSquareVisualAnchor(targetSq);
      const ok = choseLight === (anchor.color === 'light');
      onRecordSquare(targetSq, ok, elapsed);
      if (settings.soundEffectsEnabled) soundEngine.playChime(ok ? 'correct' : 'wrong');

      const nextCorrect = correct + (ok ? 1 : 0);
      const nextStreak = ok ? streak + 1 : 0;
      const nextMs = totalMs + elapsed;
      const nextIdx = index + 1;
      const nextMistakes = ok ? mistakes : [...mistakes, anchor.explanation];

      setCorrect(nextCorrect);
      setStreak(nextStreak);
      setTotalMs(nextMs);
      setMistakes(nextMistakes);
      setColorFeedback({
        ok,
        square: targetSq,
        explanation: anchor.explanation,
        anchorSquares: anchor.anchorSquares,
      });

      window.setTimeout(() => {
        if (nextIdx >= totalPrompts) {
          finishSession(totalPrompts, nextCorrect, nextMs, nextMistakes);
        } else {
          setIndex(nextIdx);
          pickNextFor(nextIdx, subMode, targetSq);
        }
      }, ok ? 950 : 1650);
    },
    [
      activeTask,
      colorFeedback,
      correct,
      finishSession,
      index,
      mistakes,
      onRecordSquare,
      pickNextFor,
      settings.soundEffectsEnabled,
      streak,
      subMode,
      summary,
      targetSq,
      totalMs,
      totalPrompts,
    ],
  );

  const handlePaintClick = (sq: Square) => {
    if (summary || activeTask !== 'paint') return;
    if (!primaryRegionSet.has(sq) || paintedDark.has(sq)) return;

    const isDark = getSquareColor(sq) === 'dark';
    const elapsed = Date.now() - promptAtRef.current;
    onRecordSquare(sq, isDark, Math.min(3000, elapsed));

    if (isDark) {
      speakSq(sq);
      if (settings.soundEffectsEnabled) soundEngine.playChime('correct');
      const next = new Set(paintedDark);
      next.add(sq);
      setPaintedDark(next);
      setPaintMissSq(null);
      promptAtRef.current = Date.now();

      if (next.size >= darkTargets.length) {
        const totalTries = darkTargets.length + paintMistakes;
        window.setTimeout(() => {
          finishSession(
            totalTries,
            darkTargets.length,
            Date.now() - startedAtRef.current,
            paintMistakes > 0 ? [`${paintMistakes} light square tap(s) while painting`] : [],
          );
        }, 550);
      }
    } else {
      if (settings.soundEffectsEnabled) soundEngine.playChime('wrong');
      setPaintMissSq(sq);
      setPaintMistakes((m) => m + 1);
      window.setTimeout(() => setPaintMissSq(null), 850);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (summary || activeTask !== 'color-map' || colorFeedback) return;
      const k = e.key.toLowerCase();
      if (k === 'd' || k === 'arrowleft') submitColorAnswer(false);
      if (k === 'l' || k === 'arrowright') submitColorAnswer(true);
      if (k === 'r') speakSq(targetSq);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTask, colorFeedback, speakSq, submitColorAnswer, summary, targetSq]);

  const handleVoice = useCallback(
    (raw: string) => {
      if (activeTask !== 'color-map') return;
      const parsed = parseSpokenBinary(raw, 'color');
      if (parsed !== null) submitColorAnswer(parsed);
    },
    [activeTask, submitColorAnswer],
  );

  const gridOpacity =
    subMode === 'fading' ? Math.max(0.08, 0.72 - streak * 0.085) : 1;

  const revealedColorSquares = useMemo(() => {
    const set = new Set<string>();
    if (activeTask === 'paint') {
      for (const s of paintedDark) set.add(s);
      if (paintMissSq) set.add(paintMissSq);
      return set;
    }
    if (activeTask === 'color-map' && colorFeedback) {
      if (subMode !== 'fading') {
        for (const s of activePool) set.add(s);
      } else {
        set.add(colorFeedback.square);
        for (const a of colorFeedback.anchorSquares) set.add(a);
      }
    }
    return set;
  }, [activePool, activeTask, colorFeedback, paintMissSq, paintedDark, subMode]);

  const boardHighlights = useMemo(() => {
    if (activeTask === 'find') return findFlash;
    const map: Record<string, 'prompt' | 'anchor' | 'correct' | 'wrong'> = {};
    if (activeTask === 'paint') {
      for (const a of primaryRegion.anchorSquares) map[a] = 'anchor';
      if (paintMissSq) map[paintMissSq] = 'wrong';
      return map;
    }
    if (!colorFeedback && subMode !== 'fading') {
      for (const a of primaryRegion.anchorSquares) map[a] = 'anchor';
    }
    if (colorFeedback) {
      map[colorFeedback.square] = colorFeedback.ok ? 'correct' : 'wrong';
    } else {
      map[targetSq] = 'prompt';
    }
    return map;
  }, [
    activeTask,
    colorFeedback,
    findFlash,
    paintMissSq,
    primaryRegion.anchorSquares,
    subMode,
    targetSq,
  ]);

  const modeTabs: Array<[SubMode, string]> = isFullStep
    ? [
        ['guided', 'Guided'],
        ['color-map', 'a5–h8 Color'],
        ['find', 'Full 64 (No Labels)'],
        ['fading', 'Fading Grid'],
      ]
    : [
        ['guided', 'Find → Color'],
        ['find', 'Find Only'],
        ['color-map', 'Color Map'],
        ['paint', 'Paint Dark'],
      ];

  const phaseLabel =
    activeTask === 'paint'
      ? `Paint ${primaryRegion.rangeLabel} · ${paintedDark.size}/${darkTargets.length}`
      : activeTask === 'find'
        ? `Find square · ${index + 1}/${totalPrompts}`
        : `Color map · ${index + 1}/${totalPrompts}`;

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-[var(--surface-canvas)]">
      <DrillHeader
        title={def.title}
        subtitle={!summary ? `Step ${def.stepCode} · ${phaseLabel}` : `Step ${def.stepCode}`}
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <div className="flex-1 overflow-y-auto">
          <SessionSummary
            drillId={drillId}
            record={summary}
            onRepeat={() => resetSession(subMode)}
            onDone={onBack}
            onNextStep={onNextStep}
          />
        </div>
      ) : (
        <div className="flex-1 min-h-0 max-w-4xl mx-auto w-full px-3 py-2 flex flex-col gap-2">
          {/* Single-line compact mode strip */}
          <div className="shrink-0 flex items-center justify-between gap-2 overflow-x-auto">
            <div className="flex items-center gap-1 shrink-0">
              {modeTabs.map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => resetSession(m)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    subMode === m
                      ? 'bg-[var(--accent-ring)] text-white'
                      : 'bg-[var(--surface-panel)] border border-[var(--border-subtle)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {isFullStep && activeTask === 'find' && (
              <div className="flex items-center gap-1 shrink-0">
                {(
                  [
                    ['w', 'W'],
                    ['b', 'B'],
                    ['random', 'Mix'],
                  ] as const
                ).map(([p, label]) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setPerspective(p);
                      setOrientation(p === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : p);
                    }}
                    className={`px-2 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      perspective === p
                        ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                        : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Core Zero-Scroll Play Stage */}
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row items-center justify-center gap-2.5 lg:gap-6">
            <ChessBoard
              wireframe={activeTask !== 'find'}
              gridOpacity={gridOpacity}
              activeRegion={activeRegionOverlay}
              revealedColorSquares={activeTask === 'find' ? null : revealedColorSquares}
              orientation={activeTask === 'find' ? orientation : 'w'}
              showCoordinates={showEdgeCoords}
              highlightSquares={boardHighlights}
              onSquareClick={
                activeTask === 'find'
                  ? handleFindClick
                  : activeTask === 'paint'
                    ? handlePaintClick
                    : undefined
              }
              interactive={activeTask === 'find' || activeTask === 'paint'}
              className={
                activeTask === 'color-map'
                  ? 'w-[min(92vw,44dvh,380px)] lg:w-[min(50vw,calc(100dvh-120px),490px)]'
                  : 'w-[min(92vw,54dvh,430px)] lg:w-[min(50vw,calc(100dvh-120px),500px)]'
              }
            />

            {/* Right / Bottom Action Dock */}
            <div className="w-full max-w-[430px] lg:w-80 flex flex-col gap-2 shrink-0">
              {activeTask === 'paint' ? (
                <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--ink-primary)]">
                      Tap all {darkTargets.length} dark squares in {primaryRegion.rangeLabel}
                    </div>
                    <div className="text-[11px] text-[var(--ink-secondary)]">
                      {paintMissSq
                        ? `${paintMissSq} is light — try the alternating squares.`
                        : `Start dark at ${primaryRegion.anchorSquares.join(', ')}.`}
                    </div>
                  </div>
                  <div className="font-notation text-lg font-bold text-[var(--accent-ring)] shrink-0">
                    {paintedDark.size}/{darkTargets.length}
                  </div>
                </div>
              ) : activeTask === 'find' ? (
                <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-xl px-4 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="font-notation text-3xl sm:text-4xl font-bold text-[var(--ink-primary)] leading-none">
                      {targetSq}
                    </div>
                    <div>
                      <div className="text-xs font-medium text-[var(--ink-secondary)]">
                        Tap on board ({isFullStep ? 'no labels' : primaryRegion.rangeLabel})
                      </div>
                      {colorEcho ? (
                        <div className="text-[11px] text-[var(--ink-muted)] flex items-center gap-1.5 mt-0.5">
                          <span
                            className="w-2.5 h-2.5 rounded-xs border border-black/25 inline-block"
                            style={{
                              backgroundColor:
                                colorEcho.color === 'light' ? 'var(--sq-light)' : 'var(--sq-dark)',
                            }}
                          />
                          <span>
                            {colorEcho.sq} is <strong>{colorEcho.color}</strong>
                          </span>
                        </div>
                      ) : (
                        <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                          Score {correct}/{index}
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakSq(targetSq)}
                    aria-label="Speak square again"
                    className="p-2 rounded-lg bg-[var(--surface-subtle)] text-[var(--ink-primary)] cursor-pointer shrink-0"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <>
                  {/* Fixed-height Color Map prompt + inline feedback (zero layout shift on tap) */}
                  <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="font-notation text-3xl sm:text-4xl font-bold text-[var(--ink-primary)] leading-none">
                          {targetSq}
                        </span>
                        <div className="text-xs text-[var(--ink-secondary)] leading-tight">
                          <div className="font-medium text-[var(--ink-primary)]">Dark or Light?</div>
                          <div className="text-[11px] text-[var(--ink-muted)]">
                            {subMode === 'fading'
                              ? `Grid ${Math.round(gridOpacity * 100)}%`
                              : `Anchor: ${primaryRegion.anchorSquares.join(', ')} dark`}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                          {correct}/{index}
                        </span>
                        <button
                          type="button"
                          onClick={() => speakSq(targetSq)}
                          aria-label="Repeat square"
                          className="p-1.5 rounded-lg bg-[var(--surface-subtle)] text-[var(--ink-primary)] cursor-pointer"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="h-9 flex items-center">
                      {colorFeedback ? (
                        <div
                          className={`w-full rounded-lg px-2.5 py-1 text-[11px] font-medium leading-tight line-clamp-2 ${
                            colorFeedback.ok
                              ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                              : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                          }`}
                        >
                          <strong>{colorFeedback.ok ? 'Correct — ' : 'Missed — '}</strong>
                          {colorFeedback.explanation}
                        </div>
                      ) : (
                        <span className="text-[11px] text-[var(--ink-muted)]">
                          Amber outline marks the square; color reveals after you answer.
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Dark / Light Action Buttons */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={Boolean(colorFeedback)}
                      onClick={() => submitColorAnswer(false)}
                      className="py-3 rounded-xl font-semibold text-sm sm:text-base border bg-[#1F2D26] text-[#F1F5F2] border-[#1F2D26] hover:bg-[#293B32] cursor-pointer transition-colors"
                    >
                      Dark
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(colorFeedback)}
                      onClick={() => submitColorAnswer(true)}
                      className="py-3 rounded-xl font-semibold text-sm sm:text-base border bg-[#E7E3D5] text-[#141C18] border-[#C9C3B0] hover:bg-[#DDD8C7] cursor-pointer transition-colors"
                    >
                      Light
                    </button>
                  </div>

                  <VoiceControl
                    compact
                    onTranscript={handleVoice}
                    hint='Say "Dark" or "Light" (D / L)'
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
