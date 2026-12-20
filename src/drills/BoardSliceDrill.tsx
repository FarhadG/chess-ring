import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { RotateCcw } from 'lucide-react';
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
import {
  generatePathTraceTask,
  pickAdaptiveSquare,
  type PathTraceTask,
} from '../engine/drillGenerators';
import { parseSpokenBinary } from '../engine/voiceParser';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { DrillStage } from '../components/DrillStage';
import { ProgressionControl } from '../components/ProgressionControl';
import { SessionSummary } from '../components/SessionSummary';
import { OrientationChip, SideSwitcher } from '../components/SideSwitcher';
import { VoiceControl } from '../components/VoiceControl';

type SliceDrillId = 'q1-board' | 'q2-board' | 'q3-board' | 'q4-board' | 'full-board';
type SubMode = 'guided' | 'trace' | 'ghost' | 'blank' | 'paint';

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

const QUAD_GUIDED_TOTAL = 15; // 6 wireframe trace -> 5 almost-blank trace -> 4 blank validation
const QUAD_SINGLE_TOTAL = 12;
const FULL_GUIDED_TOTAL = 18; // 6 White no-labels -> 6 Black no-labels -> 6 almost-blank both sides
const FULL_SINGLE_TOTAL = 14;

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
    drillId === 'q1-board'
      ? 'q1'
      : drillId === 'q2-board'
        ? 'q2'
        : drillId === 'q3-board'
          ? 'q3'
          : drillId === 'q4-board'
            ? 'q4'
            : 'full';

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
  const [totalMs, setTotalMs] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  const totalPrompts = isFullStep
    ? subMode === 'guided'
      ? FULL_GUIDED_TOTAL
      : subMode === 'trace'
        ? QUAD_SINGLE_TOTAL
        : FULL_SINGLE_TOTAL
    : subMode === 'guided'
      ? QUAD_GUIDED_TOTAL
      : QUAD_SINGLE_TOTAL;

  // Determine exact phase cleanly without changing panel mount structure across color phases
  const activeTask:
    | 'find'
    | 'find-blank'
    | 'trace-wireframe'
    | 'trace-ghost'
    | 'blank-check'
    | 'paint' = useMemo(() => {
    if (isFullStep) {
      if (subMode === 'trace') return index < 6 ? 'trace-wireframe' : 'trace-ghost';
      if (subMode === 'blank') return 'find-blank';
      return index < 12 ? 'find' : 'find-blank';
    }
    if (subMode === 'paint') return 'paint';
    if (subMode === 'trace') return 'trace-wireframe';
    if (subMode === 'ghost') return 'trace-ghost';
    if (subMode === 'blank') return 'blank-check';
    // Auto quadrant ramp: 0..5 wireframe trace -> 6..10 almost-blank trace -> 11..14 pure blank check
    if (index < 6) return 'trace-wireframe';
    if (index < 11) return 'trace-ghost';
    return 'blank-check';
  }, [index, isFullStep, subMode]);

  const isFindFamily = activeTask === 'find' || activeTask === 'find-blank';
  const isTraceFamily = activeTask === 'trace-wireframe' || activeTask === 'trace-ghost';

  const activeRegionOverlay: Set<string> | null = useMemo(() => {
    if (isFullStep) return null;
    return primaryRegionSet;
  }, [isFullStep, primaryRegionSet]);

  const [targetSq, setTargetSq] = useState<Square>(() =>
    pickAdaptiveSquare(squareStats, undefined, primaryRegion.squares),
  );
  const [traceTask, setTraceTask] = useState<PathTraceTask>(() =>
    generatePathTraceTask(primaryRegionId),
  );
  const [traceVisibleCount, setTraceVisibleCount] = useState(1);
  const [mappedCount, setMappedCount] = useState(0);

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
  const traceDoneAtRef = useRef<number | null>(null);
  const silentTimersRef = useRef<number[]>([]);
  const visitedTraceRef = useRef<Set<string>>(new Set());
  const statsRef = useRef(squareStats);
  statsRef.current = squareStats;

  const clearSilentTimers = useCallback(() => {
    for (const id of silentTimersRef.current) window.clearTimeout(id);
    silentTimersRef.current = [];
  }, []);

  const speakSq = useCallback(
    (sq: Square) => {
      if (settings.audioEnabled) {
        void soundEngine.speakSquare(sq, settings.speechRate);
      }
    },
    [settings.audioEnabled, settings.speechRate],
  );

  const playTraceTask = useCallback(
    (task: PathTraceTask) => {
      clearSilentTimers();
      traceDoneAtRef.current = null;
      setTraceVisibleCount(1);

      if (settings.audioEnabled) {
        void soundEngine
          .speakSquareSequence(task.steps, settings.speechRate, (stepIdx) => {
            setTraceVisibleCount(stepIdx + 1);
          })
          .then(() => {
            setTraceVisibleCount(task.steps.length);
            traceDoneAtRef.current = Date.now();
          });
      } else {
        task.steps.forEach((_, stepIdx) => {
          const id = window.setTimeout(() => {
            setTraceVisibleCount(stepIdx + 1);
            if (stepIdx === task.steps.length - 1) {
              traceDoneAtRef.current = Date.now();
            }
          }, stepIdx * 340);
          silentTimersRef.current.push(id);
        });
      }
    },
    [clearSilentTimers, settings.audioEnabled, settings.speechRate],
  );

  const resolveTaskFor = useCallback(
    (nextIdx: number, modeVal: SubMode): typeof activeTask => {
      if (isFullStep) {
        if (modeVal === 'trace') return nextIdx < 6 ? 'trace-wireframe' : 'trace-ghost';
        if (modeVal === 'blank') return 'find-blank';
        return nextIdx < 12 ? 'find' : 'find-blank';
      }
      if (modeVal === 'paint') return 'paint';
      if (modeVal === 'trace') return 'trace-wireframe';
      if (modeVal === 'ghost') return 'trace-ghost';
      if (modeVal === 'blank') return 'blank-check';
      if (nextIdx < 6) return 'trace-wireframe';
      if (nextIdx < 11) return 'trace-ghost';
      return 'blank-check';
    },
    [isFullStep],
  );

  const pickNextFor = useCallback(
    (nextIdx: number, modeVal: SubMode, prevSq?: Square, perspOverride?: PerspectiveMode) => {
      const pMode = perspOverride ?? perspective;
      const nextTask = resolveTaskFor(nextIdx, modeVal);

      let nextOrient: Color = 'w';
      if (isFullStep) {
        if (pMode === 'w' || pMode === 'b') {
          nextOrient = pMode;
        } else if (modeVal === 'guided') {
          if (nextIdx < 6) nextOrient = 'w';
          else if (nextIdx < 12) nextOrient = 'b';
          else nextOrient = nextIdx % 2 === 0 ? 'w' : 'b';
        } else {
          nextOrient = Math.random() < 0.5 ? 'w' : 'b';
        }
      }

      setOrientation(nextOrient);
      setFindFlash({});
      setColorFeedback(null);
      promptAtRef.current = Date.now();

      if (nextTask === 'trace-wireframe' || nextTask === 'trace-ghost') {
        const nextTrace = generatePathTraceTask(
          primaryRegionId,
          visitedTraceRef.current,
          prevSq,
          3,
        );
        for (const s of nextTrace.steps) visitedTraceRef.current.add(s);
        setMappedCount(visitedTraceRef.current.size);
        setTraceTask(nextTrace);
        setTargetSq(nextTrace.target);
        playTraceTask(nextTrace);
      } else {
        clearSilentTimers();
        const pool = isFullStep ? ALL_SQUARES : primaryRegion.squares;
        const sq = pickAdaptiveSquare(statsRef.current, prevSq, pool);
        setTargetSq(sq);
        traceDoneAtRef.current = Date.now();
        speakSq(sq);
      }
    },
    [
      clearSilentTimers,
      isFullStep,
      perspective,
      playTraceTask,
      primaryRegion.squares,
      primaryRegionId,
      resolveTaskFor,
      speakSq,
    ],
  );

  const resetSession = useCallback(
    (nextMode: SubMode = subMode, nextPersp?: PerspectiveMode) => {
      const pMode = nextPersp ?? (isFullStep ? perspective : 'w');
      void soundEngine.preload();
      soundEngine.stopSpeech();
      clearSilentTimers();
      visitedTraceRef.current = new Set();
      setMappedCount(0);
      setSubMode(nextMode);
      if (nextPersp) setPerspective(nextPersp);
      setSummary(null);
      setIndex(0);
      setCorrect(0);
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
    [clearSilentTimers, isFullStep, perspective, pickNextFor, subMode],
  );

  useEffect(() => {
    const defaultPersp: PerspectiveMode = isFullStep ? 'random' : 'w';
    setPerspective(defaultPersp);
    resetSession('guided', defaultPersp);
    return () => {
      clearSilentTimers();
      soundEngine.stopSpeech();
    };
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
    if (summary || !isFindFamily || Object.keys(findFlash).length > 0) return;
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
      if (summary || isFindFamily || activeTask === 'paint' || colorFeedback) return;
      soundEngine.stopSpeech();
      clearSilentTimers();

      const now = Date.now();
      const elapsed = isTraceFamily
        ? traceDoneAtRef.current !== null
          ? Math.max(250, now - traceDoneAtRef.current)
          : Math.min(900, Math.max(300, now - promptAtRef.current))
        : now - promptAtRef.current;

      const sq = isTraceFamily ? traceTask.target : targetSq;
      const expectedLight = getSquareColor(sq) === 'light';
      const ok = choseLight === expectedLight;
      onRecordSquare(sq, ok, elapsed);
      if (settings.soundEffectsEnabled) soundEngine.playChime(ok ? 'correct' : 'wrong');

      const nextCorrect = correct + (ok ? 1 : 0);
      const nextMs = totalMs + elapsed;
      const nextIdx = index + 1;
      const anchor = getSquareVisualAnchor(sq);
      const explanation = isTraceFamily ? traceTask.colorTrailText : anchor.explanation;
      const nextMistakes = ok ? mistakes : [...mistakes, explanation];

      setTraceVisibleCount(traceTask.steps.length);
      setCorrect(nextCorrect);
      setTotalMs(nextMs);
      setMistakes(nextMistakes);
      setColorFeedback({
        ok,
        square: sq,
        explanation,
        anchorSquares: isTraceFamily ? traceTask.steps : anchor.anchorSquares,
      });

      window.setTimeout(() => {
        if (nextIdx >= totalPrompts) {
          finishSession(totalPrompts, nextCorrect, nextMs, nextMistakes);
        } else {
          setIndex(nextIdx);
          pickNextFor(nextIdx, subMode, sq);
        }
      }, ok ? 1050 : 1750);
    },
    [
      activeTask,
      clearSilentTimers,
      colorFeedback,
      correct,
      finishSession,
      index,
      isFindFamily,
      isTraceFamily,
      mistakes,
      onRecordSquare,
      pickNextFor,
      settings.soundEffectsEnabled,
      subMode,
      summary,
      targetSq,
      totalMs,
      totalPrompts,
      traceTask,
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
      if (summary || isFindFamily || activeTask === 'paint' || colorFeedback) return;
      const k = e.key.toLowerCase();
      if (k === 'd' || k === 'arrowleft') submitColorAnswer(false);
      if (k === 'l' || k === 'arrowright') submitColorAnswer(true);
      if (k === 'r') {
        if (isTraceFamily) playTraceTask(traceTask);
        else speakSq(targetSq);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    activeTask,
    colorFeedback,
    isFindFamily,
    isTraceFamily,
    playTraceTask,
    speakSq,
    submitColorAnswer,
    summary,
    targetSq,
    traceTask,
  ]);

  const handleVoice = useCallback(
    (raw: string) => {
      if (isFindFamily || activeTask === 'paint') return;
      const parsed = parseSpokenBinary(raw, 'color');
      if (parsed !== null) submitColorAnswer(parsed);
    },
    [activeTask, isFindFamily, submitColorAnswer],
  );

  const revealedColorSquares = useMemo(() => {
    if (activeTask === 'find') return null;
    if (activeTask === 'find-blank') {
      const keys = Object.keys(findFlash);
      return keys.length > 0 ? new Set<string>(keys) : new Set<string>();
    }
    const set = new Set<string>();
    if (activeTask === 'paint') {
      for (const s of paintedDark) set.add(s);
      if (paintMissSq) set.add(paintMissSq);
      return set;
    }
    if (activeTask === 'trace-wireframe') {
      // Reveal starting launching tile so visual color starts from sight, not parity math
      set.add(traceTask.start);
      if (colorFeedback) {
        for (const s of primaryRegion.squares) set.add(s);
      }
      return set;
    }
    if (activeTask === 'trace-ghost') {
      if (colorFeedback) {
        for (const s of traceTask.steps) set.add(s);
        if (!isFullStep) {
          for (const s of primaryRegion.squares) set.add(s);
        }
      }
      return set;
    }
    if (activeTask === 'blank-check' && colorFeedback) {
      for (const s of primaryRegion.squares) set.add(s);
      return set;
    }
    return set;
  }, [
    activeTask,
    colorFeedback,
    findFlash,
    isFullStep,
    paintMissSq,
    paintedDark,
    primaryRegion.squares,
    traceTask,
  ]);

  const boardHighlights = useMemo(() => {
    if (isFindFamily) return findFlash;
    const map: Record<string, 'prompt' | 'anchor' | 'correct' | 'wrong'> = {};
    if (activeTask === 'paint') {
      for (const a of primaryRegion.anchorSquares) map[a] = 'anchor';
      if (paintMissSq) map[paintMissSq] = 'wrong';
      return map;
    }
    if (colorFeedback) {
      map[colorFeedback.square] = colorFeedback.ok ? 'correct' : 'wrong';
    } else if (isTraceFamily) {
      if (traceVisibleCount >= traceTask.steps.length) {
        map[traceTask.target] = 'prompt';
      }
    } else if (activeTask === 'blank-check') {
      for (const a of primaryRegion.anchorSquares) map[a] = 'anchor';
    }
    return map;
  }, [
    activeTask,
    colorFeedback,
    findFlash,
    isFindFamily,
    isTraceFamily,
    paintMissSq,
    primaryRegion.anchorSquares,
    traceTask,
    traceVisibleCount,
  ]);

  const quadActiveStage: 'trace' | 'ghost' | 'blank' =
    activeTask === 'trace-wireframe'
      ? 'trace'
      : activeTask === 'trace-ghost'
        ? 'ghost'
        : 'blank';

  const fullActiveStage: 'w' | 'b' | 'blank' =
    activeTask === 'find-blank' ? 'blank' : orientation === 'b' ? 'b' : 'w';

  const phaseLabel =
    activeTask === 'paint'
      ? `Paint ${primaryRegion.rangeLabel} · ${paintedDark.size}/${darkTargets.length}`
      : activeTask === 'find'
        ? `${orientation === 'b' ? 'Black view' : 'White view'} · ${index + 1}/${totalPrompts}`
        : activeTask === 'find-blank'
          ? `Almost-blank · ${index + 1}/${totalPrompts}`
          : activeTask === 'trace-wireframe'
            ? `Wireframe trace · ${index + 1}/${totalPrompts}`
            : activeTask === 'trace-ghost'
              ? `Almost-blank trace · ${index + 1}/${totalPrompts}`
              : `Blank check · ${index + 1}/${totalPrompts}`;

  const progressRatio =
    activeTask === 'paint'
      ? paintedDark.size / Math.max(1, darkTargets.length)
      : index / Math.max(1, totalPrompts);

  const showHiddenBoard = activeTask === 'blank-check' && !colorFeedback;
  const boardWireframe =
    activeTask === 'find-blank' ||
    activeTask === 'trace-wireframe' ||
    activeTask === 'trace-ghost' ||
    activeTask === 'paint';
  const boardGridOpacity =
    activeTask === 'find-blank' || activeTask === 'trace-ghost' ? 0.18 : 1;
  const showCoords = activeTask === 'trace-wireframe' || activeTask === 'paint' || activeTask === 'blank-check';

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
            isFullStep ? (
              <>
                <ProgressionControl
                  isAuto={subMode === 'guided' && perspective === 'random'}
                  activeStageId={fullActiveStage}
                  stages={[
                    { id: 'w', label: 'White View', description: 'Full 64 label-free as White' },
                    { id: 'b', label: 'Black View', description: 'Flipped 180° (h8 bottom-left)' },
                    { id: 'blank', label: 'Blank Grid', description: 'Almost-blank board both sides' },
                  ]}
                  onSelectAuto={() => resetSession('guided', 'random')}
                  onSelectStage={(stageId) => {
                    if (stageId === 'blank') resetSession('blank', perspective);
                    else resetSession('guided', stageId);
                  }}
                  extraMode={{
                    id: 'trace',
                    label: 'Path Trace 64',
                    description: 'Overlapping full-board color traces',
                    active: subMode === 'trace',
                    onClick: () => resetSession('trace', perspective),
                  }}
                />
                <SideSwitcher
                  value={perspective}
                  onChange={(p) => resetSession(subMode, p)}
                />
              </>
            ) : (
              <ProgressionControl
                isAuto={subMode === 'guided'}
                activeStageId={quadActiveStage}
                stages={[
                  { id: 'trace', label: 'Wireframe Trace', description: 'Anchor color + SVG path trail' },
                  { id: 'ghost', label: 'Almost-Blank Trace', description: 'Faded grid, trace from memory' },
                  { id: 'blank', label: 'Blank Check', description: 'Hidden board confirmation' },
                ]}
                onSelectAuto={() => resetSession('guided')}
                onSelectStage={(stageId) => resetSession(stageId)}
                extraMode={{
                  id: 'paint',
                  label: 'Paint Dark',
                  description: `Tap all ${darkTargets.length} dark squares`,
                  active: subMode === 'paint',
                  onClick: () => resetSession('paint'),
                }}
              />
            )
          }
          board={
            <ChessBoard
              hiddenSurface={showHiddenBoard}
              hiddenLabel={`Picture ${primaryRegion.rangeLabel} — call ${targetSq}`}
              wireframe={boardWireframe}
              gridOpacity={boardGridOpacity}
              activeRegion={activeRegionOverlay}
              revealedColorSquares={revealedColorSquares}
              tracePath={isTraceFamily ? traceTask.steps : null}
              traceVisibleCount={traceVisibleCount}
              orientation={orientation}
              showCoordinates={showCoords}
              highlightSquares={boardHighlights}
              onSquareClick={
                isFindFamily
                  ? handleFindClick
                  : activeTask === 'paint'
                    ? handlePaintClick
                    : undefined
              }
              interactive={isFindFamily || activeTask === 'paint'}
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
            ) : isFindFamily ? (
              <div className="surface-card rounded-2xl px-4 py-3 space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="font-notation text-3xl sm:text-4xl xl:text-5xl font-bold text-[var(--ink-primary)] leading-none">
                      {targetSq}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-semibold text-[var(--ink-primary)]">
                          {activeTask === 'find-blank'
                            ? 'Tap square (almost-blank grid)'
                            : 'Tap square (no labels)'}
                        </span>
                        <OrientationChip orientation={orientation} compact />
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
                    aria-label="Replay square audio"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--surface-well)] text-[var(--ink-primary)] text-xs font-semibold cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Replay</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="surface-card rounded-2xl px-3.5 py-2.5 xl:p-4 space-y-1.5 xl:space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] xl:text-xs font-semibold text-[var(--ink-primary)]">
                          {activeTask === 'trace-wireframe'
                            ? 'Trace path — landing color?'
                            : activeTask === 'trace-ghost'
                              ? 'Almost-blank trace — landing color?'
                              : 'Blank check — Dark or Light?'}
                        </span>
                        {isFullStep && <OrientationChip orientation={orientation} compact />}
                        {isTraceFamily && (
                          <span className="font-notation text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[var(--ink-secondary)]">
                            {traceTask.overlapSquare
                              ? `Overlaps ${traceTask.overlapSquare} · ${mappedCount}/${primaryRegion.squares.length}`
                              : `Anchor ${traceTask.start} dark`}
                          </span>
                        )}
                      </div>

                      {isTraceFamily ? (
                        <div className="flex items-center gap-1 flex-wrap mt-1.5">
                          {traceTask.steps.map((sq, sIdx) => {
                            const isTarget = sIdx === traceTask.steps.length - 1;
                            const isLit = sIdx < traceVisibleCount;
                            const isCurrent = sIdx === traceVisibleCount - 1;
                            return (
                              <div key={`${sq}-${sIdx}`} className="flex items-center gap-1">
                                <span
                                  className={`font-notation text-sm sm:text-base xl:text-lg font-bold px-2 py-0.5 rounded-lg border transition-colors ${
                                    isTarget
                                      ? isLit
                                        ? 'bg-[var(--accent-amber-soft)] text-[var(--ink-primary)] border-[#D97706]'
                                        : 'bg-[var(--surface-subtle)] text-[var(--ink-muted)] border-[var(--border-subtle)]'
                                      : isCurrent
                                        ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] border-[var(--accent-ring)]'
                                        : isLit
                                          ? 'bg-[var(--surface-subtle)] text-[var(--ink-primary)] border-[var(--border-subtle)]'
                                          : 'bg-transparent text-[var(--ink-muted)] border-transparent'
                                  }`}
                                >
                                  {sq}
                                  {isTarget ? '?' : ''}
                                </span>
                                {!isTarget && (
                                  <span className="text-[11px] text-[var(--ink-muted)]">→</span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="font-notation text-3xl sm:text-4xl xl:text-5xl font-bold text-[var(--ink-primary)] leading-none mt-1">
                          {targetSq}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-notation text-xs xl:text-sm font-semibold text-[var(--ink-secondary)]">
                        {correct}/{index}
                      </span>
                      <button
                        type="button"
                        onClick={() => (isTraceFamily ? playTraceTask(traceTask) : speakSq(targetSq))}
                        aria-label="Replay prompt audio"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--surface-well)] text-[var(--ink-primary)] text-[11px] font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Replay</span>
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
                        {activeTask === 'trace-wireframe'
                          ? 'Orthogonal step flips color; diagonal keeps color.'
                          : activeTask === 'trace-ghost'
                            ? 'Grid faded — follow the trail from your mental map.'
                            : 'No board shown — answer and the board confirms in place.'}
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
                  hint='Say "Dark" or "Light" — stays on for this exercise'
                />
              </>
            )
          }
        />
      )}
    </div>
  );
}
