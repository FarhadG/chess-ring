import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import type {
  DrillSrsState,
  SessionRecord,
  SquareStat,
  TierLevel,
  UserSettings,
} from '../types/chess';
import { getSquareVisualAnchor } from '../engine/chessHelpers';
import {
  generateBinaryGeometryQuestion,
  type BinaryGeometryQuestion,
} from '../engine/drillGenerators';
import { parseSpokenBinary } from '../engine/voiceParser';
import { DRILLS } from '../data/curriculum';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { SessionSummary } from '../components/SessionSummary';
import { TierSelector } from '../components/TierSelector';
import { VoiceControl } from '../components/VoiceControl';

interface BinaryGeometryDrillProps {
  drillId: 'square-colors' | 'same-color' | 'same-diagonal' | 'two-knights';
  settings: UserSettings;
  squareStats: Record<string, SquareStat>;
  srs?: DrillSrsState;
  initialTier?: TierLevel;
  onRecordSquare: (sq: string, correct: boolean, ms: number) => void;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
}

const TOTAL = 15;

export function BinaryGeometryDrill({
  drillId,
  settings,
  squareStats,
  srs,
  initialTier,
  onRecordSquare,
  onComplete,
  onBack,
  onToggleAudio,
}: BinaryGeometryDrillProps) {
  const def = DRILLS[drillId];
  const hasTierIntro = drillId === 'square-colors';
  const [tier, setTier] = useState<TierLevel>(
    initialTier ?? srs?.recommendedTier ?? 1,
  );
  const [started, setStarted] = useState(!hasTierIntro);
  const activePromptType: BinaryGeometryQuestion['promptType'] =
    drillId === 'square-colors' && tier === 3 ? 'same-color' : drillId;
  const isColorMode = activePromptType === 'square-colors';

  const [eyesClosed, setEyesClosed] = useState(false);
  const [alwaysRevealBoard, setAlwaysRevealBoard] = useState(
    drillId === 'square-colors' ? (initialTier ?? srs?.recommendedTier ?? 1) === 1 : false,
  );
  const [question, setQuestion] = useState<BinaryGeometryQuestion>(() =>
    generateBinaryGeometryQuestion(activePromptType, squareStats),
  );
  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [totalMs, setTotalMs] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
    squares: string[];
  } | null>(null);
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  const startedAtRef = useRef(Date.now());
  const promptAtRef = useRef(Date.now());
  const statsRef = useRef(squareStats);
  statsRef.current = squareStats;

  const speakPrompt = useCallback(
    (q: BinaryGeometryQuestion) => {
      if (!settings.audioEnabled) return;
      if (q.squares.length === 1) {
        void soundEngine.speakSquare(q.squares[0], settings.speechRate);
      } else {
        void soundEngine.speakTwoSquares(q.squares[0], q.squares[1], settings.speechRate);
      }
    },
    [settings.audioEnabled, settings.speechRate],
  );

  useEffect(() => {
    if (!hasTierIntro) {
      void soundEngine.preload().then(() => speakPrompt(question));
    }
    return () => soundEngine.stopSpeech();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startTierSession = () => {
    void soundEngine.preload();
    const pType: BinaryGeometryQuestion['promptType'] =
      drillId === 'square-colors' && tier === 3 ? 'same-color' : drillId;
    setAlwaysRevealBoard(drillId === 'square-colors' && tier === 1);
    setSummary(null);
    setIndex(0);
    setCorrect(0);
    setTotalMs(0);
    setMistakes([]);
    setFeedback(null);
    startedAtRef.current = Date.now();
    promptAtRef.current = Date.now();
    const q = generateBinaryGeometryQuestion(pType, statsRef.current);
    setQuestion(q);
    setStarted(true);
    speakPrompt(q);
  };

  const advance = useCallback(
    (prevCorrect: number, prevMs: number, prevIdx: number, prevMistakes: string[]) => {
      if (prevIdx >= TOTAL) {
        const rec: SessionRecord = {
          id: crypto.randomUUID(),
          drillId,
          stage: def.stage,
          tier: hasTierIntro ? tier : 3,
          startedAt: startedAtRef.current,
          completedAt: Date.now(),
          durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
          attempts: TOTAL,
          correct: prevCorrect,
          accuracy: prevCorrect / TOTAL,
          avgResponseMs: Math.round(prevMs / TOTAL),
          mistakeNotes: prevMistakes,
        };
        setSummary(rec);
        onComplete(rec);
        return;
      }

      const nextQ = generateBinaryGeometryQuestion(activePromptType, statsRef.current);
      setQuestion(nextQ);
      setFeedback(null);
      promptAtRef.current = Date.now();
      speakPrompt(nextQ);
    },
    [activePromptType, def.stage, drillId, hasTierIntro, onComplete, speakPrompt, tier],
  );

  const submitAnswer = useCallback(
    (choice: boolean) => {
      if (summary || feedback) return;
      const elapsed = Date.now() - promptAtRef.current;
      const ok = choice === question.expected;
      for (const sq of question.squares) {
        onRecordSquare(sq, ok, elapsed);
      }

      if (settings.soundEffectsEnabled) {
        soundEngine.playChime(ok ? 'correct' : 'wrong');
      } else if (eyesClosed && settings.audioEnabled) {
        void soundEngine.playClips([ok ? 'correct' : 'wrong'], settings.speechRate);
      }

      const nextCorrect = correct + (ok ? 1 : 0);
      const nextMs = totalMs + elapsed;
      const nextIdx = index + 1;
      const anchor = isColorMode ? getSquareVisualAnchor(question.squares[0]) : null;
      const explanationText = anchor ? anchor.explanation : question.explanation;
      const nextMistakes = ok ? mistakes : [...mistakes, explanationText];

      setCorrect(nextCorrect);
      setTotalMs(nextMs);
      setIndex(nextIdx);
      setMistakes(nextMistakes);
      setFeedback({ ok, text: explanationText, squares: [...question.squares] });

      const revealPause = ok
        ? alwaysRevealBoard && !eyesClosed
          ? 1050
          : 560
        : 1650;
      setTimeout(() => {
        advance(nextCorrect, nextMs, nextIdx, nextMistakes);
      }, revealPause);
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
      summary,
      totalMs,
    ],
  );

  const handleVoice = useCallback(
    (transcript: string) => {
      const parsed = parseSpokenBinary(transcript, isColorMode ? 'color' : 'yesno');
      if (parsed !== null) {
        submitAnswer(parsed);
      }
    },
    [isColorMode, submitAnswer],
  );

  // Keyboard shortcuts for desktop speed (L/D or Y/N or Left/Right arrow)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (summary || feedback) return;
      const k = e.key.toLowerCase();
      if (isColorMode) {
        if (k === 'd' || k === 'arrowleft') submitAnswer(false);
        if (k === 'l' || k === 'arrowright') submitAnswer(true);
      } else {
        if (k === 'n' || k === 'arrowleft') submitAnswer(false);
        if (k === 'y' || k === 'arrowright') submitAnswer(true);
      }
      if (k === 'r') speakPrompt(question);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [feedback, isColorMode, question, speakPrompt, submitAnswer, summary]);

  const restart = () => {
    setSummary(null);
    setIndex(0);
    setCorrect(0);
    setTotalMs(0);
    setMistakes([]);
    setFeedback(null);
    startedAtRef.current = Date.now();
    promptAtRef.current = Date.now();
    const q = generateBinaryGeometryQuestion(drillId, statsRef.current);
    setQuestion(q);
    speakPrompt(q);
  };

  const leftLabel = isColorMode ? 'Dark' : 'No';
  const rightLabel = isColorMode ? 'Light' : 'Yes';

  const promptLead =
    activePromptType === 'square-colors'
      ? 'What color is this square?'
      : activePromptType === 'same-color'
        ? 'Are these two squares the same color?'
        : activePromptType === 'same-diagonal'
          ? 'Can a bishop connect these in one move?'
          : 'Can a knight reach the second square in 2 moves?';

  if (!started && hasTierIntro) {
    return (
      <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
        <DrillHeader
          title={def.title}
          subtitle="Ring 1 · Step 1.3"
          onBack={onBack}
          audioEnabled={settings.audioEnabled}
          onToggleAudio={onToggleAudio}
        />
        <div className="max-w-xl mx-auto w-full px-4 py-6">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold m-0 text-[var(--ink-primary)]">
                Recall square colors with no board
              </h2>
              <p className="text-sm text-[var(--ink-secondary)] mt-1 m-0">
                Move from single-square reveals to pure eyes-closed recall, then hold two squares at once to compare their colors.
              </p>
            </div>
            <TierSelector
              drillId="square-colors"
              selectedTier={tier}
              srs={srs}
              onSelectTier={setTier}
            />
            <button
              type="button"
              onClick={startTierSession}
              className="w-full py-3 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-sm cursor-pointer"
            >
              Start Tier {tier} ({TOTAL} prompts)
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (summary) {
    return (
      <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
        <DrillHeader
          title={def.title}
          onBack={onBack}
          audioEnabled={settings.audioEnabled}
          onToggleAudio={onToggleAudio}
        />
        <SessionSummary drillId={drillId} record={summary} onRepeat={restart} onDone={onBack} />
      </div>
    );
  }

  // Dedicated full-screen Eyes-Closed Commute Mode (huge blind tap halves + continuous voice)
  if (eyesClosed) {
    return (
      <div className="min-h-full flex flex-col bg-[#18221D] text-[#F1F5F2]">
        <DrillHeader
          title={`${def.shortTitle} · Eyes closed`}
          subtitle={`${index + 1} of ${TOTAL} · Tap left (${leftLabel}) or right (${rightLabel})`}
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
            onClick={() => speakPrompt(question)}
            className="inline-flex items-center gap-2 text-sm text-[#D7E2DC] px-3 py-1.5 rounded-lg bg-[#23322B] cursor-pointer"
          >
            <Volume2 className="w-4 h-4 animate-audio-pulse" />
            Repeat prompt
          </button>
          <span className="font-notation text-sm text-[#9EB0A5]">
            {correct}/{index} correct
          </span>
        </div>

        {/* Giant blind-accessible touch halves */}
        <div className="flex-1 grid grid-cols-2 gap-3 p-4">
          <button
            type="button"
            onClick={() => submitAnswer(false)}
            className="rounded-2xl bg-[#212F28] active:bg-[#2E4238] border border-[#32463C] flex flex-col items-center justify-center gap-2 cursor-pointer"
          >
            <span className="text-3xl font-bold">{leftLabel}</span>
            <span className="text-xs text-[#9EB0A5]">Left side</span>
          </button>
          <button
            type="button"
            onClick={() => submitAnswer(true)}
            className="rounded-2xl bg-[#263B31] active:bg-[#325142] border border-[#3B5B4B] flex flex-col items-center justify-center gap-2 cursor-pointer"
          >
            <span className="text-3xl font-bold">{rightLabel}</span>
            <span className="text-xs text-[#9EB0A5]">Right side</span>
          </button>
        </div>

        <div className="px-4 pb-6">
          <VoiceControl
            onTranscript={handleVoice}
            continuous
            darkSurface
            hint={isColorMode ? 'Say "Light" or "Dark"' : 'Say "Yes" or "No"'}
          />
        </div>
      </div>
    );
  }

  const revealHighlights: Record<string, 'correct' | 'wrong' | 'anchor'> = {};
  if (feedback && (alwaysRevealBoard || !feedback.ok)) {
    if (isColorMode && question.squares[0]) {
      for (const a of getSquareVisualAnchor(question.squares[0]).anchorSquares) {
        revealHighlights[a] = 'anchor';
      }
    }
    for (const sq of feedback.squares) {
      revealHighlights[sq] = feedback.ok ? 'correct' : 'wrong';
    }
  }

  return (
    <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
      <DrillHeader
        title={def.title}
        subtitle={`${index + 1} of ${TOTAL} · ${correct} correct`}
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
        eyesClosedMode={false}
        onToggleEyesClosed={() => setEyesClosed(true)}
      />

      <div className="flex-1 max-w-xl mx-auto w-full px-4 py-6 flex flex-col justify-between gap-5">
        {/* Prompt card */}
        <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 sm:p-8 text-center space-y-4">
          <p className="text-sm text-[var(--ink-secondary)] m-0">{promptLead}</p>

          <div className="font-notation text-5xl sm:text-6xl font-bold tracking-tight text-[var(--ink-primary)] py-2">
            {question.squares.length === 1
              ? question.squares[0]
              : `${question.squares[0]}  /  ${question.squares[1]}`}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => speakPrompt(question)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] px-3 py-1.5 rounded-lg bg-[var(--surface-subtle)] cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              Listen again
            </button>
            {isColorMode && (
              <button
                type="button"
                onClick={() => setAlwaysRevealBoard((v) => !v)}
                className={`text-xs font-medium px-3 py-1.5 rounded-lg border cursor-pointer ${
                  alwaysRevealBoard
                    ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] border-[#B9DFC9]'
                    : 'bg-[var(--surface-panel)] text-[var(--ink-muted)] border-[var(--border-subtle)]'
                }`}
              >
                {alwaysRevealBoard ? 'Visual reveal: On' : 'Visual reveal: Misses only'}
              </button>
            )}
          </div>

          {feedback && (
            <div
              className={`rounded-xl px-4 py-3 text-sm font-medium ${
                feedback.ok
                  ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                  : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
              }`}
            >
              {feedback.ok ? 'Correct — ' : 'Missed — '}
              {feedback.text}
            </div>
          )}

          {/* Show true colored board + landmark anchor on every answer while learning (or on misses) */}
          {feedback && (alwaysRevealBoard || !feedback.ok) && (
            <div className="max-w-[260px] mx-auto pt-2">
              <ChessBoard
                showCoordinates
                highlightSquares={revealHighlights}
                interactive={false}
              />
            </div>
          )}
        </div>

        {/* Thumb answer zone */}
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={Boolean(feedback)}
              onClick={() => submitAnswer(false)}
              className={`py-4 rounded-xl font-semibold text-base border cursor-pointer active:scale-[0.99] transition-transform ${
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
              onClick={() => submitAnswer(true)}
              className={`py-4 rounded-xl font-semibold text-base border cursor-pointer active:scale-[0.99] transition-transform ${
                isColorMode
                  ? 'bg-[#E7E3D5] text-[#141C18] border-[#C9C3B0] hover:bg-[#DDD8C7]'
                  : 'bg-[var(--accent-ring)] text-white border-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)]'
              }`}
            >
              {rightLabel}
            </button>
          </div>

          <VoiceControl
            onTranscript={handleVoice}
            hint={isColorMode ? 'Say "Light" or "Dark" (keys: L / D)' : 'Say "Yes" or "No" (keys: Y / N)'}
          />
        </div>
      </div>
    </div>
  );
}
