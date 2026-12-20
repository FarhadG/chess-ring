import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { Volume2 } from 'lucide-react';
import type {
  Color,
  DrillId,
  PerspectiveMode,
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
import { DrillStage } from '../components/DrillStage';
import { SegmentedTabs } from '../components/SegmentedTabs';
import { SessionSummary } from '../components/SessionSummary';
import { OrientationChip, SideSwitcher } from '../components/SideSwitcher';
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
  const [perspective, setPerspective] = useState<PerspectiveMode>(() =>
    isFullStep ? 'random' : 'w',
  );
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
    (nextIdx: number, modeVal: SubMode, prevSq?: string, perspOverride?: PerspectiveMode) => {
      const pMode = perspOverride ?? perspective;
      const pool =
        isFullStep &&
        (modeVal === 'find' ||
          modeVal === 'fading' ||
          (modeVal === 'guided' && nextIdx >= PHASE1_COUNT))
          ? ALL_SQUARES
          : primaryRegion.squares;
      const sq = pickAdaptiveSquare(statsRef.current, prevSq, pool);

      // Step 5: explicit W/B always flips immediately; Mix in Guided progresses a5-h8 (W) -> Full 64 (W) -> Full 64 (B)
      let nextOrient: Color = 'w';
      if (isFullStep) {
        if (pMode === 'w' || pMode === 'b') {
          nextOrient = pMode;
        } else if (modeVal === 'guided') {
          nextOrient = nextIdx >= PHASE1_COUNT + 5 ? 'b' : 'w';
        } else {
          nextOrient = Math.random() < 0.5 ? 'w' : 'b';
        }
      }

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
    (nextMode: SubMode = subMode, nextPersp?: PerspectiveMode) => {
      const pMode = nextPersp ?? (isFullStep ? perspective : 'w');
      void soundEngine.preload();
      setSubMode(nextMode);
      if (nextPersp) setPerspective(nextPersp);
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
        pickNextFor(0, nextMode, undefined, pMode);
      }
    },
    [isFullStep, perspective, pickNextFor, subMode],
  );

  useEffect(() => {
    const defaultPersp: PerspectiveMode = isFullStep ? 'random' : 'w';
    setPerspective(defaultPersp);
    resetSession('guided', defaultPersp);
    return () => soundEngine.stopSpeech();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillId]);

  const finishSession = useCallback(
    (attempts: number, right: number, msSum: number, notes: string[]) => {
      const recordedPersp: 'w' | 'b' | 'mixed' = !isFullStep
        ? 'w'
        : perspective === 'random' || subMode === 'guided'
          ? 'mixed'
          : perspective;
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
        perspective: recordedPersp,
        mistakeNotes: notes,
      };
      setSummary(rec);
      onComplete(rec);
    },
    [drillId, isFullStep, onComplete, perspective, subMode],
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
        ['color-map', 'a5–h8'],
        ['find', 'Full 64'],
        ['fading', 'Fade'],
      ]
    : [
        ['guided', 'Find → Color'],
        ['find', 'Find'],
        ['color-map', 'Color Map'],
        ['paint', 'Paint Dark'],
      ];

  const phaseLabel =
    activeTask === 'paint'
      ? `Paint ${primaryRegion.rangeLabel} · ${paintedDark.size}/${darkTargets.length}`
      : activeTask === 'find'
        ? `Find square · ${index + 1}/${totalPrompts}`
        : `Color map · ${index + 1}/${totalPrompts}`;

  const progressRatio =
    activeTask === 'paint'
      ? paintedDark.size / Math.max(1, darkTargets.length)
      : index / Math.max(1, totalPrompts);

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-[var(--surface-canvas)]">
      <DrillHeader
        title={def.title}
        subtitle={!summary ? `Step ${def.stepCode} — ${phaseLabel}` : `Step ${def.stepCode}`}
        progress={!summary ? progressRatio : undefined}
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
        <DrillStage
          topBar={
            <>
              <SegmentedTabs
                options={modeTabs.map(([id, label]) => ({ id, label }))}
                value={subMode}
                onChange={(m) => resetSession(m)}
              />

              {isFullStep && (
                <SideSwitcher
                  value={perspective}
                  onChange={(p) => resetSession(subMode, p)}
                />
              )}
            </>
          }
          board={
            <ChessBoard
              wireframe={activeTask !== 'find'}
              gridOpacity={gridOpacity}
              activeRegion={activeRegionOverlay}
              revealedColorSquares={activeTask === 'find' ? null : revealedColorSquares}
              orientation={orientation}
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
            />
          }
          panel={
            activeTask === 'paint' ? (
              <div className="surface-card rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-[var(--ink-primary)]">
                    Tap all {darkTargets.length} dark squares in {primaryRegion.rangeLabel}
                  </div>
                  <div className="text-[11px] text-[var(--ink-secondary)] mt-0.5">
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
              <div className="surface-card rounded-2xl px-4 py-3 space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="font-notation text-3xl sm:text-4xl xl:text-5xl font-bold text-[var(--ink-primary)] leading-none">
                      {targetSq}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-semibold text-[var(--ink-primary)]">
                          Tap square ({isFullStep ? 'no labels' : primaryRegion.rangeLabel})
                        </span>
                        {isFullStep && <OrientationChip orientation={orientation} compact />}
                      </div>
                      <div className="h-4 flex items-center text-[11px] text-[var(--ink-muted)] mt-0.5">
                        {colorEcho ? (
                          <span className="flex items-center gap-1.5">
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
                          </span>
                        ) : (
                          <span>Score {correct}/{index}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakSq(targetSq)}
                    aria-label="Speak square again"
                    className="w-9 h-9 rounded-full flex items-center justify-center bg-[var(--surface-subtle)] hover:bg-[var(--surface-well)] text-[var(--ink-primary)] cursor-pointer shrink-0"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="surface-card rounded-2xl px-3.5 py-2.5 xl:p-4 space-y-1.5 xl:space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-notation text-3xl sm:text-4xl xl:text-5xl font-bold text-[var(--ink-primary)] leading-none">
                        {targetSq}
                      </span>
                      <div className="text-xs xl:text-sm text-[var(--ink-secondary)] leading-tight min-w-0">
                        <div className="font-semibold text-[var(--ink-primary)] flex items-center gap-1.5">
                          <span>Dark or Light?</span>
                          {isFullStep && <OrientationChip orientation={orientation} compact />}
                        </div>
                        <div className="text-[11px] xl:text-xs text-[var(--ink-muted)] mt-0.5">
                          {subMode === 'fading'
                            ? `Grid ${Math.round(gridOpacity * 100)}%`
                            : `Anchor: ${primaryRegion.anchorSquares.join(', ')} dark`}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-notation text-xs xl:text-sm font-semibold text-[var(--ink-secondary)]">
                        {correct}/{index}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakSq(targetSq)}
                        aria-label="Repeat square"
                        className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--surface-subtle)] hover:bg-[var(--surface-well)] text-[var(--ink-primary)] cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="h-9 xl:h-11 flex items-center">
                    {colorFeedback ? (
                      <div
                        className={`w-full rounded-xl px-2.5 py-1 text-[11px] xl:text-xs font-medium leading-tight line-clamp-2 ${
                          colorFeedback.ok
                            ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                            : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                        }`}
                      >
                        <strong>{colorFeedback.ok ? 'Correct — ' : 'Missed — '}</strong>
                        {colorFeedback.explanation}
                      </div>
                    ) : (
                      <span className="text-[11px] xl:text-xs text-[var(--ink-muted)]">
                        Amber outline marks the square; color reveals after you answer.
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={Boolean(colorFeedback)}
                    onClick={() => submitColorAnswer(false)}
                    className="py-3 xl:py-4 rounded-2xl font-bold text-sm sm:text-base xl:text-lg border bg-[#58743E] text-white border-[#496133] hover:bg-[#4D6636] shadow-[0_2px_0_#3B5029] active:shadow-none cursor-pointer transition-colors flex items-center justify-center gap-2"
                  >
                    <span className="w-3.5 h-3.5 rounded-xs bg-[#769656] border border-white/45 inline-block" />
                    Dark
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(colorFeedback)}
                    onClick={() => submitColorAnswer(true)}
                    className="py-3 xl:py-4 rounded-2xl font-bold text-sm sm:text-base xl:text-lg border bg-[#EEEED2] text-[#2B3B1E] border-[#CBCBA7] hover:bg-[#E5E5C5] shadow-[0_2px_0_#BCBC98] active:shadow-none cursor-pointer transition-colors flex items-center justify-center gap-2"
                  >
                    <span className="w-3.5 h-3.5 rounded-xs bg-[#EEEED2] border border-[#769656]/70 inline-block" />
                    Light
                  </button>
                </div>

                <VoiceControl
                  compact
                  onTranscript={handleVoice}
                  hint='Say "Dark" or "Light" (D / L)'
                />
              </>
            )
          }
        />
      )}
    </div>
  );
}
