import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import {
  generateBlindAttackCheckTask,
  generateBlindRankTargetTask,
  generatePieceFootprintPaintTask,
  type BlindAttackCheckTask,
  type BlindRankTargetTask,
  type PieceFootprintPaintTask,
} from '../engine/drillGenerators';
import { parseSpokenBinary, parseSpokenSquare } from '../engine/voiceParser';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { SanKeypad } from '../components/SanKeypad';
import { SessionSummary } from '../components/SessionSummary';
import { TierSelector } from '../components/TierSelector';
import { VoiceControl } from '../components/VoiceControl';

interface PieceFootprintsDrillProps {
  settings: UserSettings;
  srs?: DrillSrsState;
  initialTier?: TierLevel;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
}

export function PieceFootprintsDrill({
  settings,
  srs,
  initialTier,
  onComplete,
  onBack,
  onToggleAudio,
}: PieceFootprintsDrillProps) {
  const [tier, setTier] = useState<TierLevel>(
    initialTier ?? srs?.recommendedTier ?? 1,
  );
  const [pieceChoice, setPieceChoice] = useState<PieceType>('n');
  const [started, setStarted] = useState(false);

  // T1: Paint Reach (3 boards)
  const [paintTask, setPaintTask] = useState<PieceFootprintPaintTask>(() =>
    generatePieceFootprintPaintTask('n'),
  );
  const [painted, setPainted] = useState<Set<string>>(() => new Set());
  const [paintMiss, setPaintMiss] = useState<Square | null>(null);
  const [paintMissCount, setPaintMissCount] = useState(0);

  // T2: Blind 1-move attack check (12 prompts)
  const [attackTask, setAttackTask] = useState<BlindAttackCheckTask>(() =>
    generateBlindAttackCheckTask('n'),
  );

  // T3: Blind rank target (8 prompts)
  const [rankTask, setRankTask] = useState<BlindRankTargetTask>(() =>
    generateBlindRankTargetTask('n'),
  );

  const [round, setRound] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [totalMs, setTotalMs] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  const startedAtRef = useRef(Date.now());
  const promptAtRef = useRef(Date.now());

  const totalRounds = tier === 1 ? 3 : tier === 2 ? 12 : 8;

  useEffect(() => {
    return () => soundEngine.stopSpeech();
  }, []);

  const speakPrompt = useCallback(
    (t: TierLevel, p: PieceType, aTask: BlindAttackCheckTask, rTask: BlindRankTargetTask) => {
      if (!settings.audioEnabled) return;
      const pKey = getPieceName(p).toLowerCase();
      if (t === 2) {
        void soundEngine.playClips(
          [pKey, 'on', aTask.from, 'to', aTask.target],
          settings.speechRate,
        );
      } else if (t === 3) {
        void soundEngine.playClips([pKey, 'on', rTask.from], settings.speechRate);
      }
    },
    [settings.audioEnabled, settings.speechRate],
  );

  const startSession = () => {
    void soundEngine.preload();
    setSummary(null);
    setRound(0);
    setCorrect(0);
    setTotalMs(0);
    setMistakes([]);
    setFeedback(null);
    setPainted(new Set());
    setPaintMiss(null);
    setPaintMissCount(0);
    startedAtRef.current = Date.now();
    promptAtRef.current = Date.now();

    const pTask = generatePieceFootprintPaintTask(pieceChoice);
    const aTask = generateBlindAttackCheckTask(pieceChoice);
    const rTask = generateBlindRankTargetTask(pieceChoice);
    setPaintTask(pTask);
    setAttackTask(aTask);
    setRankTask(rTask);
    setStarted(true);
    speakPrompt(tier, pieceChoice, aTask, rTask);
  };

  const conclude = useCallback(
    (attempts: number, right: number, msSum: number, notes: string[]) => {
      const rec: SessionRecord = {
        id: crypto.randomUUID(),
        drillId: 'piece-footprints',
        stage: 2,
        tier,
        startedAt: startedAtRef.current,
        completedAt: Date.now(),
        durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
        attempts: Math.max(1, attempts),
        correct: right,
        accuracy: right / Math.max(1, attempts),
        avgResponseMs: Math.round(msSum / Math.max(1, attempts)),
        mistakeNotes: notes,
      };
      setSummary(rec);
      onComplete(rec);
    },
    [onComplete, tier],
  );

  // T1: Tap all reachable squares
  const handlePaintTap = (sq: Square) => {
    if (!started || summary || tier !== 1) return;
    if (sq === paintTask.square || painted.has(sq)) return;
    const isHit = paintTask.targets.includes(sq);

    if (isHit) {
      if (settings.soundEffectsEnabled) soundEngine.playChime('correct');
      const next = new Set(painted);
      next.add(sq);
      setPainted(next);
      setPaintMiss(null);

      if (next.size >= paintTask.targets.length) {
        const nextRound = round + 1;
        const nextCorrect = correct + paintTask.targets.length;
        const nextMs = totalMs + (Date.now() - promptAtRef.current);
        setCorrect(nextCorrect);
        setTotalMs(nextMs);
        setRound(nextRound);

        if (nextRound >= totalRounds) {
          conclude(nextCorrect + paintMissCount, nextCorrect, nextMs, mistakes);
        } else {
          window.setTimeout(() => {
            setPaintTask(generatePieceFootprintPaintTask(pieceChoice));
            setPainted(new Set());
            promptAtRef.current = Date.now();
          }, 550);
        }
      }
    } else {
      if (settings.soundEffectsEnabled) soundEngine.playChime('wrong');
      setPaintMiss(sq);
      setPaintMissCount((m) => m + 1);
      setMistakes((prev) => [
        ...prev,
        `${getPieceName(paintTask.piece)} on ${paintTask.square} does not control ${sq}`,
      ]);
      window.setTimeout(() => setPaintMiss(null), 650);
    }
  };

  // T2: Blind 1-move attack check
  const handleAttackAnswer = useCallback(
    (choseYes: boolean) => {
      if (!started || summary || feedback || tier !== 2) return;
      const elapsed = Date.now() - promptAtRef.current;
      const ok = choseYes === attackTask.canAttack;
      if (settings.soundEffectsEnabled) soundEngine.playChime(ok ? 'correct' : 'wrong');

      const nextCorrect = correct + (ok ? 1 : 0);
      const nextMs = totalMs + elapsed;
      const nextRound = round + 1;
      const nextMistakes = ok ? mistakes : [...mistakes, attackTask.explanation];

      setCorrect(nextCorrect);
      setTotalMs(nextMs);
      setRound(nextRound);
      setMistakes(nextMistakes);
      setFeedback({ ok, msg: attackTask.explanation });

      window.setTimeout(() => {
        if (nextRound >= totalRounds) {
          conclude(totalRounds, nextCorrect, nextMs, nextMistakes);
        } else {
          const nextA = generateBlindAttackCheckTask(pieceChoice);
          setAttackTask(nextA);
          setFeedback(null);
          promptAtRef.current = Date.now();
          speakPrompt(2, pieceChoice, nextA, rankTask);
        }
      }, ok ? 850 : 1600);
    },
    [
      attackTask,
      conclude,
      correct,
      feedback,
      mistakes,
      pieceChoice,
      rankTask,
      round,
      settings.soundEffectsEnabled,
      speakPrompt,
      started,
      summary,
      tier,
      totalMs,
      totalRounds,
    ],
  );

  // T3: Blind rank target
  const handleRankSubmit = useCallback(
    (guess: string) => {
      if (!started || summary || feedback || tier !== 3) return;
      const elapsed = Date.now() - promptAtRef.current;
      const ok = rankTask.validSquares.includes(guess.toLowerCase() as Square);
      if (settings.soundEffectsEnabled) soundEngine.playChime(ok ? 'correct' : 'wrong');

      const nextCorrect = correct + (ok ? 1 : 0);
      const nextMs = totalMs + elapsed;
      const nextRound = round + 1;
      const msg = ok
        ? `Correct — ${getPieceName(rankTask.piece)} on ${rankTask.from} reaches ${guess}.`
        : `${getPieceName(rankTask.piece)} on ${rankTask.from} reaches ${rankTask.validSquares.join(' or ')} on rank ${rankTask.targetRank}.`;
      const nextMistakes = ok ? mistakes : [...mistakes, msg];

      setCorrect(nextCorrect);
      setTotalMs(nextMs);
      setRound(nextRound);
      setMistakes(nextMistakes);
      setFeedback({ ok, msg });

      window.setTimeout(() => {
        if (nextRound >= totalRounds) {
          conclude(totalRounds, nextCorrect, nextMs, nextMistakes);
        } else {
          const nextR = generateBlindRankTargetTask(pieceChoice);
          setRankTask(nextR);
          setFeedback(null);
          promptAtRef.current = Date.now();
          speakPrompt(3, pieceChoice, attackTask, nextR);
        }
      }, ok ? 850 : 1600);
    },
    [
      attackTask,
      conclude,
      correct,
      feedback,
      mistakes,
      pieceChoice,
      rankTask,
      round,
      settings.soundEffectsEnabled,
      speakPrompt,
      started,
      summary,
      tier,
      totalMs,
      totalRounds,
    ],
  );

  const handleVoice = useCallback(
    (raw: string) => {
      if (tier === 2) {
        const b = parseSpokenBinary(raw, 'yesno');
        if (b !== null) handleAttackAnswer(b);
      } else if (tier === 3) {
        const sq = parseSpokenSquare(raw);
        if (sq) handleRankSubmit(sq);
      }
    },
    [handleAttackAnswer, handleRankSubmit, tier],
  );

  const paintHighlights = useMemo(() => {
    const map: Record<string, 'correct' | 'wrong' | 'prompt'> = {
      [paintTask.square]: 'prompt',
    };
    for (const s of painted) map[s] = 'correct';
    if (paintMiss) map[paintMiss] = 'wrong';
    return map;
  }, [paintMiss, paintTask.square, painted]);

  return (
    <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
      <DrillHeader
        title="Piece Footprints"
        subtitle={
          started && !summary
            ? `Tier ${tier} · Round ${round + 1} of ${totalRounds}`
            : 'Ring 2 · Step 2.1'
        }
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <SessionSummary
          drillId="piece-footprints"
          record={summary}
          onRepeat={startSession}
          onDone={onBack}
        />
      ) : !started ? (
        <div className="max-w-xl mx-auto w-full px-4 py-6">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold m-0 text-[var(--ink-primary)]">
                Feel every piece’s live attack field
              </h2>
              <p className="text-sm text-[var(--ink-secondary)] mt-1 m-0">
                Before moving pieces across multiple turns, make 1-move attack reach instantaneous from any square.
              </p>
            </div>

            <TierSelector
              drillId="piece-footprints"
              selectedTier={tier}
              srs={srs}
              onSelectTier={setTier}
            />

            <div>
              <div className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                Piece to train
              </div>
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    ['n', 'Knight'],
                    ['b', 'Bishop'],
                    ['r', 'Rook'],
                    ['q', 'Queen'],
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

            <button
              type="button"
              onClick={startSession}
              className="w-full py-3 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-sm cursor-pointer"
            >
              Start Tier {tier}
            </button>
          </div>
        </div>
      ) : tier === 1 ? (
        <div className="flex-1 max-w-4xl mx-auto w-full px-4 py-4 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6">
          <div className="w-full max-w-[460px]">
            <ChessBoard
              wireframe
              revealedColorSquares={painted}
              pieces={{ [paintTask.square]: { type: paintTask.piece, color: 'w' } }}
              showCoordinates
              highlightSquares={paintHighlights}
              onSquareClick={handlePaintTap}
            />
          </div>

          <div className="w-full max-w-[460px] lg:w-80 bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-bold m-0 text-[var(--ink-primary)]">
              {paintTask.prompt}
            </h3>
            <div className="flex items-center justify-between text-sm pt-2 border-t border-[var(--border-subtle)]">
              <span className="text-[var(--ink-muted)]">Found</span>
              <strong className="text-[var(--accent-ring)]">
                {painted.size} / {paintTask.targets.length}
              </strong>
            </div>
            {paintMiss && (
              <div className="rounded-xl px-3 py-2 text-xs font-medium bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]">
                {getPieceName(paintTask.piece)} on {paintTask.square} does not reach {paintMiss}.
              </div>
            )}
          </div>
        </div>
      ) : tier === 2 ? (
        <div className="flex-1 max-w-xl mx-auto w-full px-4 py-6 flex flex-col justify-between gap-5">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 text-center space-y-4">
            <p className="text-sm text-[var(--ink-secondary)] m-0">
              Can a <strong>{getPieceName(attackTask.piece)}</strong> on{' '}
              <strong className="font-notation text-[var(--ink-primary)]">{attackTask.from}</strong>{' '}
              attack this square in 1 move?
            </p>
            <div className="font-notation text-5xl font-bold text-[var(--ink-primary)] py-1">
              {attackTask.from} → {attackTask.target}
            </div>
            <button
              type="button"
              onClick={() => speakPrompt(2, pieceChoice, attackTask, rankTask)}
              className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-secondary)] px-3 py-1.5 rounded-lg bg-[var(--surface-subtle)] cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              Listen again
            </button>

            {feedback && (
              <>
                <div
                  className={`rounded-xl px-4 py-2.5 text-sm font-medium ${
                    feedback.ok
                      ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                      : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                  }`}
                >
                  {feedback.msg}
                </div>
                <div className="max-w-[240px] mx-auto">
                  <ChessBoard
                    showCoordinates
                    interactive={false}
                    pieces={{ [attackTask.from]: { type: attackTask.piece, color: 'w' } }}
                    highlightSquares={{
                      ...Object.fromEntries(attackTask.raySquares.map((s) => [s, 'anchor' as const])),
                      [attackTask.target]: feedback.ok ? 'correct' : 'wrong',
                    }}
                  />
                </div>
              </>
            )}
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={Boolean(feedback)}
                onClick={() => handleAttackAnswer(false)}
                className="py-4 rounded-xl font-semibold text-base border bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)] cursor-pointer"
              >
                No
              </button>
              <button
                type="button"
                disabled={Boolean(feedback)}
                onClick={() => handleAttackAnswer(true)}
                className="py-4 rounded-xl font-semibold text-base border bg-[var(--accent-ring)] text-white border-[var(--accent-ring)] cursor-pointer"
              >
                Yes
              </button>
            </div>
            <VoiceControl onTranscript={handleVoice} hint='Say "Yes" or "No"' />
          </div>
        </div>
      ) : (
        <div className="flex-1 max-w-xl mx-auto w-full px-4 py-6 flex flex-col justify-between gap-4">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 text-center space-y-3">
            <p className="text-sm text-[var(--ink-secondary)] m-0">{rankTask.prompt}</p>
            <div className="font-notation text-4xl font-bold text-[var(--ink-primary)] py-1">
              {getPieceName(rankTask.piece)} {rankTask.from} → Rank {rankTask.targetRank}
            </div>
            {feedback && (
              <>
                <div
                  className={`rounded-xl px-4 py-2.5 text-sm font-medium ${
                    feedback.ok
                      ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                      : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                  }`}
                >
                  {feedback.msg}
                </div>
                <div className="max-w-[230px] mx-auto">
                  <ChessBoard
                    showCoordinates
                    interactive={false}
                    pieces={{ [rankTask.from]: { type: rankTask.piece, color: 'w' } }}
                    highlightSquares={Object.fromEntries(
                      rankTask.validSquares.map((s) => [s, 'correct' as const]),
                    )}
                  />
                </div>
              </>
            )}
          </div>

          <div className="space-y-3">
            <SanKeypad
              mode="square"
              disabled={Boolean(feedback)}
              onSubmit={handleRankSubmit}
              placeholder={`Tap a reachable square on rank ${rankTask.targetRank}`}
            />
            <VoiceControl onTranscript={handleVoice} hint='Say the square (e.g. "b5")' />
          </div>
        </div>
      )}
    </div>
  );
}
