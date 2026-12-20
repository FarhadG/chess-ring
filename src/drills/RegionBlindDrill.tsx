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
  getDiagonalBetween,
  getRegionInfo,
  getSquareVisualAnchor,
  type BoardRegionId,
} from '../engine/chessHelpers';
import {
  generateBinaryGeometryQuestion,
  generateDiagonalRayTraceTask,
  generatePathTraceTask,
  type BinaryGeometryQuestion,
  type DiagonalRayTraceTask,
  type PathTraceTask,
} from '../engine/drillGenerators';
import { parseSpokenBinary } from '../engine/voiceParser';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { DrillStage } from '../components/DrillStage';
import { SegmentedTabs } from '../components/SegmentedTabs';
import { SessionSummary } from '../components/SessionSummary';
import { OrientationChip, SideSwitcher } from '../components/SideSwitcher';
import { VoiceControl } from '../components/VoiceControl';

type BlindSliceDrillId =
  | 'q1-blind'
  | 'half-blind'
  | 'q3-blind'
  | 'upper-half-blind'
  | 'full-blind';
type BlindSubMode = 'trace' | 'colors' | 'same-color' | 'diagonals' | 'ray-trace';

interface RegionBlindDrillProps {
  drillId: BlindSliceDrillId;
  settings: UserSettings;
  squareStats: Record<string, SquareStat>;
  onRecordSquare: (sq: string, correct: boolean, ms: number) => void;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
  onNextStep?: (nextId: DrillId) => void;
}

const TRACE_TOTAL = 12;
const QUICK_TOTAL = 14;

