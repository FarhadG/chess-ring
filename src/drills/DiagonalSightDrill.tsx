import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { Volume2 } from 'lucide-react';
import type {
  DrillId,
  SessionRecord,
  SquareStat,
  UserSettings,
} from '../types/chess';
import { getDiagonalBetween } from '../engine/chessHelpers';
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

type DiagonalMode = 'ray' | 'pair';

interface DiagonalSightDrillProps {
  settings: UserSettings;
  squareStats: Record<string, SquareStat>;
  onRecordSquare: (sq: string, correct: boolean, ms: number) => void;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
  onNextStep?: (nextId: DrillId) => void;
}

const TOTAL_RAY = 10;
const TOTAL_PAIR = 14;

export function DiagonalSightDrill({
  settings,
  squareStats,
  onRecordSquare,
  onComplete,
  onBack,
  onToggleAudio,
  onNextStep,
}: DiagonalSightDrillProps) {
  const [mode, setMode] = useState<DiagonalMode>('ray');
  const [eyesClosed, setEyesClosed] = useState(false);

  const [rayTask, setRayTask] = useState<DiagonalRayTraceTask>(() =>
    generateDiagonalRayTraceTask(),
  );
  const [pairQ, setPairQ] = useState<BinaryGeometryQuestion>(() =>
    generateBinaryGeometryQuestion('same-diagonal', squareStats),
  );

  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [totalMs, setTotalMs] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    msg: string;
    highlightRay: Square[];
    tapped?: Square;
    expected?: Square;
  } | null>(null);
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  const startedAtRef = useRef(Date.now());
  const promptAtRef = useRef(Date.now());
  const statsRef = useRef(squareStats);
  statsRef.current = squareStats;

  const totalPrompts = mode === 'ray' ? TOTAL_RAY : TOTAL_PAIR;

  const speakCurrent = useCallback(
    (m: DiagonalMode, rTask: DiagonalRayTraceTask, pQ: BinaryGeometryQuestion) => {
      if (!settings.audioEnabled) return;
      if (m === 'ray') {
        const dirClip = `dir_${rTask.direction.replace('-', '_')}`;
        void soundEngine.playClips([rTask.source, dirClip], settings.speechRate);
      } else if (pQ.squares.length === 2) {
        void soundEngine.speakTwoSquares(
          pQ.squares[0],
          pQ.squares[1],
          settings.speechRate,
        );
      }
    },
    [settings.audioEnabled, settings.speechRate],
  );

  useEffect(() => {
    void soundEngine.preload().then(() => speakCurrent('ray', rayTask, pairQ));
    return () => soundEngine.stopSpeech();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetSession = (nextMode: DiagonalMode) => {
    void soundEngine.preload();
    setMode(nextMode);
    setSummary(null);
    setIndex(0);
    setCorrect(0);
    setTotalMs(0);
    setMistakes([]);
    setFeedback(null);
    setEyesClosed(false);
    startedAtRef.current = Date.now();
    promptAtRef.current = Date.now();
    const rTask = generateDiagonalRayTraceTask();
    const pQ = generateBinaryGeometryQuestion('same-diagonal', statsRef.current);
    setRayTask(rTask);
    setPairQ(pQ);
    speakCurrent(nextMode, rTask, pQ);
  };

  const finishOrAdvance = useCallback(
    (nextCorrect: number, nextMs: number, nextIdx: number, nextMistakes: string[], wasOk: boolean) => {
      const pause = wasOk ? 900 : 1550;
      window.setTimeout(() => {
        if (nextIdx >= totalPrompts) {
          const rec: SessionRecord = {
            id: crypto.randomUUID(),
            drillId: 'same-diagonal',
            stage: 1,
            startedAt: startedAtRef.current,
            completedAt: Date.now(),
            durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
            attempts: totalPrompts,
            correct: nextCorrect,
            accuracy: nextCorrect / totalPrompts,
            avgResponseMs: Math.round(nextMs / totalPrompts),
            mistakeNotes: nextMistakes,
          };
          setSummary(rec);
          onComplete(rec);
        } else {
          const nextR = generateDiagonalRayTraceTask();
          const nextP = generateBinaryGeometryQuestion('same-diagonal', statsRef.current);
          setRayTask(nextR);
          setPairQ(nextP);
          setFeedback(null);
          promptAtRef.current = Date.now();
          speakCurrent(mode, nextR, nextP);
        }
      }, pause);
    },
    [mode, onComplete, speakCurrent, totalPrompts],
  );

  const handleRayTap = (sq: Square) => {
    if (summary || feedback || mode !== 'ray') return;
    const elapsed = Date.now() - promptAtRef.current;
    const ok = sq === rayTask.edgeSquare;
    onRecordSquare(rayTask.edgeSquare, ok, elapsed);
    if (settings.soundEffectsEnabled) soundEngine.playChime(ok ? 'correct' : 'wrong');

    const nextCorrect = correct + (ok ? 1 : 0);
    const nextMs = totalMs + elapsed;
    const nextIdx = index + 1;
    const msg = ok
      ? `Spot on — moving ${rayTask.direction} from ${rayTask.source} hits the edge at ${rayTask.edgeSquare}.`
      : `Moving ${rayTask.direction} from ${rayTask.source} lands on ${rayTask.edgeSquare} (you tapped ${sq}).`;
    const nextMistakes = ok ? mistakes : [...mistakes, msg];

    setCorrect(nextCorrect);
    setTotalMs(nextMs);
    setIndex(nextIdx);
    setMistakes(nextMistakes);
    setFeedback({
      ok,
      msg,
      highlightRay: [rayTask.source, ...rayTask.raySquares],
      tapped: sq,
      expected: rayTask.edgeSquare,
    });
    finishOrAdvance(nextCorrect, nextMs, nextIdx, nextMistakes, ok);
  };

  const handlePairAnswer = useCallback(
    (choseYes: boolean) => {
      if (summary || feedback || mode !== 'pair') return;
      const elapsed = Date.now() - promptAtRef.current;
      const ok = choseYes === pairQ.expected;
      for (const s of pairQ.squares) onRecordSquare(s, ok, elapsed);
      if (settings.soundEffectsEnabled) soundEngine.playChime(ok ? 'correct' : 'wrong');

      const nextCorrect = correct + (ok ? 1 : 0);
      const nextMs = totalMs + elapsed;
      const nextIdx = index + 1;
      const nextMistakes = ok ? mistakes : [...mistakes, pairQ.explanation];

      const connecting =
        pairQ.squares.length === 2
          ? getDiagonalBetween(pairQ.squares[0], pairQ.squares[1])
          : [];

      setCorrect(nextCorrect);
      setTotalMs(nextMs);
      setIndex(nextIdx);
      setMistakes(nextMistakes);
      setFeedback({
        ok,
        msg: pairQ.explanation,
        highlightRay: connecting.length > 0 ? connecting : [...pairQ.squares],
      });
      finishOrAdvance(nextCorrect, nextMs, nextIdx, nextMistakes, ok);
    },
    [
      correct,
      feedback,
      finishOrAdvance,
      index,
      mistakes,
      mode,
      onRecordSquare,
      pairQ,
      settings.soundEffectsEnabled,
      summary,
      totalMs,
    ],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (summary || feedback || mode !== 'pair') return;
      const k = e.key.toLowerCase();
      if (k === 'n' || k === 'arrowleft') handlePairAnswer(false);
      if (k === 'y' || k === 'arrowright') handlePairAnswer(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [feedback, handlePairAnswer, mode, summary]);

  const handleVoice = useCallback(
    (raw: string) => {
      if (mode !== 'pair') return;
      const parsed = parseSpokenBinary(raw, 'yesno');
      if (parsed !== null) handlePairAnswer(parsed);
    },
    [handlePairAnswer, mode],
  );

  const rayRevealedSet = useMemo(() => {
    if (!feedback) return null;
    return new Set<string>(feedback.highlightRay);
  }, [feedback]);

  const rayHighlights = useMemo(() => {
    const map: Record<string, 'prompt' | 'anchor' | 'correct' | 'wrong'> = {};
    if (mode === 'ray') {
      map[rayTask.source] = 'prompt';
      if (feedback) {
        for (const s of rayTask.raySquares) map[s] = 'anchor';
        map[rayTask.edgeSquare] = 'correct';
        if (!feedback.ok && feedback.tapped) map[feedback.tapped] = 'wrong';
      }
    } else if (feedback) {
      for (const s of feedback.highlightRay) map[s] = 'anchor';
      for (const sq of pairQ.squares) map[sq] = feedback.ok ? 'correct' : 'wrong';
    }
    return map;
  }, [feedback, mode, pairQ.squares, rayTask]);

  if (summary) {
    return (
      <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
        <DrillHeader
          title="Diagonal Sight"
          subtitle="Step 5"
          onBack={onBack}
          audioEnabled={settings.audioEnabled}
          onToggleAudio={onToggleAudio}
        />
        <SessionSummary
          drillId="same-diagonal"
          record={summary}
          onRepeat={() => resetSession(mode)}
          onDone={onBack}
          onNextStep={onNextStep}
        />
      </div>
    );
  }

  if (eyesClosed && mode === 'pair') {
    return (
      <div className="min-h-full flex flex-col bg-[#18221D] text-[#F1F5F2]">
        <DrillHeader
          title="Diagonal Sight · Eyes closed"
          subtitle={`${index + 1} of ${totalPrompts} · Left (No) / Right (Yes)`}
          onBack={onBack}
          audioEnabled={settings.audioEnabled}
          onToggleAudio={onToggleAudio}
          eyesClosedMode
          onToggleEyesClosed={() => setEyesClosed(false)}
          darkSurface
        />
        <div className="px-4 py-3 flex items-center justify-between border-b border-[#26352E]">
          <button
            type="button"
            onClick={() => speakCurrent(mode, rayTask, pairQ)}
            className="inline-flex items-center gap-2 text-sm text-[#D7E2DC] px-3 py-1.5 rounded-lg bg-[#23322B] cursor-pointer"
          >
            <Volume2 className="w-4 h-4 animate-audio-pulse" />
            Repeat pair
          </button>
          <span className="font-notation text-sm text-[#9EB0A5]">
            {correct}/{index} correct
          </span>
        </div>
        <div className="flex-1 grid grid-cols-2 gap-3 p-4">
          <button
            type="button"
            onClick={() => handlePairAnswer(false)}
            className="rounded-2xl bg-[#212F28] active:bg-[#2E4238] border border-[#32463C] flex flex-col items-center justify-center gap-2 cursor-pointer"
          >
            <span className="text-3xl font-bold">No</span>
            <span className="text-xs text-[#9EB0A5]">Different diagonals</span>
          </button>
          <button
            type="button"
            onClick={() => handlePairAnswer(true)}
            className="rounded-2xl bg-[#263B31] active:bg-[#325142] border border-[#3B5B4B] flex flex-col items-center justify-center gap-2 cursor-pointer"
          >
            <span className="text-3xl font-bold">Yes</span>
            <span className="text-xs text-[#9EB0A5]">Same bishop ray</span>
          </button>
        </div>
        <div className="px-4 pb-6">
          <VoiceControl onTranscript={handleVoice} continuous darkSurface hint='Say "Yes" or "No"' />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
      <DrillHeader
        title="Diagonal Sight"
        subtitle={`Step 5 · ${index + 1} of ${totalPrompts} · ${correct} correct`}
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
        eyesClosedMode={false}
        onToggleEyesClosed={mode === 'pair' ? () => setEyesClosed(true) : undefined}
      />

      <div className="flex-1 max-w-4xl mx-auto w-full px-4 py-4 space-y-4">
        {/* Compact inline mode switcher */}
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => resetSession('ray')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              mode === 'ray'
                ? 'bg-[var(--accent-ring)] text-white'
                : 'bg-[var(--surface-panel)] border border-[var(--border-subtle)] text-[var(--ink-secondary)]'
            }`}
          >
            Wireframe Ray Trace
          </button>
          <button
            type="button"
            onClick={() => resetSession('pair')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              mode === 'pair'
                ? 'bg-[var(--accent-ring)] text-white'
                : 'bg-[var(--surface-panel)] border border-[var(--border-subtle)] text-[var(--ink-secondary)]'
            }`}
          >
            Blind Pairs (No Board)
          </button>
        </div>

        {mode === 'ray' ? (
          <div className="flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6">
            <div className="w-full max-w-[460px]">
              <ChessBoard
                wireframe
                revealedColorSquares={rayRevealedSet}
                showCoordinates
                highlightSquares={rayHighlights}
                onSquareClick={handleRayTap}
                disabled={Boolean(feedback)}
              />
            </div>

            <div className="w-full max-w-[460px] lg:w-80 space-y-3">
              <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-5 space-y-3">
                <div className="text-xs font-medium text-[var(--ink-muted)]">
                  Trace 45° ray to the edge
                </div>
                <p className="text-sm text-[var(--ink-primary)] m-0 leading-relaxed">
                  From <strong className="font-notation text-lg text-[var(--accent-ring)]">{rayTask.source}</strong>, trace diagonally{' '}
                  <strong className="text-[var(--accent-amber)]">{rayTask.direction}</strong>. Tap the board-edge square where the ray ends.
                </p>
                {feedback && (
                  <div
                    className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                      feedback.ok
                        ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                        : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                    }`}
                  >
                    {feedback.msg}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-xl mx-auto w-full flex flex-col justify-between gap-5">
            <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 text-center space-y-4">
              <p className="text-sm text-[var(--ink-secondary)] m-0">
                Can a bishop connect these two squares in one move?
              </p>
              <div className="font-notation text-5xl font-bold text-[var(--ink-primary)] py-2">
                {pairQ.squares[0]} / {pairQ.squares[1]}
              </div>
              <button
                type="button"
                onClick={() => speakCurrent(mode, rayTask, pairQ)}
                className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-secondary)] px-3 py-1.5 rounded-lg bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                Listen again
              </button>

              {feedback && (
                <div
                  className={`rounded-xl px-4 py-3 text-sm font-medium ${
                    feedback.ok
                      ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                      : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                  }`}
                >
                  {feedback.ok ? 'Correct — ' : 'Missed — '}
                  {feedback.msg}
                </div>
              )}

              {feedback && (
                <div className="max-w-[260px] mx-auto pt-1">
                  <ChessBoard
                    showCoordinates
                    highlightSquares={rayHighlights}
                    interactive={false}
                  />
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={Boolean(feedback)}
                  onClick={() => handlePairAnswer(false)}
                  className="py-4 rounded-xl font-semibold text-base border bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  No
                </button>
                <button
                  type="button"
                  disabled={Boolean(feedback)}
                  onClick={() => handlePairAnswer(true)}
                  className="py-4 rounded-xl font-semibold text-base border bg-[var(--accent-ring)] text-white border-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] cursor-pointer"
                >
                  Yes
                </button>
              </div>
              <VoiceControl onTranscript={handleVoice} hint='Say "Yes" or "No" (keys: Y / N)' />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
