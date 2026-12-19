import { useCallback, useEffect, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { ShieldAlert, Route } from 'lucide-react';
import type { PieceType, SessionRecord, UserSettings, VisibilityMode } from '../types/chess';
import { getPieceName, pieceReachableSquares } from '../engine/chessHelpers';
import { generatePathfinderTask, type PathfinderTask } from '../engine/drillGenerators';
import { parseSpokenSquare } from '../engine/voiceParser';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard, type BoardPiece } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { SanKeypad } from '../components/SanKeypad';
import { SessionSummary } from '../components/SessionSummary';
import { VoiceControl } from '../components/VoiceControl';

interface PathfinderDrillProps {
  mode: 'shortest-path' | 'safe-navigation';
  settings: UserSettings;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
}

const TOTAL_ROUNDS = 6;

export function PathfinderDrill({
  mode,
  settings,
  onComplete,
  onBack,
  onToggleAudio,
}: PathfinderDrillProps) {
  const isSafe = mode === 'safe-navigation';
  const [pieceChoice, setPieceChoice] = useState<PieceType>('n');
  const [enemyCount, setEnemyCount] = useState<number>(1);
  const [visibility, setVisibility] = useState<VisibilityMode>('normal');
  const [started, setStarted] = useState(false);

  const [task, setTask] = useState<PathfinderTask>(() =>
    generatePathfinderTask(mode, 'n', 1),
  );
  const [currentSq, setCurrentSq] = useState<Square>(task.start);
  const [visited, setVisited] = useState<Square[]>([task.start]);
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

  const loadRound = useCallback(
    (p: PieceType, enemies: number) => {
      const next = generatePathfinderTask(mode, p, enemies);
      setTask(next);
      setCurrentSq(next.start);
      setVisited([next.start]);
      setRoundFailed(false);
      setStatusMsg(null);
      setRevealDanger(false);
      roundAtRef.current = Date.now();
      if (settings.audioEnabled) {
        const pieceClip = getPieceName(next.piece).toLowerCase();
        void soundEngine.playClips([pieceClip, 'from', next.start, 'to', next.target], settings.speechRate);
      }
    },
    [mode, settings.audioEnabled, settings.speechRate],
  );

  useEffect(() => {
    return () => soundEngine.stopSpeech();
  }, []);

  const startSession = () => {
    void soundEngine.preload();
    setSummary(null);
    setRound(0);
    setCleanSolves(0);
    setTotalMs(0);
    setMistakes([]);
    startedAtRef.current = Date.now();
    setStarted(true);
    loadRound(pieceChoice, enemyCount);
  };

  const finishRound = useCallback(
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

      setTimeout(() => {
        if (nextRound >= TOTAL_ROUNDS) {
          const rec: SessionRecord = {
            id: crypto.randomUUID(),
            drillId: mode,
            stage: 2,
            startedAt: startedAtRef.current,
            completedAt: Date.now(),
            durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
            attempts: TOTAL_ROUNDS,
            correct: nextClean,
            accuracy: nextClean / TOTAL_ROUNDS,
            avgResponseMs: Math.round(nextMs / TOTAL_ROUNDS),
            visibilityMode: visibility,
            mistakeNotes: nextMistakes,
          };
          setSummary(rec);
          onComplete(rec);
        } else {
          loadRound(pieceChoice, enemyCount);
        }
      }, wasClean ? 900 : 1800);
    },
    [cleanSolves, enemyCount, loadRound, mistakes, mode, onComplete, pieceChoice, round, totalMs, visibility],
  );

  const attemptStep = useCallback(
    (sq: Square) => {
      if (!started || summary || revealDanger) return;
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
        setStatusMsg(
          `Attacked on ${sq}! Optimal safe path was ${task.optimalPath.join(' → ')}.`,
        );
        finishRound(
          false,
          `Stepped into enemy attack on ${sq} (${task.start} → ${task.target})`,
        );
        return;
      }

      const nextVisited = [...visited, sq];
      const movesUsed = nextVisited.length - 1;
      setCurrentSq(sq);
      setVisited(nextVisited);

      if (sq === task.target) {
        const isOptimal = !roundFailed && movesUsed <= task.optimalMoves;
        if (settings.soundEffectsEnabled) {
          soundEngine.playChime(isOptimal ? 'correct' : 'move');
        }
        setStatusMsg(
          isOptimal
            ? `Reached ${task.target} in ${movesUsed} moves (optimal)!`
            : `Reached ${task.target} in ${movesUsed} moves (shortest was ${task.optimalMoves}: ${task.optimalPath.join(' → ')}).`,
        );
        finishRound(
          isOptimal,
          isOptimal
            ? undefined
            : `${task.start} → ${task.target}: used ${movesUsed} moves vs optimal ${task.optimalMoves}`,
        );
      } else {
        if (settings.soundEffectsEnabled) soundEngine.playChime('move');
        setStatusMsg(`Moved to ${sq} (${movesUsed} / ${task.optimalMoves} optimal moves).`);
      }
    },
    [
      currentSq,
      finishRound,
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

  const handleVoice = useCallback(
    (raw: string) => {
      const sq = parseSpokenSquare(raw);
      if (sq) attemptStep(sq);
    },
    [attemptStep],
  );

  // Build board state
  const boardPieces: Record<string, BoardPiece> = {
    [currentSq]: { type: task.piece, color: 'w' },
  };
  for (const e of task.enemies) {
    boardPieces[e.square] = { type: e.type, color: 'b' };
  }

  const highlights: Record<string, 'target' | 'danger' | 'path' | 'correct'> = {
    [task.target]: 'target',
  };
  visited.slice(0, -1).forEach((s) => {
    highlights[s] = 'path';
  });
  if (revealDanger) {
    for (const d of task.attackedSquares) {
      highlights[d] = 'danger';
    }
    for (const opt of task.optimalPath) {
      highlights[opt] = 'correct';
    }
  }

  const effectiveVis: VisibilityMode = revealDanger ? 'normal' : visibility;

  return (
    <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
      <DrillHeader
        title={isSafe ? 'Safe Navigation' : 'Shortest Path'}
        subtitle={
          started && !summary
            ? `Round ${round + 1} of ${TOTAL_ROUNDS} · Optimal: ${task.optimalMoves} moves`
            : 'Stage 2 · Piece Geometry & Rays'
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
        <div className="max-w-lg mx-auto w-full px-4 py-8">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]">
                {isSafe ? <ShieldAlert className="w-5 h-5" /> : <Route className="w-5 h-5" />}
              </div>
              <div>
                <h2 className="text-lg font-bold m-0 text-[var(--ink-primary)]">
                  {isSafe ? 'Navigate past enemy attack rays' : 'Find the minimum-move route'}
                </h2>
                <p className="text-sm text-[var(--ink-secondary)] mt-1 m-0">
                  {isSafe
                    ? 'Move your piece to the target square in the fewest moves without stepping on any square controlled by Black.'
                    : 'Reach the target square in the shortest number of legal moves. Switch to Blank Board to visualize purely in your head.'}
                </p>
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">Your piece</div>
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

            {isSafe && (
              <div>
                <div className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Enemy pieces guarding rays
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[1, 2].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setEnemyCount(n)}
                      className={`py-2 rounded-lg text-sm font-medium border cursor-pointer ${
                        enemyCount === n
                          ? 'bg-[var(--accent-ring)] text-white border-[var(--accent-ring)]'
                          : 'bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)]'
                      }`}
                    >
                      {n} enemy {n === 1 ? 'piece' : 'pieces'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                Board visibility
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['normal', 'Visible pieces'],
                    ['blank', 'Blank board (blindfold)'],
                  ] as const
                ).map(([vis, label]) => (
                  <button
                    key={vis}
                    type="button"
                    onClick={() => setVisibility(vis)}
                    className={`py-2 rounded-lg text-sm font-medium border cursor-pointer ${
                      visibility === vis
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
              Start {TOTAL_ROUNDS}-round drill
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 max-w-4xl mx-auto w-full px-4 py-4 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6">
          <div className="w-full max-w-[460px]">
            <ChessBoard
              pieces={boardPieces}
              visibility={effectiveVis}
              showCoordinates={settings.showCoordinates}
              selectedSquare={currentSq}
              highlightSquares={highlights}
              onSquareClick={attemptStep}
              disabled={revealDanger}
            />
          </div>

          <div className="w-full max-w-[460px] lg:w-80 flex flex-col gap-3">
            <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-4 space-y-2.5">
              <div className="text-sm font-semibold text-[var(--ink-primary)]">
                Move White {getPieceName(task.piece)} from{' '}
                <span className="font-notation text-[var(--accent-ring)]">{currentSq}</span> to{' '}
                <span className="font-notation text-[var(--accent-amber)]">{task.target}</span>
              </div>
              <div className="text-xs text-[var(--ink-secondary)]">
                Target distance: <strong className="text-[var(--ink-primary)]">{task.optimalMoves} moves</strong> · Used:{' '}
                <strong className="text-[var(--ink-primary)]">{visited.length - 1}</strong>
              </div>

              {task.enemies.length > 0 && (
                <div className="pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--accent-coral)] font-medium">
                  Avoid attacks from:{' '}
                  {task.enemies
                    .map((e) => `Black ${getPieceName(e.type)} on ${e.square}`)
                    .join(' and ')}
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
            <VoiceControl
              onTranscript={handleVoice}
              hint='Speak next destination square (e.g. "d3")'
            />
          </div>
        </div>
      )}
    </div>
  );
}
