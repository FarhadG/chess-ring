import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { Volume2 } from 'lucide-react';
import type {
  DrillSrsState,
  SessionRecord,
  SquareStat,
  TierLevel,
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
import { TierSelector } from '../components/TierSelector';
import { VoiceControl } from '../components/VoiceControl';

interface DiagonalSightDrillProps {
  settings: UserSettings;
  squareStats: Record<string, SquareStat>;
  srs?: DrillSrsState;
  initialTier?: TierLevel;
  onRecordSquare: (sq: string, correct: boolean, ms: number) => void;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
}

const TOTAL_T1 = 10;
const TOTAL_PAIR = 14;

export function DiagonalSightDrill({
  settings,
  squareStats,
  srs,
  initialTier,
  onRecordSquare,
  onComplete,
  onBack,
  onToggleAudio,
}: DiagonalSightDrillProps) {
  const [tier, setTier] = useState<TierLevel>(
    initialTier ?? srs?.recommendedTier ?? 1,
  );
  const [started, setStarted] = useState(false);
  const [eyesClosed, setEyesClosed] = useState(false);

  // T1: Wireframe ray trace
  const [rayTask, setRayTask] = useState<DiagonalRayTraceTask>(() =>
    generateDiagonalRayTraceTask(),
  );
  // T2 & T3: Same diagonal pair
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

  const totalPrompts = tier === 1 ? TOTAL_T1 : TOTAL_PAIR;

  useEffect(() => {
    return () => soundEngine.stopSpeech();
  }, []);

  const speakCurrent = useCallback(
    (t: TierLevel, rTask: DiagonalRayTraceTask, pQ: BinaryGeometryQuestion) => {
      if (!settings.audioEnabled) return;
      if (t === 1) {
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

  const startSession = () => {
    void soundEngine.preload();
    setSummary(null);
    setIndex(0);
    setCorrect(0);
    setTotalMs(0);
    setMistakes([]);
    setFeedback(null);
    startedAtRef.current = Date.now();
    promptAtRef.current = Date.now();
    const rTask = generateDiagonalRayTraceTask();
    const pQ = generateBinaryGeometryQuestion('same-diagonal', statsRef.current);
    setRayTask(rTask);
    setPairQ(pQ);
    setStarted(true);
    speakCurrent(tier, rTask, pQ);
  };

  const finishOrAdvance = useCallback(
    (nextCorrect: number, nextMs: number, nextIdx: number, nextMistakes: string[], wasOk: boolean) => {
      const pause = wasOk ? (tier === 2 ? 1050 : 650) : 1550;
      window.setTimeout(() => {
        if (nextIdx >= totalPrompts) {
          const rec: SessionRecord = {
            id: crypto.randomUUID(),
            drillId: 'same-diagonal',
            stage: 1,
            tier,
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
          speakCurrent(tier, nextR, nextP);
        }
      }, pause);
    },
    [onComplete, speakCurrent, tier, totalPrompts],
  );

  const handleRayTap = (sq: Square) => {
    if (!started || summary || feedback || tier !== 1) return;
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
      if (!started || summary || feedback || tier === 1) return;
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
      onRecordSquare,
      pairQ,
      settings.soundEffectsEnabled,
      started,
      summary,
      tier,
      totalMs,
    ],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!started || summary || feedback || tier === 1) return;
      const k = e.key.toLowerCase();
      if (k === 'n' || k === 'arrowleft') handlePairAnswer(false);
      if (k === 'y' || k === 'arrowright') handlePairAnswer(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [feedback, handlePairAnswer, started, summary, tier]);

  const handleVoice = useCallback(
    (raw: string) => {
      if (tier === 1) return;
      const parsed = parseSpokenBinary(raw, 'yesno');
      if (parsed !== null) handlePairAnswer(parsed);
    },
    [handlePairAnswer, tier],
  );

  const rayRevealedSet = useMemo(() => {
    if (!feedback) return null;
    return new Set<string>(feedback.highlightRay);
  }, [feedback]);

  const rayHighlights = useMemo(() => {
    const map: Record<string, 'prompt' | 'anchor' | 'correct' | 'wrong'> = {};
    if (tier === 1) {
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
  }, [feedback, pairQ.squares, rayTask, tier]);

  if (summary) {
    return (
      <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
        <DrillHeader
          title="Diagonal Sight"
          onBack={onBack}
          audioEnabled={settings.audioEnabled}
          onToggleAudio={onToggleAudio}
        />
        <SessionSummary
          drillId="same-diagonal"
          record={summary}
          onRepeat={startSession}
          onDone={onBack}
        />
      </div>
    );
  }

  if (started && eyesClosed && tier === 3) {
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
            onClick={() => speakCurrent(tier, rayTask, pairQ)}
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
        subtitle={
          started
            ? `Tier ${tier} · ${index + 1} of ${totalPrompts} · ${correct} correct`
            : 'Ring 1 · Step 1.4'
        }
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
        eyesClosedMode={false}
        onToggleEyesClosed={started && tier === 3 ? () => setEyesClosed(true) : undefined}
      />

      {!started ? (
        <div className="max-w-xl mx-auto w-full px-4 py-6">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold m-0 text-[var(--ink-primary)]">
                Trace 45° bishop rays visually, then judge pairs blind
              </h2>
              <p className="text-sm text-[var(--ink-secondary)] mt-1 m-0">
                Start by projecting diagonal rays to the board edge on a neutral wireframe grid, then connect pairs of squares purely in your head.
              </p>
            </div>

            <TierSelector
              drillId="same-diagonal"
              selectedTier={tier}
              srs={srs}
              onSelectTier={setTier}
            />

            <button
              type="button"
              onClick={startSession}
              className="w-full py-3 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-sm cursor-pointer"
            >
              Start Tier {tier} ({totalPrompts} prompts)
            </button>
          </div>
        </div>
      ) : tier === 1 ? (
        <div className="flex-1 max-w-4xl mx-auto w-full px-4 py-4 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6">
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
                Wireframe Ray Trace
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
        <div className="flex-1 max-w-xl mx-auto w-full px-4 py-6 flex flex-col justify-between gap-5">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 text-center space-y-4">
            <p className="text-sm text-[var(--ink-secondary)] m-0">
              Can a bishop connect these two squares in one move?
            </p>
            <div className="font-notation text-5xl font-bold text-[var(--ink-primary)] py-2">
              {pairQ.squares[0]} / {pairQ.squares[1]}
            </div>
            <button
              type="button"
              onClick={() => speakCurrent(tier, rayTask, pairQ)}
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

            {feedback && (tier === 2 || !feedback.ok) && (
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
  );
}
