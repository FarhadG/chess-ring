import { useCallback, useEffect, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { Volume2 } from 'lucide-react';
import type { SessionRecord, UserSettings } from '../types/chess';
import { getPieceName } from '../engine/chessHelpers';
import {
  generateCollidingPiecesTask,
  type CollidingPiecesTask,
} from '../engine/drillGenerators';
import { parseSpokenSquare } from '../engine/voiceParser';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { SanKeypad } from '../components/SanKeypad';
import { SessionSummary } from '../components/SessionSummary';
import { VoiceControl } from '../components/VoiceControl';

interface CollidingPiecesDrillProps {
  settings: UserSettings;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
}

const TOTAL = 10;

export function CollidingPiecesDrill({
  settings,
  onComplete,
  onBack,
  onToggleAudio,
}: CollidingPiecesDrillProps) {
  const [task, setTask] = useState<CollidingPiecesTask>(() => generateCollidingPiecesTask());
  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [totalMs, setTotalMs] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ ok: boolean; guess: string } | null>(null);
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  const startedAtRef = useRef(Date.now());
  const promptAtRef = useRef(Date.now());

  const speakTask = useCallback(
    (t: CollidingPiecesTask) => {
      if (!settings.audioEnabled) return;
      void soundEngine.playClips(
        [
          getPieceName(t.p1.type).toLowerCase(),
          'on',
          t.p1.square,
          'and',
          getPieceName(t.p2.type).toLowerCase(),
          'on',
          t.p2.square,
        ],
        settings.speechRate,
      );
    },
    [settings.audioEnabled, settings.speechRate],
  );

  useEffect(() => {
    void soundEngine.preload().then(() => speakTask(task));
    return () => soundEngine.stopSpeech();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submitSquare = useCallback(
    (guess: string) => {
      if (summary || feedback) return;
      const elapsed = Date.now() - promptAtRef.current;
      const ok = task.validSquares.includes(guess.toLowerCase() as Square);
      if (settings.soundEffectsEnabled) soundEngine.playChime(ok ? 'correct' : 'wrong');

      const nextCorrect = correct + (ok ? 1 : 0);
      const nextMs = totalMs + elapsed;
      const nextIdx = index + 1;
      const nextMistakes = ok
        ? mistakes
        : [
            ...mistakes,
            `${getPieceName(task.p1.type)} ${task.p1.square} + ${getPieceName(task.p2.type)} ${task.p2.square}: valid ${task.validSquares.join(', ')}`,
          ];

      setCorrect(nextCorrect);
      setTotalMs(nextMs);
      setIndex(nextIdx);
      setMistakes(nextMistakes);
      setFeedback({ ok, guess });

      setTimeout(() => {
        if (nextIdx >= TOTAL) {
          const rec: SessionRecord = {
            id: crypto.randomUUID(),
            drillId: 'colliding-pieces',
            stage: 2,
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
        } else {
          const next = generateCollidingPiecesTask();
          setTask(next);
          setFeedback(null);
          promptAtRef.current = Date.now();
          speakTask(next);
        }
      }, ok ? 650 : 1600);
    },
    [
      correct,
      feedback,
      index,
      mistakes,
      onComplete,
      settings.soundEffectsEnabled,
      speakTask,
      summary,
      task,
      totalMs,
    ],
  );

  const handleVoice = useCallback(
    (raw: string) => {
      const sq = parseSpokenSquare(raw);
      if (sq) submitSquare(sq);
    },
    [submitSquare],
  );

  const restart = () => {
    setSummary(null);
    setIndex(0);
    setCorrect(0);
    setTotalMs(0);
    setMistakes([]);
    setFeedback(null);
    startedAtRef.current = Date.now();
    promptAtRef.current = Date.now();
    const next = generateCollidingPiecesTask();
    setTask(next);
    speakTask(next);
  };

  const revealHighlights: Record<string, 'correct' | 'wrong'> = {};
  if (feedback) {
    for (const s of task.validSquares) revealHighlights[s] = 'correct';
    if (!feedback.ok) revealHighlights[feedback.guess] = 'wrong';
  }

  return (
    <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
      <DrillHeader
        title="Colliding Pieces"
        subtitle={`${index + 1} of ${TOTAL} · Find a shared 1-move square`}
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <SessionSummary
          drillId="colliding-pieces"
          record={summary}
          onRepeat={restart}
          onDone={onBack}
        />
      ) : (
        <div className="flex-1 max-w-xl mx-auto w-full px-4 py-6 flex flex-col justify-between gap-4">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 text-center space-y-4">
            <p className="text-sm text-[var(--ink-secondary)] m-0">
              Name any square both pieces can legally reach in one move.
            </p>

            <div className="grid grid-cols-2 gap-3 py-1">
              <div className="rounded-xl bg-[var(--surface-subtle)] p-4">
                <div className="text-xs text-[var(--ink-muted)]">Piece 1</div>
                <div className="text-lg font-bold text-[var(--ink-primary)] mt-0.5">
                  {getPieceName(task.p1.type)}
                </div>
                <div className="font-notation text-2xl font-bold text-[var(--accent-ring)]">
                  {task.p1.square}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--surface-subtle)] p-4">
                <div className="text-xs text-[var(--ink-muted)]">Piece 2</div>
                <div className="text-lg font-bold text-[var(--ink-primary)] mt-0.5">
                  {getPieceName(task.p2.type)}
                </div>
                <div className="font-notation text-2xl font-bold text-[var(--accent-ring)]">
                  {task.p2.square}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => speakTask(task)}
              className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-secondary)] px-3 py-1.5 rounded-lg bg-[var(--surface-subtle)] cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              Listen again
            </button>

            {feedback && (
              <div
                className={`rounded-xl px-4 py-2.5 text-sm font-medium ${
                  feedback.ok
                    ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                    : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                }`}
              >
                {feedback.ok
                  ? `Correct — both reach ${feedback.guess}.`
                  : `Missed — shared square${task.validSquares.length > 1 ? 's' : ''}: ${task.validSquares.join(', ')}.`}
              </div>
            )}

            {feedback && (
              <div className="max-w-[230px] mx-auto">
                <ChessBoard
                  showCoordinates
                  interactive={false}
                  pieces={{
                    [task.p1.square]: { type: task.p1.type, color: 'w' },
                    [task.p2.square]: { type: task.p2.type, color: 'b' },
                  }}
                  highlightSquares={revealHighlights}
                />
              </div>
            )}
          </div>

          <div className="space-y-3">
            <SanKeypad
              mode="square"
              disabled={Boolean(feedback)}
              onSubmit={submitSquare}
              placeholder="Tap intersecting square"
            />
            <VoiceControl
              onTranscript={handleVoice}
              hint='Say a shared destination square (e.g. "c3")'
            />
          </div>
        </div>
      )}
    </div>
  );
}
