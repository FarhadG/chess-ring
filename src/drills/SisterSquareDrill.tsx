import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import type { SessionRecord, SquareStat, UserSettings } from '../types/chess';
import { getSisterSquare } from '../engine/chessHelpers';
import { pickAdaptiveSquare } from '../engine/drillGenerators';
import { parseSpokenSquare } from '../engine/voiceParser';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { SanKeypad } from '../components/SanKeypad';
import { SessionSummary } from '../components/SessionSummary';
import { VoiceControl } from '../components/VoiceControl';

interface SisterSquareDrillProps {
  settings: UserSettings;
  squareStats: Record<string, SquareStat>;
  onRecordSquare: (sq: string, correct: boolean, ms: number) => void;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
}

const TOTAL = 10;

export function SisterSquareDrill({
  settings,
  squareStats,
  onRecordSquare,
  onComplete,
  onBack,
  onToggleAudio,
}: SisterSquareDrillProps) {
  const [sourceSq, setSourceSq] = useState(() => pickAdaptiveSquare(squareStats));
  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [totalMs, setTotalMs] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ ok: boolean; answer: string; expected: string } | null>(
    null,
  );
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  const startedAtRef = useRef(Date.now());
  const promptAtRef = useRef(Date.now());
  const statsRef = useRef(squareStats);
  statsRef.current = squareStats;

  const expected = getSisterSquare(sourceSq);

  useEffect(() => {
    void soundEngine.preload().then(() => {
      if (settings.audioEnabled) void soundEngine.speakSquare(sourceSq, settings.speechRate);
    });
    return () => soundEngine.stopSpeech();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submitSquare = useCallback(
    (guess: string) => {
      if (summary || feedback) return;
      const elapsed = Date.now() - promptAtRef.current;
      const ok = guess.toLowerCase() === expected;
      onRecordSquare(sourceSq, ok, elapsed);

      if (settings.soundEffectsEnabled) {
        soundEngine.playChime(ok ? 'correct' : 'wrong');
      }

      const nextCorrect = correct + (ok ? 1 : 0);
      const nextMs = totalMs + elapsed;
      const nextIdx = index + 1;
      const nextMistakes = ok
        ? mistakes
        : [...mistakes, `Sister of ${sourceSq} is ${expected} (entered ${guess})`];

      setCorrect(nextCorrect);
      setTotalMs(nextMs);
      setIndex(nextIdx);
      setMistakes(nextMistakes);
      setFeedback({ ok, answer: guess, expected });

      setTimeout(() => {
        if (nextIdx >= TOTAL) {
          const rec: SessionRecord = {
            id: crypto.randomUUID(),
            drillId: 'sister-squares',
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
        } else {
          const nextSq = pickAdaptiveSquare(statsRef.current, sourceSq);
          setSourceSq(nextSq);
          setFeedback(null);
          promptAtRef.current = Date.now();
          if (settings.audioEnabled) {
            void soundEngine.speakSquare(nextSq, settings.speechRate);
          }
        }
      }, ok ? 450 : 1200);
    },
    [
      correct,
      expected,
      feedback,
      index,
      mistakes,
      onComplete,
      onRecordSquare,
      settings.audioEnabled,
      settings.soundEffectsEnabled,
      settings.speechRate,
      sourceSq,
      summary,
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
    const sq = pickAdaptiveSquare(statsRef.current);
    setSourceSq(sq);
    if (settings.audioEnabled) void soundEngine.speakSquare(sq, settings.speechRate);
  };

  return (
    <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
      <DrillHeader
        title="Sister Squares"
        subtitle={`${index + 1} of ${TOTAL} · 180° center mirror`}
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <SessionSummary
          drillId="sister-squares"
          record={summary}
          onRepeat={restart}
          onDone={onBack}
        />
      ) : (
        <div className="flex-1 max-w-xl mx-auto w-full px-4 py-6 flex flex-col justify-between gap-4">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 text-center space-y-3">
            <p className="text-sm text-[var(--ink-secondary)] m-0">
              Enter the square mirrored across both horizontal and vertical center (e.g. a1 ↔ h8, d4 ↔ e5).
            </p>
            <div className="font-notation text-5xl font-bold text-[var(--ink-primary)] py-1">
              {sourceSq}
            </div>
            <button
              type="button"
              onClick={() => void soundEngine.speakSquare(sourceSq, settings.speechRate)}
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
                  ? `Correct — ${sourceSq} mirrors ${expected}.`
                  : `Missed — ${sourceSq} mirrors ${expected}, not ${feedback.answer}.`}
              </div>
            )}

            {feedback && !feedback.ok && (
              <div className="max-w-[230px] mx-auto pt-1">
                <ChessBoard
                  showCoordinates
                  interactive={false}
                  highlightSquares={{ [sourceSq]: 'target', [expected]: 'correct' }}
                />
              </div>
            )}
          </div>

          <div className="space-y-3">
            <SanKeypad
              mode="square"
              disabled={Boolean(feedback)}
              onSubmit={submitSquare}
              placeholder="Tap file then rank of sister square"
            />
            <VoiceControl
              onTranscript={handleVoice}
              hint='Say the mirrored square (e.g. "h8")'
            />
          </div>
        </div>
      )}
    </div>
  );
}
