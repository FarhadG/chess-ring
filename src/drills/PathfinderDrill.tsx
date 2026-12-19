import { useCallback, useEffect, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { Volume2 } from 'lucide-react';
import type {
  DrillId,
  PieceType,
  SessionRecord,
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
import { VoiceControl } from '../components/VoiceControl';

type SubVariant = 'primary' | 'alt1' | 'alt2';

interface PathfinderDrillProps {
  mode: 'shortest-path' | 'safe-navigation';
  settings: UserSettings;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
  onNextStep?: (nextId: DrillId) => void;
}

const PATH_ROUNDS = 6;
const KNIGHT2_ROUNDS = 12;
const COLLIDE_ROUNDS = 8;

export function PathfinderDrill({
  mode,
  settings,
  onComplete,
  onBack,
  onToggleAudio,
  onNextStep,
}: PathfinderDrillProps) {
  const isSafe = mode === 'safe-navigation';
  const [variant, setVariant] = useState<SubVariant>('primary');
  const [pieceChoice, setPieceChoice] = useState<PieceType>('n');

  const [task, setTask] = useState<PathfinderTask>(() =>
    generatePathfinderTask(mode, 'n', isSafe ? 1 : 0),
  );
  const [currentSq, setCurrentSq] = useState<Square>(task.start);
  const [visited, setVisited] = useState<Square[]>([task.start]);
  const [flashEnemyVisible, setFlashEnemyVisible] = useState(isSafe);

  const [knightQ, setKnightQ] = useState<BinaryGeometryQuestion>(() =>
    generateBinaryGeometryQuestion('two-knights', {}),
  );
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

  const isKnight2Mode = !isSafe && variant === 'alt2';
  const isCollideMode = isSafe && variant === 'alt1';
  const totalRounds = isKnight2Mode
    ? KNIGHT2_ROUNDS
    : isCollideMode
      ? COLLIDE_ROUNDS
      : PATH_ROUNDS;

  const effectiveVisibility: VisibilityMode =
    isSafe && variant === 'alt2' ? 'blank' : !isSafe && variant === 'alt1' ? 'blank' : 'normal';
  const useWireframe = !isSafe && variant === 'primary';

  const loadPathRound = useCallback(
    (p: PieceType, v: SubVariant) => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      const enemies = isSafe ? (v === 'alt2' ? 2 : 1) : 0;
      const next = generatePathfinderTask(mode, p, enemies);
      setTask(next);
      setCurrentSq(next.start);
      setVisited([next.start]);
      setRoundFailed(false);
      setStatusMsg(null);
      setRevealDanger(false);
      roundAtRef.current = Date.now();

      if (isSafe && v === 'primary') {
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

  useEffect(() => {
    void soundEngine.preload().then(() => loadPathRound('n', 'primary'));
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      soundEngine.stopSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const resetSession = (nextVariant = variant, nextPiece = pieceChoice) => {
    void soundEngine.preload();
    setVariant(nextVariant);
    setPieceChoice(nextPiece);
    setSummary(null);
    setRound(0);
    setCleanSolves(0);
    setTotalMs(0);
    setMistakes([]);
    setStatusMsg(null);
    setRevealDanger(false);
    startedAtRef.current = Date.now();
    roundAtRef.current = Date.now();

    if (!isSafe && nextVariant === 'alt2') {
      const q = generateBinaryGeometryQuestion('two-knights', {});
      setKnightQ(q);
      if (settings.audioEnabled && q.squares.length === 2) {
        void soundEngine.speakTwoSquares(q.squares[0], q.squares[1], settings.speechRate);
      }
    } else if (isSafe && nextVariant === 'alt1') {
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
      loadPathRound(nextPiece, nextVariant);
    }
  };

  const conclude = useCallback(
    (right: number, msSum: number, notes: string[]) => {
      const rec: SessionRecord = {
        id: crypto.randomUUID(),
        drillId: mode,
        stage: 2,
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
    [effectiveVisibility, mode, onComplete, totalRounds],
  );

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
          loadPathRound(pieceChoice, variant);
        }
      }, wasClean ? 950 : 1850);
    },
    [cleanSolves, conclude, loadPathRound, mistakes, pieceChoice, round, totalMs, totalRounds, variant],
  );

  const attemptStep = useCallback(
    (sq: Square) => {
      if (summary || revealDanger || isKnight2Mode || isCollideMode) return;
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
      summary,
      task,
      visited,
    ],
  );

  const handleKnight2Answer = useCallback(
    (choseYes: boolean) => {
      if (summary || revealDanger || !isKnight2Mode) return;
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
      summary,
      totalMs,
      totalRounds,
    ],
  );

  const handleCollideAnswer = useCallback(
    (guess: string) => {
      if (summary || revealDanger || !isCollideMode) return;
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
  const stepNum = isSafe ? '10' : '9';

  const variantTabs: Array<[SubVariant, string]> = isSafe
    ? [
        ['primary', '1 Enemy (3s Flash)'],
        ['alt1', 'Collisions'],
        ['alt2', '2 Enemies (Blind)'],
      ]
    : [
        ['primary', 'Wireframe'],
        ['alt1', 'Blank Board'],
        ['alt2', '2-Move Orbit'],
      ];

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-[var(--surface-canvas)]">
      <DrillHeader
        title={isSafe ? 'Safe Navigation (Hidden Enemy)' : 'Shortest Path'}
        subtitle={!summary ? `Step ${stepNum} · Round ${round + 1} of ${totalRounds}` : `Step ${stepNum}`}
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <div className="flex-1 overflow-y-auto">
          <SessionSummary
            drillId={mode}
            record={summary}
            onRepeat={() => resetSession()}
            onDone={onBack}
            onNextStep={onNextStep}
          />
        </div>
      ) : (
        <div className="flex-1 min-h-0 max-w-4xl mx-auto w-full px-3 py-2 flex flex-col gap-2">
          {/* Compact inline controls */}
          <div className="shrink-0 flex items-center justify-between gap-2 overflow-x-auto">
            <div className="flex gap-1 shrink-0">
              {variantTabs.map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => resetSession(v, pieceChoice)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    variant === v
                      ? 'bg-[var(--accent-ring)] text-white'
                      : 'bg-[var(--surface-panel)] border border-[var(--border-subtle)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {!isKnight2Mode && !isCollideMode && (
              <div className="flex gap-1 shrink-0">
                {(
                  [
                    ['n', 'N'],
                    ['b', 'B'],
                    ['r', 'R'],
                    ['k', 'K'],
                  ] as const
                ).map(([p, label]) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => resetSession(variant, p)}
                    className={`px-2 py-1 rounded-md text-xs font-notation font-semibold cursor-pointer ${
                      pieceChoice === p
                        ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] bg-transparent'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {isKnight2Mode ? (
            <div className="flex-1 min-h-0 max-w-xl mx-auto w-full flex flex-col justify-between gap-2.5 pb-1">
              <div className="flex-1 min-h-0 bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-4 flex flex-col items-center justify-center text-center gap-2.5">
                <p className="text-xs sm:text-sm text-[var(--ink-secondary)] m-0">
                  Can a Knight travel between these two squares in exactly 2 moves?
                </p>
                <div className="font-notation text-4xl sm:text-5xl font-bold text-[var(--ink-primary)]">
                  {knightQ.squares[0]} / {knightQ.squares[1]}
                </div>
                <div className="h-10 w-full max-w-md flex items-center justify-center">
                  {statusMsg ? (
                    <div
                      className={`w-full rounded-xl px-3 py-1.5 text-xs font-medium ${
                        !roundFailed
                          ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                          : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                      }`}
                    >
                      {statusMsg}
                    </div>
                  ) : (
                    <span className="text-[11px] text-[var(--ink-muted)]">
                      Picture 2 Knight hops from {knightQ.squares[0]}.
                    </span>
                  )}
                </div>
              </div>
              <div className="shrink-0 space-y-2">
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={revealDanger}
                    onClick={() => handleKnight2Answer(false)}
                    className="py-3.5 rounded-xl font-semibold text-base border bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)] cursor-pointer"
                  >
                    No
                  </button>
                  <button
                    type="button"
                    disabled={revealDanger}
                    onClick={() => handleKnight2Answer(true)}
                    className="py-3.5 rounded-xl font-semibold text-base border bg-[var(--accent-ring)] text-white border-[var(--accent-ring)] cursor-pointer"
                  >
                    Yes
                  </button>
                </div>
                <VoiceControl compact onTranscript={handleVoice} hint='Say "Yes" or "No"' />
              </div>
            </div>
          ) : isCollideMode ? (
            <div className="flex-1 min-h-0 max-w-xl mx-auto w-full flex flex-col justify-between gap-2 pb-1">
              <div className="flex-1 min-h-0 bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl px-3.5 py-3 flex flex-col items-center justify-between text-center overflow-hidden">
                <div className="flex flex-col items-center gap-2 w-full shrink-0">
                  <p className="text-xs text-[var(--ink-secondary)] m-0">
                    Name any square both pieces can reach in one move.
                  </p>
                  <div className="grid grid-cols-2 gap-2.5 w-full max-w-xs">
                    <div className="rounded-xl bg-[var(--surface-subtle)] py-2 px-3">
                      <div className="text-xs font-bold text-[var(--ink-primary)]">
                        {getPieceName(collideTask.p1.type)}
                      </div>
                      <div className="font-notation text-xl font-bold text-[var(--accent-ring)]">
                        {collideTask.p1.square}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[var(--surface-subtle)] py-2 px-3">
                      <div className="text-xs font-bold text-[var(--ink-primary)]">
                        {getPieceName(collideTask.p2.type)}
                      </div>
                      <div className="font-notation text-xl font-bold text-[var(--accent-ring)]">
                        {collideTask.p2.square}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="h-9 w-full max-w-md flex items-center justify-center shrink-0">
                  {statusMsg ? (
                    <div
                      className={`w-full rounded-xl px-3 py-1 text-xs font-medium ${
                        !roundFailed
                          ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                          : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                      }`}
                    >
                      {statusMsg}
                    </div>
                  ) : (
                    <span className="text-[11px] text-[var(--ink-muted)]">
                      Picture both pieces’ rays intersecting.
                    </span>
                  )}
                </div>

                <div className="w-[min(42vw,19dvh,165px)] aspect-square shrink-0 flex items-center justify-center">
                  {statusMsg ? (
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
                      className="w-full"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="w-full h-full rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--surface-canvas)]/50 flex items-center justify-center text-[11px] text-[var(--ink-muted)]"
                    >
                      Board verifies here
                    </div>
                  )}
                </div>
              </div>
              <div className="shrink-0 space-y-1.5">
                <SanKeypad
                  mode="square"
                  disabled={revealDanger}
                  onSubmit={handleCollideAnswer}
                  placeholder="Tap intersecting square"
                />
                <VoiceControl compact onTranscript={handleVoice} hint='Say a shared square (e.g. "c3")' />
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row items-center justify-center gap-2 lg:gap-6">
              <ChessBoard
                wireframe={useWireframe && !revealDanger}
                pieces={boardPieces}
                visibility={displayVis}
                showCoordinates={settings.showCoordinates || useWireframe}
                selectedSquare={currentSq}
                highlightSquares={highlights}
                onSquareClick={attemptStep}
                disabled={revealDanger}
                className="w-[min(86vw,35dvh,330px)] lg:w-[min(48vw,calc(100dvh-120px),470px)]"
              />

              <div className="w-full max-w-[420px] lg:w-80 flex flex-col gap-1.5 shrink-0">
                <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-xl px-3 py-2 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[var(--ink-primary)] truncate">
                      {getPieceName(task.piece)}{' '}
                      <span className="font-notation text-[var(--accent-ring)]">{currentSq}</span> →{' '}
                      <span className="font-notation text-[var(--accent-amber)]">{task.target}</span>
                      <span className="text-[var(--ink-muted)] font-normal ml-1.5">
                        ({visited.length - 1}/{task.optimalMoves})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void soundEngine.playClips(
                          [getPieceName(task.piece).toLowerCase(), 'from', currentSq, 'to', task.target],
                          settings.speechRate,
                        )
                      }
                      className="p-1 rounded-md bg-[var(--surface-subtle)] text-[var(--ink-secondary)] cursor-pointer shrink-0"
                      aria-label="Repeat prompt"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {task.enemies.length > 0 && (
                    <div className="text-[11px] text-[var(--accent-coral)] font-medium leading-tight">
                      {flashEnemyVisible ? 'Memorize (3s): ' : 'Avoid: '}
                      {task.enemies
                        .map((e) => `Black ${getPieceName(e.type)} ${e.square}`)
                        .join(' & ')}
                    </div>
                  )}

                  <div className="h-7 flex items-center">
                    {statusMsg ? (
                      <div
                        className={`w-full rounded-lg px-2.5 py-1 text-[11px] font-medium truncate ${
                          roundFailed
                            ? 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                            : 'bg-[var(--surface-subtle)] text-[var(--ink-primary)]'
                        }`}
                      >
                        {statusMsg}
                      </div>
                    ) : (
                      <span className="text-[11px] text-[var(--ink-muted)] truncate">
                        Tap a safe legal square toward {task.target}.
                      </span>
                    )}
                  </div>
                </div>

                <SanKeypad
                  mode="square"
                  disabled={revealDanger}
                  onSubmit={(sq) => attemptStep(sq as Square)}
                  placeholder="Tap next square or board"
                />
                <VoiceControl compact onTranscript={handleVoice} hint='Speak square (e.g. "d3")' />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
