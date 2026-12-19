import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { Volume2 } from 'lucide-react';
import type {
  DrillId,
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
  type BinaryGeometryQuestion,
  type DiagonalRayTraceTask,
} from '../engine/drillGenerators';
import { parseSpokenBinary } from '../engine/voiceParser';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { SessionSummary } from '../components/SessionSummary';
import { VoiceControl } from '../components/VoiceControl';

type BlindSliceDrillId = 'q1-blind' | 'half-blind' | 'full-blind';
type BlindSubMode = 'colors' | 'same-color' | 'diagonals' | 'ray-trace';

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

const TOTAL = 14;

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
    drillId === 'q1-blind' ? 'q1' : drillId === 'half-blind' ? 'lower-half' : 'full';
  const region = useMemo(() => getRegionInfo(regionId), [regionId]);
  const regionSet = useMemo(
    () => (regionId === 'full' ? null : new Set<string>(region.squares)),
    [region.squares, regionId],
  );

  const [subMode, setSubMode] = useState<BlindSubMode>('colors');
  const [eyesClosed, setEyesClosed] = useState(false);
  const [alwaysRevealBoard, setAlwaysRevealBoard] = useState(true);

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
    tapped?: Square;
  } | null>(null);
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  const startedAtRef = useRef(Date.now());
  const promptAtRef = useRef(Date.now());
  const statsRef = useRef(squareStats);
  statsRef.current = squareStats;

  const isColorMode = subMode === 'colors';

  const promptTypeFor = (m: BlindSubMode): BinaryGeometryQuestion['promptType'] =>
    m === 'same-color' ? 'same-color' : m === 'diagonals' ? 'same-diagonal' : 'square-colors';

  const speakCurrent = useCallback(
    (m: BlindSubMode, q: BinaryGeometryQuestion, rTask: DiagonalRayTraceTask) => {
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
    [settings.audioEnabled, settings.speechRate],
  );

  const resetSession = useCallback(
    (nextMode: BlindSubMode = 'colors') => {
      void soundEngine.preload();
      setSubMode(nextMode);
      setSummary(null);
      setIndex(0);
      setCorrect(0);
      setTotalMs(0);
      setMistakes([]);
      setFeedback(null);
      setEyesClosed(false);
      startedAtRef.current = Date.now();
      promptAtRef.current = Date.now();
      const q = generateBinaryGeometryQuestion(promptTypeFor(nextMode), statsRef.current, region.squares);
      const rTask = generateDiagonalRayTraceTask();
      setQuestion(q);
      setRayTask(rTask);
      speakCurrent(nextMode, q, rTask);
    },
    [region.squares, speakCurrent],
  );

  useEffect(() => {
    resetSession('colors');
    return () => soundEngine.stopSpeech();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillId]);

  const advance = useCallback(
    (nextCorrect: number, nextMs: number, nextIdx: number, nextMistakes: string[], prevSq?: string) => {
      if (nextIdx >= TOTAL) {
        const rec: SessionRecord = {
          id: crypto.randomUUID(),
          drillId,
          stage: 1,
          startedAt: startedAtRef.current,
          completedAt: Date.now(),
          durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
          attempts: TOTAL,
          correct: nextCorrect,
          accuracy: nextCorrect / TOTAL,
          avgResponseMs: Math.round(nextMs / TOTAL),
          mistakeNotes: nextMistakes,
        };
        setSummary(rec);
        onComplete(rec);
        return;
      }
      const nextQ = generateBinaryGeometryQuestion(
        promptTypeFor(subMode),
        statsRef.current,
        region.squares,
        prevSq,
      );
      const nextR = generateDiagonalRayTraceTask();
      setQuestion(nextQ);
      setRayTask(nextR);
      setFeedback(null);
      promptAtRef.current = Date.now();
      speakCurrent(subMode, nextQ, nextR);
    },
    [drillId, onComplete, region.squares, speakCurrent, subMode],
  );

  const submitBinary = useCallback(
    (choice: boolean) => {
      if (summary || feedback || subMode === 'ray-trace') return;
      const elapsed = Date.now() - promptAtRef.current;
      const ok = choice === question.expected;
      for (const sq of question.squares) onRecordSquare(sq, ok, elapsed);

      if (settings.soundEffectsEnabled) soundEngine.playChime(ok ? 'correct' : 'wrong');
      else if (eyesClosed && settings.audioEnabled) {
        void soundEngine.playClips([ok ? 'correct' : 'wrong'], settings.speechRate);
      }

      const nextCorrect = correct + (ok ? 1 : 0);
      const nextMs = totalMs + elapsed;
      const nextIdx = index + 1;
      const anchor = isColorMode ? getSquareVisualAnchor(question.squares[0]) : null;
      const explanation = anchor ? anchor.explanation : question.explanation;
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
        squares: [...question.squares],
        highlightRay: diagRay && diagRay.length > 0 ? diagRay : undefined,
      });

      const pause = ok ? (alwaysRevealBoard && !eyesClosed ? 950 : 520) : 1550;
      window.setTimeout(() => {
        advance(nextCorrect, nextMs, nextIdx, nextMistakes, question.squares[0]);
      }, pause);
    },
    [
      advance,
      alwaysRevealBoard,
      correct,
      eyesClosed,
      feedback,
      index,
      isColorMode,
      mistakes,
      onRecordSquare,
      question,
      settings.audioEnabled,
      settings.soundEffectsEnabled,
      settings.speechRate,
      subMode,
      summary,
      totalMs,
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
      if (k === 'r') speakCurrent(subMode, question, rayTask);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [feedback, isColorMode, question, rayTask, speakCurrent, subMode, submitBinary, summary]);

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
    subMode === 'colors'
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
          subtitle={`${region.rangeLabel} · ${index + 1}/${TOTAL} · Left (${leftLabel}) / Right (${rightLabel})`}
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
            onClick={() => speakCurrent(subMode, question, rayTask)}
            className="inline-flex items-center gap-1.5 text-xs text-[#D7E2DC] px-3 py-1.5 rounded-lg bg-[#23322B] cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5 animate-audio-pulse" />
            Repeat prompt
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
            hint={isColorMode ? 'Say "Dark" or "Light"' : 'Say "Yes" or "No"'}
          />
        </div>
      </div>
    );
  }

  const revealHighlights: Record<string, 'correct' | 'wrong' | 'anchor'> = {};
  if (feedback && (alwaysRevealBoard || !feedback.ok)) {
    if (feedback.highlightRay) {
      for (const s of feedback.highlightRay) revealHighlights[s] = 'anchor';
    } else if (isColorMode && question.squares[0]) {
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
          ['colors', 'Blind Colors'],
          ['diagonals', 'Bishop Diagonals'],
          ['ray-trace', 'Ray Trace'],
          ['same-color', 'Compare 2'],
        ]
      : [
          ['colors', `Blind (${region.rangeLabel})`],
          ['same-color', 'Compare 2'],
        ];

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-[var(--surface-canvas)]">
      <DrillHeader
        title={def.title}
        subtitle={`Step ${def.stepCode} · ${region.rangeLabel} · ${index + 1} of ${TOTAL} · ${correct} correct`}
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
        eyesClosedMode={false}
        onToggleEyesClosed={subMode !== 'ray-trace' ? () => setEyesClosed(true) : undefined}
      />

      <div className="flex-1 min-h-0 max-w-4xl mx-auto w-full px-3 py-2 flex flex-col gap-2">
        {/* Compact inline mode bar */}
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

          {subMode !== 'ray-trace' && (
            <button
              type="button"
              onClick={() => setAlwaysRevealBoard((v) => !v)}
              className={`shrink-0 text-[11px] font-medium px-2.5 py-1 rounded-lg border cursor-pointer ${
                alwaysRevealBoard
                  ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] border-[#B9DFC9]'
                  : 'bg-[var(--surface-panel)] text-[var(--ink-muted)] border-[var(--border-subtle)]'
              }`}
            >
              {alwaysRevealBoard ? 'Board reveal: On' : 'Reveal: Misses'}
            </button>
          )}
        </div>

        {subMode === 'ray-trace' ? (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row items-center justify-center gap-3 lg:gap-6">
            <ChessBoard
              wireframe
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
              className="w-[min(92vw,54dvh,420px)] lg:w-[min(50vw,calc(100dvh-120px),490px)]"
            />
            <div className="w-full max-w-[420px] lg:w-76 bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-xl p-3.5 space-y-2 shrink-0">
              <p className="text-xs sm:text-sm text-[var(--ink-primary)] m-0 leading-snug">
                From <strong className="font-notation text-base text-[var(--accent-ring)]">{rayTask.source}</strong>, trace{' '}
                <strong className="text-[var(--accent-amber)]">{rayTask.direction}</strong>. Tap the board-edge square.
              </p>
              <div className="h-9 flex items-center">
                {feedback ? (
                  <div
                    className={`w-full rounded-lg px-2.5 py-1 text-xs font-medium leading-tight line-clamp-2 ${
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
          </div>
        ) : (
          <div className="flex-1 min-h-0 max-w-xl mx-auto w-full flex flex-col justify-between gap-2.5 pb-1">
            {/* Fixed-slot prompt card: zero vertical jump when feedback or reveal board appears */}
            <div className="flex-1 min-h-0 bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl px-4 py-4 sm:py-5 flex flex-col items-center justify-between text-center overflow-hidden">
              {/* Top anchored prompt block */}
              <div className="flex flex-col items-center gap-2 shrink-0">
                <p className="text-xs sm:text-sm text-[var(--ink-secondary)] m-0">{promptLead}</p>

                <div className="font-notation text-5xl sm:text-6xl font-bold tracking-tight text-[var(--ink-primary)] leading-none">
                  {question.squares.length === 1
                    ? question.squares[0]
                    : `${question.squares[0]} / ${question.squares[1]}`}
                </div>

                <button
                  type="button"
                  onClick={() => speakCurrent(subMode, question, rayTask)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] px-3 py-1 rounded-lg bg-[var(--surface-subtle)] cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Listen again
                </button>
              </div>

              {/* Reserved feedback slot (constant height) */}
              <div className="h-11 w-full max-w-md flex items-center justify-center shrink-0">
                {feedback ? (
                  <div
                    className={`w-full rounded-xl px-3 py-1.5 text-xs font-medium leading-snug line-clamp-2 ${
                      feedback.ok
                        ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                        : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                    }`}
                  >
                    {feedback.ok ? 'Correct — ' : 'Missed — '}
                    {feedback.text}
                  </div>
                ) : (
                  <span className="text-[11px] text-[var(--ink-muted)]">
                    Picture {region.rangeLabel} in your mind before tapping
                  </span>
                )}
              </div>

              {/* Reserved mini-board reveal slot (constant square footprint) */}
              <div className="w-[min(46vw,21dvh,185px)] aspect-square shrink-0 flex items-center justify-center">
                {feedback && (alwaysRevealBoard || !feedback.ok) ? (
                  <ChessBoard
                    activeRegion={regionSet}
                    showCoordinates
                    highlightSquares={revealHighlights}
                    interactive={false}
                    className="w-full"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="w-full h-full rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--surface-canvas)]/50 flex items-center justify-center text-[11px] text-[var(--ink-muted)]"
                  >
                    {alwaysRevealBoard ? 'Board verifies here' : 'Blind recall'}
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Thumb Zone */}
            <div className="shrink-0 space-y-2">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={Boolean(feedback)}
                  onClick={() => submitBinary(false)}
                  className={`py-3.5 rounded-xl font-semibold text-base border cursor-pointer transition-colors ${
                    isColorMode
                      ? 'bg-[#1F2D26] text-[#F1F5F2] border-[#1F2D26] hover:bg-[#293B32]'
                      : 'bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]'
                  }`}
                >
                  {leftLabel}
                </button>
                <button
                  type="button"
                  disabled={Boolean(feedback)}
                  onClick={() => submitBinary(true)}
                  className={`py-3.5 rounded-xl font-semibold text-base border cursor-pointer transition-colors ${
                    isColorMode
                      ? 'bg-[#E7E3D5] text-[#141C18] border-[#C9C3B0] hover:bg-[#DDD8C7]'
                      : 'bg-[var(--accent-ring)] text-white border-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)]'
                  }`}
                >
                  {rightLabel}
                </button>
              </div>

              <VoiceControl
                compact
                onTranscript={handleVoice}
                hint={isColorMode ? 'Say "Dark" or "Light" (D / L)' : 'Say "Yes" or "No" (Y / N)'}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