export function RegionBlindDrill({
  drillId,
  settings,
  squareStats,
  onRecordSquare,
  onComplete,
  onBack,
  onToggleAudio,
  onNextStep,
}: RegionBlindDrillProps) {
  const def = DRILLS[drillId];
  const regionId: BoardRegionId =
    drillId === 'q1-blind'
      ? 'q1'
      : drillId === 'half-blind'
        ? 'lower-half'
        : drillId === 'q3-blind'
          ? 'q3'
          : drillId === 'upper-half-blind'
            ? 'upper-half'
            : 'full';
  const region = useMemo(() => getRegionInfo(regionId), [regionId]);
  const regionSet = useMemo(
    () => (regionId === 'full' ? null : new Set<string>(region.squares)),
    [region.squares, regionId],
  );

  const isFullBlind = drillId === 'full-blind';
  const [subMode, setSubMode] = useState<BlindSubMode>('trace');
  const [perspective, setPerspective] = useState<PerspectiveMode>(() =>
    isFullBlind ? 'random' : 'w',
  );
  const [orientation, setOrientation] = useState<Color>('w');
  const [eyesClosed, setEyesClosed] = useState(false);
  const [alwaysRevealBoard, setAlwaysRevealBoard] = useState(true);

  const resolveOrient = useCallback(
    (p: PerspectiveMode): Color =>
      !isFullBlind ? 'w' : p === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : p,
    [isFullBlind],
  );

  const [traceTask, setTraceTask] = useState<PathTraceTask>(() =>
    generatePathTraceTask(regionId),
  );
  const [traceStepCount, setTraceStepCount] = useState(1);
  const [mappedCount, setMappedCount] = useState(0);

  const [question, setQuestion] = useState<BinaryGeometryQuestion>(() =>
    generateBinaryGeometryQuestion('square-colors', squareStats, region.squares),
  );
  const [rayTask, setRayTask] = useState<DiagonalRayTraceTask>(() =>
    generateDiagonalRayTraceTask(),
  );
  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [totalMs, setTotalMs] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
    squares: string[];
    highlightRay?: Square[];
    tracePath?: Square[];
    tapped?: Square;
  } | null>(null);
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  const startedAtRef = useRef(Date.now());
  const promptAtRef = useRef(Date.now());
  const traceDoneAtRef = useRef<number | null>(null);
  const silentTimersRef = useRef<number[]>([]);
  const visitedTraceRef = useRef<Set<string>>(new Set());
  const statsRef = useRef(squareStats);
  statsRef.current = squareStats;

  const totalPrompts = subMode === 'trace' ? TRACE_TOTAL : QUICK_TOTAL;
  const isColorMode = subMode === 'trace' || subMode === 'colors';

  const clearSilentTimers = useCallback(() => {
    for (const id of silentTimersRef.current) window.clearTimeout(id);
    silentTimersRef.current = [];
  }, []);

  const promptTypeFor = (m: BlindSubMode): BinaryGeometryQuestion['promptType'] =>
    m === 'same-color' ? 'same-color' : m === 'diagonals' ? 'same-diagonal' : 'square-colors';

  const speakCurrent = useCallback(
    (
      m: BlindSubMode,
      q: BinaryGeometryQuestion,
      rTask: DiagonalRayTraceTask,
      tTask: PathTraceTask,
    ) => {
      clearSilentTimers();
      if (m === 'trace') {
        traceDoneAtRef.current = null;
        setTraceStepCount(1);
        if (settings.audioEnabled) {
          void soundEngine
            .speakSquareSequence(tTask.steps, settings.speechRate, (stepIdx) => {
              setTraceStepCount(stepIdx + 1);
            })
            .then(() => {
              setTraceStepCount(tTask.steps.length);
              traceDoneAtRef.current = Date.now();
            });
        } else {
          tTask.steps.forEach((_, stepIdx) => {
            const id = window.setTimeout(() => {
              setTraceStepCount(stepIdx + 1);
              if (stepIdx === tTask.steps.length - 1) {
                traceDoneAtRef.current = Date.now();
              }
            }, stepIdx * 340);
            silentTimersRef.current.push(id);
          });
        }
        return;
      }

      traceDoneAtRef.current = Date.now();
      if (!settings.audioEnabled) return;
      if (m === 'ray-trace') {
        const dirClip = `dir_${rTask.direction.replace('-', '_')}`;
        void soundEngine.playClips([rTask.source, dirClip], settings.speechRate);
      } else if (q.squares.length === 1) {
        void soundEngine.speakSquare(q.squares[0], settings.speechRate);
      } else {
        void soundEngine.speakTwoSquares(q.squares[0], q.squares[1], settings.speechRate);
      }
    },
    [clearSilentTimers, settings.audioEnabled, settings.speechRate],
  );

  const resetSession = useCallback(
    (nextMode: BlindSubMode = 'trace', nextPersp?: PerspectiveMode) => {
      const pMode = nextPersp ?? (isFullBlind ? perspective : 'w');
      const orient = resolveOrient(pMode);
      void soundEngine.preload();
      soundEngine.stopSpeech();
      clearSilentTimers();
      visitedTraceRef.current = new Set();

      setSubMode(nextMode);
      if (nextPersp) setPerspective(nextPersp);
      setOrientation(orient);
      setSummary(null);
      setIndex(0);
      setCorrect(0);
      setTotalMs(0);
      setMistakes([]);
      setFeedback(null);
      setEyesClosed(false);
      startedAtRef.current = Date.now();
      promptAtRef.current = Date.now();

      const nextTrace = generatePathTraceTask(regionId, visitedTraceRef.current);
      if (nextMode === 'trace') {
        for (const s of nextTrace.steps) visitedTraceRef.current.add(s);
        setMappedCount(visitedTraceRef.current.size);
      } else {
        setMappedCount(0);
      }
      const q = generateBinaryGeometryQuestion(promptTypeFor(nextMode), statsRef.current, region.squares);
      const rTask = generateDiagonalRayTraceTask(orient);
      setTraceTask(nextTrace);
      setQuestion(q);
      setRayTask(rTask);
      speakCurrent(nextMode, q, rTask, nextTrace);
    },
    [clearSilentTimers, isFullBlind, perspective, region.squares, regionId, resolveOrient, speakCurrent],
  );

  useEffect(() => {
    const defaultPersp: PerspectiveMode = isFullBlind ? 'random' : 'w';
    setPerspective(defaultPersp);
    resetSession('trace', defaultPersp);
    return () => {
      clearSilentTimers();
      soundEngine.stopSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillId]);

  const advance = useCallback(
    (nextCorrect: number, nextMs: number, nextIdx: number, nextMistakes: string[], prevSq?: Square) => {
      if (nextIdx >= totalPrompts) {
        const rec: SessionRecord = {
          id: crypto.randomUUID(),
          drillId,
          stage: 1,
          startedAt: startedAtRef.current,
          completedAt: Date.now(),
          durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
          attempts: totalPrompts,
          correct: nextCorrect,
          accuracy: nextCorrect / totalPrompts,
          avgResponseMs: Math.round(nextMs / totalPrompts),
          perspective: !isFullBlind ? 'w' : perspective === 'random' ? 'mixed' : perspective,
          mistakeNotes: nextMistakes,
        };
        setSummary(rec);
        onComplete(rec);
        return;
      }
      const nextOrient = resolveOrient(perspective);
      const nextTrace =
        subMode === 'trace'
          ? generatePathTraceTask(regionId, visitedTraceRef.current, prevSq, 3)
          : traceTask;
      if (subMode === 'trace') {
        for (const s of nextTrace.steps) visitedTraceRef.current.add(s);
        setMappedCount(visitedTraceRef.current.size);
      }
      const nextQ = generateBinaryGeometryQuestion(
        promptTypeFor(subMode),
        statsRef.current,
        region.squares,
        prevSq,
      );
      const nextR = generateDiagonalRayTraceTask(nextOrient);
      setOrientation(nextOrient);
      setTraceTask(nextTrace);
      setQuestion(nextQ);
      setRayTask(nextR);
      setFeedback(null);
      promptAtRef.current = Date.now();
      speakCurrent(subMode, nextQ, nextR, nextTrace);
    },
    [
      drillId,
      isFullBlind,
      onComplete,
      perspective,
      region.squares,
      regionId,
      resolveOrient,
      speakCurrent,
      subMode,
      totalPrompts,
      traceTask,
    ],
  );

  const submitBinary = useCallback(
    (choice: boolean) => {
      if (summary || feedback || subMode === 'ray-trace') return;
      soundEngine.stopSpeech();
      clearSilentTimers();

      const now = Date.now();
      const elapsed =
        subMode === 'trace'
          ? traceDoneAtRef.current !== null
            ? Math.max(250, now - traceDoneAtRef.current)
            : Math.min(900, Math.max(300, now - promptAtRef.current))
          : now - promptAtRef.current;

      const expected =
        subMode === 'trace' ? traceTask.targetColor === 'light' : question.expected;
      const ok = choice === expected;

      if (subMode === 'trace') {
        onRecordSquare(traceTask.target, ok, elapsed);
        setTraceStepCount(traceTask.steps.length);
      } else {
        for (const sq of question.squares) onRecordSquare(sq, ok, elapsed);
      }

      if (settings.soundEffectsEnabled) soundEngine.playChime(ok ? 'correct' : 'wrong');
      else if (eyesClosed && settings.audioEnabled) {
        void soundEngine.playClips([ok ? 'correct' : 'wrong'], settings.speechRate);
      }

      const nextCorrect = correct + (ok ? 1 : 0);
      const nextMs = totalMs + elapsed;
      const nextIdx = index + 1;
      const anchor = subMode === 'colors' ? getSquareVisualAnchor(question.squares[0]) : null;
      const explanation =
        subMode === 'trace'
          ? traceTask.colorTrailText
          : anchor
            ? anchor.explanation
            : question.explanation;
      const nextMistakes = ok ? mistakes : [...mistakes, explanation];
      const diagRay =
        subMode === 'diagonals' && question.squares.length === 2
          ? getDiagonalBetween(question.squares[0], question.squares[1])
          : undefined;

      setCorrect(nextCorrect);
      setTotalMs(nextMs);
      setIndex(nextIdx);
      setMistakes(nextMistakes);
      setFeedback({
        ok,
        text: explanation,
        squares: subMode === 'trace' ? [traceTask.target] : [...question.squares],
        highlightRay: diagRay && diagRay.length > 0 ? diagRay : undefined,
        tracePath: subMode === 'trace' ? traceTask.steps : undefined,
      });

      const pause = ok ? (alwaysRevealBoard && !eyesClosed ? 1050 : 560) : 1750;
      const prevSq = subMode === 'trace' ? traceTask.target : question.squares[0];
      window.setTimeout(() => {
        advance(nextCorrect, nextMs, nextIdx, nextMistakes, prevSq);
      }, pause);
    },
    [
      advance,
      alwaysRevealBoard,
      clearSilentTimers,
      correct,
      eyesClosed,
      feedback,
      index,
      mistakes,
      onRecordSquare,
      question,
      settings.audioEnabled,
      settings.soundEffectsEnabled,
      settings.speechRate,
      subMode,
      summary,
      totalMs,
      traceTask,
    ],
  );

  const handleRayTap = (sq: Square) => {
    if (summary || feedback || subMode !== 'ray-trace') return;
    const elapsed = Date.now() - promptAtRef.current;
    const ok = sq === rayTask.edgeSquare;
    onRecordSquare(rayTask.edgeSquare, ok, elapsed);
    if (settings.soundEffectsEnabled) soundEngine.playChime(ok ? 'correct' : 'wrong');

    const nextCorrect = correct + (ok ? 1 : 0);
    const nextMs = totalMs + elapsed;
    const nextIdx = index + 1;
    const msg = ok
      ? `Spot on — ${rayTask.source} going ${rayTask.direction} ends on ${rayTask.edgeSquare}.`
      : `${rayTask.source} going ${rayTask.direction} ends on ${rayTask.edgeSquare} (tapped ${sq}).`;
    const nextMistakes = ok ? mistakes : [...mistakes, msg];

    setCorrect(nextCorrect);
    setTotalMs(nextMs);
    setIndex(nextIdx);
    setMistakes(nextMistakes);
    setFeedback({
      ok,
      text: msg,
      squares: [rayTask.edgeSquare],
      highlightRay: [rayTask.source, ...rayTask.raySquares],
      tapped: sq,
    });
    window.setTimeout(() => {
      advance(nextCorrect, nextMs, nextIdx, nextMistakes);
    }, ok ? 850 : 1450);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (summary || feedback || subMode === 'ray-trace') return;
      const k = e.key.toLowerCase();
      if (isColorMode) {
        if (k === 'd' || k === 'arrowleft') submitBinary(false);
        if (k === 'l' || k === 'arrowright') submitBinary(true);
      } else {
        if (k === 'n' || k === 'arrowleft') submitBinary(false);
        if (k === 'y' || k === 'arrowright') submitBinary(true);
      }
      if (k === 'r') speakCurrent(subMode, question, rayTask, traceTask);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [feedback, isColorMode, question, rayTask, speakCurrent, subMode, submitBinary, summary, traceTask]);

  const handleVoice = useCallback(
    (raw: string) => {
      if (subMode === 'ray-trace') return;
      const parsed = parseSpokenBinary(raw, isColorMode ? 'color' : 'yesno');
      if (parsed !== null) submitBinary(parsed);
    },
    [isColorMode, subMode, submitBinary],
  );

  const leftLabel = isColorMode ? 'Dark' : 'No';
  const rightLabel = isColorMode ? 'Light' : 'Yes';
  const promptLead =
    subMode === 'trace'
      ? `No board (${region.rangeLabel}) — trace path, call landing color`
      : subMode === 'colors'
        ? `No board (${region.rangeLabel}) — what color is this square?`
        : subMode === 'same-color'
          ? `No board (${region.rangeLabel}) — same color?`
          : 'Can a bishop connect these in one move?';

  if (summary) {
    return (
      <div className="h-[100dvh] flex flex-col overflow-hidden bg-[var(--surface-canvas)]">
        <DrillHeader
          title={def.title}
          subtitle={`Step ${def.stepCode}`}
          onBack={onBack}
          audioEnabled={settings.audioEnabled}
          onToggleAudio={onToggleAudio}
        />
        <div className="flex-1 overflow-y-auto">
          <SessionSummary
            drillId={drillId}
            record={summary}
            onRepeat={() => resetSession(subMode)}
            onDone={onBack}
            onNextStep={onNextStep}
          />
        </div>
      </div>
    );
  }

  if (eyesClosed && subMode !== 'ray-trace') {
    return (
      <div className="h-[100dvh] flex flex-col overflow-hidden bg-[#18221D] text-[#F1F5F2]">
        <DrillHeader
          title={`${def.shortTitle} · Eyes closed`}
          subtitle={`${region.rangeLabel} · ${index + 1}/${totalPrompts} · Left (${leftLabel}) / Right (${rightLabel})`}
          onBack={onBack}
          audioEnabled={settings.audioEnabled}
          onToggleAudio={onToggleAudio}
          eyesClosedMode
          onToggleEyesClosed={() => setEyesClosed(false)}
          darkSurface
        />
        <div className="shrink-0 px-3 py-2 flex items-center justify-between border-b border-[#26352E]">
          <button
            type="button"
            onClick={() => speakCurrent(subMode, question, rayTask, traceTask)}
            className="inline-flex items-center gap-1.5 text-xs text-[#D7E2DC] px-3 py-1.5 rounded-lg bg-[#23322B] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Replay prompt
          </button>
          <span className="font-notation text-xs text-[#9EB0A5]">
            {correct}/{index} correct
          </span>
        </div>
        <div className="flex-1 min-h-0 grid grid-cols-2 gap-3 p-3">
          <button
            type="button"
            onClick={() => submitBinary(false)}
            className="rounded-2xl bg-[#212F28] active:bg-[#2E4238] border border-[#32463C] flex flex-col items-center justify-center gap-1 cursor-pointer"
          >
            <span className="text-3xl font-bold">{leftLabel}</span>
            <span className="text-xs text-[#9EB0A5]">Left side</span>
          </button>
          <button
            type="button"
            onClick={() => submitBinary(true)}
            className="rounded-2xl bg-[#263B31] active:bg-[#325142] border border-[#3B5B4B] flex flex-col items-center justify-center gap-1 cursor-pointer"
          >
            <span className="text-3xl font-bold">{rightLabel}</span>
            <span className="text-xs text-[#9EB0A5]">Right side</span>
          </button>
        </div>
        <div className="shrink-0 px-3 pb-3">
          <VoiceControl
            compact
            onTranscript={handleVoice}
            continuous
            darkSurface
            hint={isColorMode ? 'Say "Dark" or "Light" — stays active' : 'Say "Yes" or "No" — stays active'}
          />
        </div>
      </div>
    );
  }

  const revealHighlights: Record<string, 'correct' | 'wrong' | 'anchor'> = {};
  if (feedback && (alwaysRevealBoard || !feedback.ok)) {
    if (feedback.highlightRay) {
      for (const s of feedback.highlightRay) revealHighlights[s] = 'anchor';
    } else if (subMode === 'colors' && question.squares[0]) {
      for (const a of getSquareVisualAnchor(question.squares[0]).anchorSquares) {
        revealHighlights[a] = 'anchor';
      }
    }
    for (const sq of feedback.squares) {
      revealHighlights[sq] = feedback.ok ? 'correct' : 'wrong';
    }
  }

  const modeTabs: Array<[BlindSubMode, string]> =
    drillId === 'full-blind'
      ? [
          ['trace', 'Trace'],
          ['colors', 'Colors'],
          ['diagonals', 'Diag'],
          ['ray-trace', 'Ray'],
        ]
      : [
          ['trace', 'Path Trace'],
          ['colors', 'Quick'],
          ['same-color', 'Pair'],
        ];

  const showRevealBoard = Boolean(feedback && (alwaysRevealBoard || !feedback.ok));

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-[var(--surface-canvas)]">
      <DrillHeader
        title={def.title}
        subtitle={`Step ${def.stepCode} — ${region.rangeLabel}, ${index + 1} of ${totalPrompts}`}
        progress={index / totalPrompts}
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
        eyesClosedMode={false}
        onToggleEyesClosed={subMode !== 'ray-trace' ? () => setEyesClosed(true) : undefined}
      />

      <DrillStage
        topBar={
          <>
            <SegmentedTabs
              options={modeTabs.map(([id, label]) => ({ id, label }))}
              value={subMode}
              onChange={(m) => resetSession(m)}
            />

            <div className="flex items-center gap-1.5 shrink-0">
              {isFullBlind && (
                <SideSwitcher
                  value={perspective}
                  onChange={(p) => resetSession(subMode, p)}
                />
              )}

              {!isFullBlind && subMode !== 'ray-trace' && (
                <button
                  type="button"
                  onClick={() => setAlwaysRevealBoard((v) => !v)}
                  className={`shrink-0 text-[11px] font-semibold px-2 py-1 rounded-xl border cursor-pointer transition-colors ${
                    alwaysRevealBoard
                      ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] border-[#B9DFC9]'
                      : 'bg-[var(--surface-panel)] text-[var(--ink-muted)] border-[var(--border-subtle)]'
                  }`}
                >
                  {alwaysRevealBoard ? 'Reveal' : 'Misses'}
                </button>
              )}
            </div>
          </>
        }
        board={
          subMode === 'ray-trace' ? (
            <ChessBoard
              wireframe
              orientation={orientation}
              revealedColorSquares={feedback?.highlightRay ? new Set<string>(feedback.highlightRay) : null}
              showCoordinates
              highlightSquares={{
                [rayTask.source]: 'prompt',
                ...(feedback
                  ? {
                      ...Object.fromEntries(rayTask.raySquares.map((s) => [s, 'anchor' as const])),
                      [rayTask.edgeSquare]: 'correct',
                      ...(!feedback.ok && feedback.tapped ? { [feedback.tapped]: 'wrong' as const } : {}),
                    }
                  : {}),
              }}
              onSquareClick={handleRayTap}
              disabled={Boolean(feedback)}
            />
          ) : (
            <ChessBoard
              hiddenSurface={!showRevealBoard}
              hiddenLabel={
                subMode === 'trace'
                  ? `Trace the path in your mind (${region.rangeLabel})`
                  : isFullBlind
                    ? `Picture ${orientation === 'b' ? 'Black’s' : 'White’s'} board (${orientation === 'b' ? 'h8' : 'a1'} bottom-left)`
                    : `Picture ${region.rangeLabel} in your mind`
              }
              orientation={orientation}
              activeRegion={regionSet}
              tracePath={showRevealBoard ? feedback?.tracePath ?? null : null}
              showCoordinates
              highlightSquares={revealHighlights}
              interactive={false}
            />
          )
        }
        panel={
          subMode === 'ray-trace' ? (
            <div className="surface-card rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs sm:text-sm text-[var(--ink-primary)] m-0 leading-snug">
                  From <strong className="font-notation text-base text-[var(--accent-ring)]">{rayTask.source}</strong>, trace{' '}
                  <strong className="text-[var(--accent-amber)]">{rayTask.direction}</strong>. Tap the edge square.
                </p>
                {isFullBlind && <OrientationChip orientation={orientation} compact />}
              </div>
              <div className="h-9 flex items-center">
                {feedback ? (
                  <div
                    className={`w-full rounded-xl px-2.5 py-1 text-xs font-medium leading-tight line-clamp-2 ${
                      feedback.ok
                        ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                        : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                    }`}
                  >
                    {feedback.text}
                  </div>
                ) : (
                  <span className="text-[11px] text-[var(--ink-muted)]">
                    Trace 45° diagonally to the board edge.
                  </span>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="surface-card rounded-2xl px-4 py-3 xl:p-5 space-y-2 xl:space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-[11px] xl:text-xs text-[var(--ink-secondary)] m-0">{promptLead}</p>
                      {isFullBlind && <OrientationChip orientation={orientation} compact />}
                      {subMode === 'trace' && (
                        <span className="font-notation text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[var(--ink-secondary)]">
                          {traceTask.overlapSquare
                            ? `Overlaps ${traceTask.overlapSquare} · ${mappedCount}/${region.squares.length}`
                            : `Anchor ${traceTask.start} dark`}
                        </span>
                      )}
                    </div>

                    {subMode === 'trace' ? (
                      <div className="flex items-center gap-1 flex-wrap mt-2">
                        {traceTask.steps.map((sq, sIdx) => {
                          const isTarget = sIdx === traceTask.steps.length - 1;
                          const isLit = sIdx < traceStepCount;
                          const isCurrent = sIdx === traceStepCount - 1;
                          return (
                            <div key={`${sq}-${sIdx}`} className="flex items-center gap-1">
                              <span
                                className={`font-notation text-base sm:text-xl xl:text-2xl font-bold px-2.5 py-0.5 rounded-xl border transition-colors ${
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
                                <span className="text-xs text-[var(--ink-muted)]">→</span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="font-notation text-4xl sm:text-5xl xl:text-6xl font-bold tracking-tight text-[var(--ink-primary)] leading-none mt-1">
                        {question.squares.length === 1
                          ? question.squares[0]
                          : `${question.squares[0]} / ${question.squares[1]}`}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => speakCurrent(subMode, question, rayTask, traceTask)}
                    aria-label="Replay prompt audio"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--surface-well)] text-[var(--ink-primary)] text-xs font-semibold cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Replay</span>
                  </button>
                </div>

                <div className="h-10 xl:h-11 flex items-center justify-between gap-2">
                  {feedback ? (
                    <div
                      className={`w-full rounded-xl px-2.5 py-1 text-xs font-medium leading-tight line-clamp-2 ${
                        feedback.ok
                          ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                          : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                      }`}
                    >
                      {feedback.ok ? 'Correct — ' : 'Missed — '}
                      {feedback.text}
                    </div>
                  ) : (
                    <>
                      <span className="text-[11px] xl:text-xs text-[var(--ink-muted)] min-w-0 truncate">
                        {alwaysRevealBoard
                          ? 'Answer first — board confirms trail in place.'
                          : 'Board reveals only on misses.'}
                      </span>
                      {isFullBlind && (
                        <button
                          type="button"
                          onClick={() => setAlwaysRevealBoard((v) => !v)}
                          className={`shrink-0 text-[10.5px] font-semibold px-2 py-0.5 rounded-lg border cursor-pointer transition-colors ${
                            alwaysRevealBoard
                              ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] border-[#B9DFC9]'
                              : 'bg-[var(--surface-subtle)] text-[var(--ink-muted)] border-[var(--border-subtle)]'
                          }`}
                        >
                          {alwaysRevealBoard ? 'Reveal: On' : 'Misses only'}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={Boolean(feedback)}
                  onClick={() => submitBinary(false)}
                  className={`py-3 sm:py-3.5 xl:py-4 rounded-2xl font-bold text-base xl:text-lg border cursor-pointer transition-colors flex items-center justify-center gap-2 ${
                    isColorMode
                      ? 'bg-[#58743E] text-white border-[#496133] hover:bg-[#4D6636] shadow-[0_2px_0_#3B5029] active:shadow-none'
                      : 'bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] shadow-[0_2px_0_rgba(20,28,22,0.1)] active:shadow-none'
                  }`}
                >
                  {isColorMode && (
                    <span className="w-3.5 h-3.5 rounded-xs bg-[#769656] border border-white/45 inline-block" />
                  )}
                  {leftLabel}
                </button>
                <button
                  type="button"
                  disabled={Boolean(feedback)}
                  onClick={() => submitBinary(true)}
                  className={`py-3 sm:py-3.5 xl:py-4 rounded-2xl font-bold text-base xl:text-lg border cursor-pointer transition-colors flex items-center justify-center gap-2 ${
                    isColorMode
                      ? 'bg-[#EEEED2] text-[#2B3B1E] border-[#CBCBA7] hover:bg-[#E5E5C5] shadow-[0_2px_0_#BCBC98] active:shadow-none'
                      : 'bg-[var(--accent-ring)] text-white border-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] shadow-[0_2px_0_#164430] active:shadow-none'
                  }`}
                >
                  {isColorMode && (
                    <span className="w-3.5 h-3.5 rounded-xs bg-[#EEEED2] border border-[#769656]/70 inline-block" />
                  )}
                  {rightLabel}
                </button>
              </div>

              <VoiceControl
                compact
                onTranscript={handleVoice}
                hint={
                  isColorMode
                    ? 'Say "Dark" or "Light" — stays on for this exercise'
                    : 'Say "Yes" or "No" — stays on for this exercise'
                }
              />
            </>
          )
        }
      />
    </div>
  );
}
