import { useCallback, useEffect, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { Volume2 } from 'lucide-react';
import type {
  DrillSrsState,
  PieceType,
  SessionRecord,
  TierLevel,
  UserSettings,
} from '../types/chess';
import { getPieceName } from '../engine/chessHelpers';
import { generatePieceWalkTask, type PieceWalkTask } from '../engine/drillGenerators';
import { parseSpokenSquare } from '../engine/voiceParser';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { SanKeypad } from '../components/SanKeypad';
import { SessionSummary } from '../components/SessionSummary';
import { TierSelector } from '../components/TierSelector';
import { VoiceControl } from '../components/VoiceControl';

interface PieceWalkDrillProps {
  settings: UserSettings;
  srs?: DrillSrsState;
  initialTier?: TierLevel;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
}

const TOTAL_ROUNDS = 7;

export function PieceWalkDrill({
  settings,
  srs,
  initialTier,
  onComplete,
  onBack,
  onToggleAudio,
}: PieceWalkDrillProps) {
  const [tier, setTier] = useState<TierLevel>(
    initialTier ?? srs?.recommendedTier ?? 1,
  );
  const [pieceChoice, setPieceChoice] = useState<PieceType>(
    (initialTier ?? srs?.recommendedTier ?? 1) === 1 ? 'r' : 'n',
  );
  const [stepCount, setStepCount] = useState<number>(
    (initialTier ?? srs?.recommendedTier ?? 1) === 3 ? 3 : 2,
  );
  const [paceMs, setPaceMs] = useState<number>(2500);
  const [started, setStarted] = useState(false);

  const [task, setTask] = useState<PieceWalkTask>(() => generatePieceWalkTask('r', 2));
  const [revealedStep, setRevealedStep] = useState(0);
  const [readyForAnswer, setReadyForAnswer] = useState(false);
  const [round, setRound] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [totalMs, setTotalMs] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ ok: boolean; guess: string; expected: Square } | null>(
    null,
  );
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  const startedAtRef = useRef(Date.now());
  const promptAtRef = useRef(Date.now());
  const timersRef = useRef<number[]>([]);

  const audioOnly = tier === 3;

  const handleSelectTier = (nextTier: TierLevel) => {
    setTier(nextTier);
    if (nextTier === 1) {
      setPieceChoice((p) => (p === 'n' ? 'r' : p));
      setStepCount(2);
    } else if (nextTier === 2) {
      setPieceChoice('n');
      setStepCount(2);
    } else {
      setStepCount(3);
    }
  };

  const clearTimers = () => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  };

  const runSequence = useCallback(
    (t: PieceWalkTask) => {
      clearTimers();
      setRevealedStep(0);
      setReadyForAnswer(false);
      setFeedback(null);

      const pieceClip = getPieceName(t.piece).toLowerCase();
      if (settings.audioEnabled) {
        void soundEngine.playClips([pieceClip, 'starts_on', t.start], settings.speechRate);
      }

      t.cues.forEach((cue, idx) => {
        const delay = Math.max(2400, paceMs + 300) + idx * paceMs;
        const id = window.setTimeout(() => {
          setRevealedStep(idx + 1);
          if (settings.audioEnabled) {
            const prefix = idx > 0 ? ['then', ...cue.clipKeys] : cue.clipKeys;
            void soundEngine.playClips(prefix, settings.speechRate);
          }
          if (idx === t.cues.length - 1) {
            const doneId = window.setTimeout(() => {
              setReadyForAnswer(true);
              promptAtRef.current = Date.now();
            }, 950);
            timersRef.current.push(doneId);
          }
        }, delay);
        timersRef.current.push(id);
      });
    },
    [paceMs, settings.audioEnabled, settings.speechRate],
  );

  useEffect(() => {
    return () => {
      clearTimers();
      soundEngine.stopSpeech();
    };
  }, []);

  const startSession = () => {
    void soundEngine.preload();
    setSummary(null);
    setRound(0);
    setCorrect(0);
    setTotalMs(0);
    setMistakes([]);
    startedAtRef.current = Date.now();
    const first = generatePieceWalkTask(pieceChoice, stepCount);
    setTask(first);
    setStarted(true);
    runSequence(first);
  };

  const submitAnswer = useCallback(
    (guess: string) => {
      if (!readyForAnswer || feedback || summary) return;
      const expected = task.steps[task.steps.length - 1];
      const elapsed = Date.now() - promptAtRef.current;
      const ok = guess.toLowerCase() === expected;

      if (settings.soundEffectsEnabled) {
        soundEngine.playChime(ok ? 'correct' : 'wrong');
      }

      const nextCorrect = correct + (ok ? 1 : 0);
      const nextMs = totalMs + elapsed;
      const nextRound = round + 1;
      const nextMistakes = ok
        ? mistakes
        : [
            ...mistakes,
            `${getPieceName(task.piece)} ${task.steps.join(' → ')} (${task.cues.map((c) => c.label).join('; ')}): answered ${guess}`,
          ];

      setCorrect(nextCorrect);
      setTotalMs(nextMs);
      setRound(nextRound);
      setMistakes(nextMistakes);
      setFeedback({ ok, guess, expected });

      const id = window.setTimeout(() => {
        if (nextRound >= TOTAL_ROUNDS) {
          const rec: SessionRecord = {
            id: crypto.randomUUID(),
            drillId: 'piece-walk',
            stage: 2,
            tier,
            startedAt: startedAtRef.current,
            completedAt: Date.now(),
            durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
            attempts: TOTAL_ROUNDS,
            correct: nextCorrect,
            accuracy: nextCorrect / TOTAL_ROUNDS,
            avgResponseMs: Math.round(nextMs / TOTAL_ROUNDS),
            maxBlindPlies: stepCount,
            mistakeNotes: nextMistakes,
          };
          setSummary(rec);
          onComplete(rec);
        } else {
          const next = generatePieceWalkTask(pieceChoice, stepCount);
          setTask(next);
          runSequence(next);
        }
      }, ok ? 1050 : 2100);
      timersRef.current.push(id);
    },
    [
      correct,
      feedback,
      mistakes,
      onComplete,
      pieceChoice,
      readyForAnswer,
      round,
      runSequence,
      settings.soundEffectsEnabled,
      stepCount,
      summary,
      task,
      tier,
      totalMs,
    ],
  );

  const handleVoice = useCallback(
    (raw: string) => {
      const sq = parseSpokenSquare(raw);
      if (sq) submitAnswer(sq);
    },
    [submitAnswer],
  );

  const boardHighlights: Record<string, 'path' | 'correct' | 'wrong' | 'prompt'> = {};
  if (feedback) {
    task.steps.slice(0, -1).forEach((s) => {
      boardHighlights[s] = 'path';
    });
    boardHighlights[feedback.expected] = 'correct';
    if (!feedback.ok) boardHighlights[feedback.guess] = 'wrong';
  } else {
    boardHighlights[task.start] = 'prompt';
  }

  return (
    <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
      <DrillHeader
        title="Directional Piece Walk"
        subtitle={
          started && !summary
            ? `Tier ${tier} · Round ${round + 1} of ${TOTAL_ROUNDS}`
            : 'Ring 2 · Step 2.2'
        }
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <SessionSummary
          drillId="piece-walk"
          record={summary}
          onRepeat={startSession}
          onDone={onBack}
        />
      ) : !started ? (
        <div className="max-w-xl mx-auto w-full px-4 py-6">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold m-0 text-[var(--ink-primary)]">
                Move a piece mentally using relative directions
              </h2>
              <p className="text-sm text-[var(--ink-secondary)] mt-1 m-0">
                Instead of telling you the destination square, ChessRing calls relative moves like “3 squares up” or “up 2, left 1” so your brain genuinely computes the landing square.
              </p>
            </div>

            <TierSelector
              drillId="piece-walk"
              selectedTier={tier}
              srs={srs}
              onSelectTier={handleSelectTier}
            />

            <div>
              <div className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">Piece</div>
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    ['r', 'Rook'],
                    ['b', 'Bishop'],
                    ['q', 'Queen'],
                    ['n', 'Knight'],
                  ] as const
                ).map(([p, label]) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPieceChoice(p)}
                    className={`py-2 rounded-lg text-sm font-medium border cursor-pointer ${
                      pieceChoice === p
                        ? 'bg-[var(--accent-ring)] text-white border-[var(--accent-ring)]'
                        : 'bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Directional moves
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setStepCount(n)}
                      className={`py-2 rounded-lg text-sm font-semibold border cursor-pointer ${
                        stepCount === n
                          ? 'bg-[var(--accent-ring)] text-white border-[var(--accent-ring)]'
                          : 'bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)]'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Calling pace
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      [3200, 'Slow'],
                      [2500, 'Calm'],
                      [1700, 'Brisk'],
                    ] as const
                  ).map(([ms, label]) => (
                    <button
                      key={ms}
                      type="button"
                      onClick={() => setPaceMs(ms)}
                      className={`py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                        paceMs === ms
                          ? 'bg-[var(--accent-ring)] text-white border-[var(--accent-ring)]'
                          : 'bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={startSession}
              className="w-full py-3 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-sm cursor-pointer"
            >
              Start Tier {tier} ({TOTAL_ROUNDS} walks)
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 max-w-4xl mx-auto w-full px-4 py-4 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6">
          <div className="w-full max-w-[460px]">
            <ChessBoard
              wireframe={tier === 1 && !feedback}
              visibility={feedback ? 'normal' : tier === 1 ? 'normal' : 'blank'}
              showCoordinates={settings.showCoordinates || tier === 1}
              pieces={
                feedback
                  ? { [feedback.expected]: { type: task.piece, color: 'w' } }
                  : revealedStep === 0 || tier === 1
                    ? { [task.start]: { type: task.piece, color: 'w' } }
                    : {}
              }
              highlightSquares={boardHighlights}
              onSquareClick={(sq) => submitAnswer(sq)}
              disabled={!readyForAnswer || Boolean(feedback)}
            />
          </div>

          <div className="w-full max-w-[460px] lg:w-84 flex flex-col gap-3">
            <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[var(--ink-primary)]">
                  {getPieceName(task.piece)} starts on{' '}
                  <span className="font-notation text-[var(--accent-ring)]">{task.start}</span>
                </span>
                <button
                  type="button"
                  onClick={() => runSequence(task)}
                  className="inline-flex items-center gap-1 text-xs text-[var(--ink-secondary)] px-2.5 py-1 rounded-md bg-[var(--surface-subtle)] cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Replay
                </button>
              </div>

              {!audioOnly ? (
                <div className="flex flex-col gap-1.5 text-xs">
                  {task.cues.slice(0, revealedStep).map((cue, i) => (
                    <div
                      key={i}
                      className="px-3 py-1.5 rounded-lg bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] font-semibold"
                    >
                      Move {i + 1}: {cue.label}
                    </div>
                  ))}
                  {revealedStep < task.cues.length && (
                    <span className="text-xs text-[var(--ink-muted)]">
                      Calling move {revealedStep + 1} of {task.cues.length}...
                    </span>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[var(--ink-secondary)] m-0">
                  {readyForAnswer
                    ? 'Where did the piece land? Tap the empty board, use the keypad, or speak.'
                    : `Audio-only: listening to move ${Math.min(revealedStep + 1, stepCount)} of ${stepCount}...`}
                </p>
              )}

              {feedback && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                    feedback.ok
                      ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                      : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                  }`}
                >
                  {feedback.ok
                    ? `Correct — landed on ${feedback.expected} (${task.steps.join(' → ')}).`
                    : `Landed on ${feedback.expected} (path: ${task.steps.join(' → ')}).`}
                </div>
              )}
            </div>

            <SanKeypad
              mode="square"
              disabled={!readyForAnswer || Boolean(feedback)}
              onSubmit={submitAnswer}
              placeholder={readyForAnswer ? 'Tap landing square or board' : 'Wait for final move...'}
            />
            <VoiceControl
              onTranscript={handleVoice}
              hint='Say the landing square (e.g. "e5")'
            />
          </div>
        </div>
      )}
    </div>
  );
}
