import { useCallback, useEffect, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { ShieldAlert, Route, Volume2 } from 'lucide-react';
import type {
  DrillSrsState,
  PieceType,
  SessionRecord,
  TierLevel,
  UserSettings,
  VisibilityMode,
} from '../types/chess';
import { getPieceName, pieceReachableSquares } from '../engine/chessHelpers';
import {
  generateBinaryGeometryQuestion,
  generateCollidingPiecesTask,
  generatePathfinderTask,
  type BinaryGeometryQuestion,
  type CollidingPiecesTask,
  type PathfinderTask,
} from '../engine/drillGenerators';
import { parseSpokenBinary, parseSpokenSquare } from '../engine/voiceParser';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard, type BoardPiece } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { SanKeypad } from '../components/SanKeypad';
import { SessionSummary } from '../components/SessionSummary';
import { TierSelector } from '../components/TierSelector';
import { VoiceControl } from '../components/VoiceControl';

interface PathfinderDrillProps {
  mode: 'shortest-path' | 'safe-navigation';
  settings: UserSettings;
  srs?: DrillSrsState;
  initialTier?: TierLevel;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
}

const PATH_ROUNDS = 6;
const KNIGHT2_ROUNDS = 12;
const COLLIDE_ROUNDS = 8;

export function PathfinderDrill({
  mode,
  settings,
  srs,
  initialTier,
  onComplete,
  onBack,
  onToggleAudio,
}: PathfinderDrillProps) {
  const isSafe = mode === 'safe-navigation';
  const defaultTier: TierLevel = initialTier ?? srs?.recommendedTier ?? 1;
  const [tier, setTier] = useState<TierLevel>(defaultTier);
  const [pieceChoice, setPieceChoice] = useState<PieceType>('n');
  const [started, setStarted] = useState(false);

  // Path task (Shortest Path T1/T2, Safe Navigation T1/T3)
  const [task, setTask] = useState<PathfinderTask>(() =>
    generatePathfinderTask(mode, 'n', 1),
  );
  const [currentSq, setCurrentSq] = useState<Square>(task.start);
  const [visited, setVisited] = useState<Square[]>([task.start]);
  const [flashEnemyVisible, setFlashEnemyVisible] = useState(false);

  // Embedded T3 of Shortest Path: 2-Move Knight Reach
  const [knightQ, setKnightQ] = useState<BinaryGeometryQuestion>(() =>
    generateBinaryGeometryQuestion('two-knights', {}),
  );

  // Embedded T2 of Safe Navigation: Colliding Pieces
  const [collideTask, setCollideTask] = useState<CollidingPiecesTask>(() =>
    generateCollidingPiecesTask(),
  );

  const [round, setRound] = useState(0);
  const [cleanSolves, setCleanSolves] = useState(0);
  const [roundFailed, setRoundFailed] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [revealDanger, setRevealDanger] = useState(false);
  const [totalMs, setTotalMs] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  const startedAtRef = useRef(Date.now());
  const roundAtRef = useRef(Date.now());
  const flashTimerRef = useRef<number | null>(null);

  const isKnight2Mode = !isSafe && tier === 3;
  const isCollideMode = isSafe && tier === 2;
  const totalRounds = isKnight2Mode
    ? KNIGHT2_ROUNDS
    : isCollideMode
      ? COLLIDE_ROUNDS
      : PATH_ROUNDS;

  const effectiveVisibility: VisibilityMode =
    isSafe && tier === 3 ? 'blank' : !isSafe && tier === 2 ? 'blank' : 'normal';
  const useWireframe = !isSafe && tier === 1;

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      soundEngine.stopSpeech();
    };
  }, []);

  const loadPathRound = useCallback(
    (p: PieceType, activeTier: TierLevel) => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      const enemies = isSafe ? (activeTier === 3 ? 2 : 1) : 0;
      const next = generatePathfinderTask(mode, p, enemies);
      setTask(next);
      setCurrentSq(next.start);
      setVisited([next.start]);
      setRoundFailed(false);
      setStatusMsg(null);
      setRevealDanger(false);
      roundAtRef.current = Date.now();

      // Safe Nav Tier 1: Flash enemy visibly for 3 seconds, then hide it!
      if (isSafe && activeTier === 1) {
        setFlashEnemyVisible(true);
        flashTimerRef.current = window.setTimeout(() => {
          setFlashEnemyVisible(false);
        }, 3000);
      } else {
        setFlashEnemyVisible(false);
      }

      if (settings.audioEnabled) {
        const pieceClip = getPieceName(next.piece).toLowerCase();
        void soundEngine.playClips(
          [pieceClip, 'from', next.start, 'to', next.target],
          settings.speechRate,
        );
      }
    },
    [isSafe, mode, settings.audioEnabled, settings.speechRate],
  );

  const startSession = () => {
    void soundEngine.preload();
    setSummary(null);
    setRound(0);
    setCleanSolves(0);
    setTotalMs(0);
    setMistakes([]);
    setStatusMsg(null);
    setRevealDanger(false);
    startedAtRef.current = Date.now();
    roundAtRef.current = Date.now();
    setStarted(true);

    if (isKnight2Mode) {
      const q = generateBinaryGeometryQuestion('two-knights', {});
      setKnightQ(q);
      if (settings.audioEnabled && q.squares.length === 2) {
        void soundEngine.speakTwoSquares(q.squares[0], q.squares[1], settings.speechRate);
      }
    } else if (isCollideMode) {
      const c = generateCollidingPiecesTask();
      setCollideTask(c);
      if (settings.audioEnabled) {
        void soundEngine.playClips(
          [
            getPieceName(c.p1.type).toLowerCase(),
            'on',
            c.p1.square,
            'and',
            getPieceName(c.p2.type).toLowerCase(),
            'on',
            c.p2.square,
          ],
          settings.speechRate,
        );
      }
    } else {
      loadPathRound(pieceChoice, tier);
    }
  };

  const conclude = useCallback(
    (right: number, msSum: number, notes: string[]) => {
      const rec: SessionRecord = {
        id: crypto.randomUUID(),
        drillId: mode,
        stage: 2,
        tier,
        startedAt: startedAtRef.current,
        completedAt: Date.now(),
        durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
        attempts: totalRounds,
        correct: right,
        accuracy: right / totalRounds,
        avgResponseMs: Math.round(msSum / totalRounds),
        visibilityMode: effectiveVisibility,
        mistakeNotes: notes,
      };
      setSummary(rec);
      onComplete(rec);
    },
    [effectiveVisibility, mode, onComplete, tier, totalRounds],
  );

  // Path round completion
  const finishPathRound = useCallback(
    (wasClean: boolean, note?: string) => {
      const elapsed = Date.now() - roundAtRef.current;
      const nextClean = cleanSolves + (wasClean ? 1 : 0);
      const nextMs = totalMs + elapsed;
      const nextRound = round + 1;
      const nextMistakes = note ? [...mistakes, note] : mistakes;

      setCleanSolves(nextClean);
      setTotalMs(nextMs);
      setRound(nextRound);
      setMistakes(nextMistakes);
      setRevealDanger(true);

      window.setTimeout(() => {
        if (nextRound >= totalRounds) {
          conclude(nextClean, nextMs, nextMistakes);
        } else {
          loadPathRound(pieceChoice, tier);
        }
      }, wasClean ? 950 : 1850);
    },
    [cleanSolves, conclude, loadPathRound, mistakes, pieceChoice, round, tier, totalMs, totalRounds],
  );

  const attemptStep = useCallback(
    (sq: Square) => {
      if (!started || summary || revealDanger || isKnight2Mode || isCollideMode) return;
      const occupied = new Set(task.enemies.map((e) => e.square));
      const reachable = pieceReachableSquares(task.piece, currentSq, occupied);

      if (!reachable.includes(sq)) {
        if (settings.soundEffectsEnabled) soundEngine.playChime('wrong');
        setStatusMsg(`${getPieceName(task.piece)} cannot legally move from ${currentSq} to ${sq}.`);
        return;
      }

      if (isSafe && task.attackedSquares.has(sq)) {
        if (settings.soundEffectsEnabled) soundEngine.playChime('wrong');
        setRoundFailed(true);
        setStatusMsg(`Attacked on ${sq}! Safe route: ${task.optimalPath.join(' → ')}.`);
        finishPathRound(false, `Stepped into enemy ray on ${sq} (${task.start} → ${task.target})`);
        return;
      }

      const nextVisited = [...visited, sq];
      const movesUsed = nextVisited.length - 1;
      setCurrentSq(sq);
      setVisited(nextVisited);

      if (sq === task.target) {
        const isOptimal = !roundFailed && movesUsed <= task.optimalMoves;
        if (settings.soundEffectsEnabled) soundEngine.playChime(isOptimal ? 'correct' : 'move');
        setStatusMsg(
          isOptimal
            ? `Reached ${task.target} in ${movesUsed} moves (optimal)!`
            : `Reached ${task.target} in ${movesUsed} moves (optimal was ${task.optimalMoves}: ${task.optimalPath.join(' → ')}).`,
        );
        finishPathRound(
          isOptimal,
          isOptimal ? undefined : `${task.start} → ${task.target}: ${movesUsed} vs optimal ${task.optimalMoves}`,
        );
      } else {
        if (settings.soundEffectsEnabled) soundEngine.playChime('move');
        setStatusMsg(`Moved to ${sq} (${movesUsed} / ${task.optimalMoves} optimal moves).`);
      }
    },
    [
      currentSq,
      finishPathRound,
      isCollideMode,
      isKnight2Mode,
      isSafe,
      revealDanger,
      roundFailed,
      settings.soundEffectsEnabled,
      started,
      summary,
      task,
      visited,
    ],
  );

  // T3 Shortest Path: 2-Move Knight Reach answer
  const handleKnight2Answer = useCallback(
    (choseYes: boolean) => {
      if (!started || summary || revealDanger || !isKnight2Mode) return;
      const elapsed = Date.now() - roundAtRef.current;
      const ok = choseYes === knightQ.expected;
      if (settings.soundEffectsEnabled) soundEngine.playChime(ok ? 'correct' : 'wrong');

      const nextClean = cleanSolves + (ok ? 1 : 0);
      const nextMs = totalMs + elapsed;
      const nextRound = round + 1;
      const nextMistakes = ok ? mistakes : [...mistakes, knightQ.explanation];

      setCleanSolves(nextClean);
      setTotalMs(nextMs);
      setRound(nextRound);
      setMistakes(nextMistakes);
      setRoundFailed(!ok);
      setStatusMsg(knightQ.explanation);
      setRevealDanger(true);

      window.setTimeout(() => {
        if (nextRound >= totalRounds) {
          conclude(nextClean, nextMs, nextMistakes);
        } else {
          const nextQ = generateBinaryGeometryQuestion('two-knights', {});
          setKnightQ(nextQ);
          setRevealDanger(false);
          setStatusMsg(null);
          roundAtRef.current = Date.now();
          if (settings.audioEnabled && nextQ.squares.length === 2) {
            void soundEngine.speakTwoSquares(nextQ.squares[0], nextQ.squares[1], settings.speechRate);
          }
        }
      }, ok ? 850 : 1550);
    },
    [
      cleanSolves,
      conclude,
      isKnight2Mode,
      knightQ,
      mistakes,
      revealDanger,
      round,
      settings.audioEnabled,
      settings.soundEffectsEnabled,
      settings.speechRate,
      started,
      summary,
      totalMs,
      totalRounds,
    ],
  );

  // T2 Safe Nav: Colliding Pieces answer
  const handleCollideAnswer = useCallback(
    (guess: string) => {
      if (!started || summary || revealDanger || !isCollideMode) return;
      const elapsed = Date.now() - roundAtRef.current;
      const ok = collideTask.validSquares.includes(guess.toLowerCase() as Square);
      if (settings.soundEffectsEnabled) soundEngine.playChime(ok ? 'correct' : 'wrong');

      const nextClean = cleanSolves + (ok ? 1 : 0);
      const nextMs = totalMs + elapsed;
      const nextRound = round + 1;
      const msg = ok
        ? `Correct — both reach ${guess}.`
        : `Missed — shared square(s): ${collideTask.validSquares.join(', ')}.`;
      const nextMistakes = ok ? mistakes : [...mistakes, msg];

      setCleanSolves(nextClean);
      setTotalMs(nextMs);
      setRound(nextRound);
      setMistakes(nextMistakes);
      setRoundFailed(!ok);
      setStatusMsg(msg);
      setRevealDanger(true);

      window.setTimeout(() => {
        if (nextRound >= totalRounds) {
          conclude(nextClean, nextMs, nextMistakes);
        } else {
          const nextC = generateCollidingPiecesTask();
          setCollideTask(nextC);
          setRevealDanger(false);
          setStatusMsg(null);
          roundAtRef.current = Date.now();
          if (settings.audioEnabled) {
            void soundEngine.playClips(
              [
                getPieceName(nextC.p1.type).toLowerCase(),
                'on',
                nextC.p1.square,
                'and',
                getPieceName(nextC.p2.type).toLowerCase(),
                'on',
                nextC.p2.square,
              ],
              settings.speechRate,
            );
          }
        }
      }, ok ? 900 : 1650);
    },
    [
      cleanSolves,
      collideTask,
      conclude,
      isCollideMode,
      mistakes,
      revealDanger,
      round,
      settings.audioEnabled,
      settings.soundEffectsEnabled,
      settings.speechRate,
      started,
      summary,
      totalMs,
      totalRounds,
    ],
  );

  const handleVoice = useCallback(
    (raw: string) => {
      if (isKnight2Mode) {
        const b = parseSpokenBinary(raw, 'yesno');
        if (b !== null) handleKnight2Answer(b);
      } else if (isCollideMode) {
        const sq = parseSpokenSquare(raw);
        if (sq) handleCollideAnswer(sq);
      } else {
        const sq = parseSpokenSquare(raw);
        if (sq) attemptStep(sq);
      }
    },
    [attemptStep, handleCollideAnswer, handleKnight2Answer, isCollideMode, isKnight2Mode],
  );

  // Build path board state
  const boardPieces: Record<string, BoardPiece> = {
    [currentSq]: { type: task.piece, color: 'w' },
  };
  for (const e of task.enemies) {
    if (revealDanger || flashEnemyVisible) {
      boardPieces[e.square] = { type: e.type, color: 'b' };
    }
  }

  const highlights: Record<string, 'target' | 'danger' | 'path' | 'correct'> = {
    [task.target]: 'target',
  };
  visited.slice(0, -1).forEach((s) => {
    highlights[s] = 'path';
  });
  if (revealDanger || flashEnemyVisible) {
    for (const d of task.attackedSquares) highlights[d] = 'danger';
  }
  if (revealDanger) {
    for (const opt of task.optimalPath) highlights[opt] = 'correct';
  }

  const displayVis: VisibilityMode = revealDanger ? 'normal' : effectiveVisibility;

  return (
    <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
      <DrillHeader
        title={isSafe ? 'Rays & Safe Navigation' : 'Shortest Path & Orbits'}
        subtitle={
          started && !summary
            ? `Tier ${tier} · Round ${round + 1} of ${totalRounds}`
            : isSafe
              ? 'Ring 2 · Step 2.4'
              : 'Ring 2 · Step 2.3'
        }
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <SessionSummary
          drillId={mode}
          record={summary}
          onRepeat={startSession}
          onDone={onBack}
        />
      ) : !started ? (
        <div className="max-w-xl mx-auto w-full px-4 py-6">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]">
                {isSafe ? <ShieldAlert className="w-5 h-5" /> : <Route className="w-5 h-5" />}
              </div>
              <div>
                <h2 className="text-lg font-bold m-0 text-[var(--ink-primary)]">
                  {isSafe
                    ? 'Track enemy rays and intersecting squares'
                    : 'Find minimum-move routes and 2-move knight orbits'}
                </h2>
                <p className="text-sm text-[var(--ink-secondary)] mt-1 m-0">
                  {isSafe
                    ? 'Start by memorizing a 3-second flashed enemy ray, then solve blind piece collisions, then cross a 2-enemy blind minefield.'
                    : 'Plan minimum-move routes on a wireframe grid, graduate to an empty board, then master instant 2-move knight reach.'}
                </p>
              </div>
            </div>

            <TierSelector
              drillId={mode}
              selectedTier={tier}
              srs={srs}
              onSelectTier={setTier}
            />

            {!isKnight2Mode && !isCollideMode && (
              <div>
                <div className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Your piece
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {(
                    [
                      ['n', 'Knight'],
                      ['b', 'Bishop'],
                      ['r', 'Rook'],
                      ['k', 'King'],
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
            )}

            <button
              type="button"
              onClick={startSession}
              className="w-full py-3 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-sm cursor-pointer"
            >
              Start Tier {tier} ({totalRounds} rounds)
            </button>
          </div>
        </div>
      ) : isKnight2Mode ? (
        <div className="flex-1 max-w-xl mx-auto w-full px-4 py-6 flex flex-col justify-between gap-5">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 text-center space-y-4">
            <p className="text-sm text-[var(--ink-secondary)] m-0">
              Can a Knight travel between these two squares in exactly 2 moves?
            </p>
            <div className="font-notation text-5xl font-bold text-[var(--ink-primary)] py-2">
              {knightQ.squares[0]} / {knightQ.squares[1]}
            </div>
            {statusMsg && (
              <div
                className={`rounded-xl px-4 py-2.5 text-sm font-medium ${
                  !roundFailed
                    ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                    : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                }`}
              >
                {statusMsg}
              </div>
            )}
          </div>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={revealDanger}
                onClick={() => handleKnight2Answer(false)}
                className="py-4 rounded-xl font-semibold text-base border bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)] cursor-pointer"
              >
                No
              </button>
              <button
                type="button"
                disabled={revealDanger}
                onClick={() => handleKnight2Answer(true)}
                className="py-4 rounded-xl font-semibold text-base border bg-[var(--accent-ring)] text-white border-[var(--accent-ring)] cursor-pointer"
              >
                Yes
              </button>
            </div>
            <VoiceControl onTranscript={handleVoice} hint='Say "Yes" or "No"' />
          </div>
        </div>
      ) : isCollideMode ? (
        <div className="flex-1 max-w-xl mx-auto w-full px-4 py-6 flex flex-col justify-between gap-4">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 text-center space-y-4">
            <p className="text-sm text-[var(--ink-secondary)] m-0">
              Name any square both pieces can legally reach in one move.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[var(--surface-subtle)] p-4">
                <div className="text-xs text-[var(--ink-muted)]">Piece 1</div>
                <div className="text-lg font-bold text-[var(--ink-primary)]">
                  {getPieceName(collideTask.p1.type)}
                </div>
                <div className="font-notation text-2xl font-bold text-[var(--accent-ring)]">
                  {collideTask.p1.square}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--surface-subtle)] p-4">
                <div className="text-xs text-[var(--ink-muted)]">Piece 2</div>
                <div className="text-lg font-bold text-[var(--ink-primary)]">
                  {getPieceName(collideTask.p2.type)}
                </div>
                <div className="font-notation text-2xl font-bold text-[var(--accent-ring)]">
                  {collideTask.p2.square}
                </div>
              </div>
            </div>
            {statusMsg && (
              <>
                <div
                  className={`rounded-xl px-4 py-2.5 text-sm font-medium ${
                    !roundFailed
                      ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                      : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                  }`}
                >
                  {statusMsg}
                </div>
                <div className="max-w-[230px] mx-auto">
                  <ChessBoard
                    showCoordinates
                    interactive={false}
                    pieces={{
                      [collideTask.p1.square]: { type: collideTask.p1.type, color: 'w' },
                      [collideTask.p2.square]: { type: collideTask.p2.type, color: 'b' },
                    }}
                    highlightSquares={Object.fromEntries(
                      collideTask.validSquares.map((s) => [s, 'correct' as const]),
                    )}
                  />
                </div>
              </>
            )}
          </div>
          <div className="space-y-3">
            <SanKeypad
              mode="square"
              disabled={revealDanger}
              onSubmit={handleCollideAnswer}
              placeholder="Tap intersecting square"
            />
            <VoiceControl onTranscript={handleVoice} hint='Say a shared square (e.g. "c3")' />
          </div>
        </div>
      ) : (
        <div className="flex-1 max-w-4xl mx-auto w-full px-4 py-4 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6">
          <div className="w-full max-w-[460px]">
            <ChessBoard
              wireframe={useWireframe && !revealDanger}
              pieces={boardPieces}
              visibility={displayVis}
              showCoordinates={settings.showCoordinates || useWireframe}
              selectedSquare={currentSq}
              highlightSquares={highlights}
              onSquareClick={attemptStep}
              disabled={revealDanger}
            />
          </div>

          <div className="w-full max-w-[460px] lg:w-80 flex flex-col gap-3">
            <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold text-[var(--ink-primary)]">
                  White {getPieceName(task.piece)}:{' '}
                  <span className="font-notation text-[var(--accent-ring)]">{currentSq}</span> →{' '}
                  <span className="font-notation text-[var(--accent-amber)]">{task.target}</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void soundEngine.playClips(
                      [getPieceName(task.piece).toLowerCase(), 'from', currentSq, 'to', task.target],
                      settings.speechRate,
                    )
                  }
                  className="p-1.5 rounded-md bg-[var(--surface-subtle)] text-[var(--ink-secondary)] cursor-pointer"
                  aria-label="Repeat prompt"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="text-xs text-[var(--ink-secondary)]">
                Optimal: <strong className="text-[var(--ink-primary)]">{task.optimalMoves} moves</strong> · Used:{' '}
                <strong className="text-[var(--ink-primary)]">{visited.length - 1}</strong>
              </div>

              {task.enemies.length > 0 && (
                <div className="pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--accent-coral)] font-medium">
                  {flashEnemyVisible
                    ? 'Memorize enemy rays (hiding in 3s): '
                    : 'Hidden enemy rays to avoid: '}
                  {task.enemies
                    .map((e) => `Black ${getPieceName(e.type)} on ${e.square}`)
                    .join(' & ')}
                </div>
              )}

              {statusMsg && (
                <div
                  className={`rounded-xl px-3 py-2 text-xs font-medium ${
                    roundFailed
                      ? 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                      : 'bg-[var(--surface-subtle)] text-[var(--ink-primary)]'
                  }`}
                >
                  {statusMsg}
                </div>
              )}
            </div>

            <SanKeypad
              mode="square"
              disabled={revealDanger}
              onSubmit={(sq) => attemptStep(sq as Square)}
              placeholder="Tap next square or board"
            />
            <VoiceControl onTranscript={handleVoice} hint='Speak destination square (e.g. "d3")' />
          </div>
        </div>
      )}
    </div>
  );
}
