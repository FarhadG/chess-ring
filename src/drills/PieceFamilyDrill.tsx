import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { RotateCcw } from 'lucide-react';
import type {
  Color,
  DrillId,
  PerspectiveMode,
  PieceType,
  SessionRecord,
  UserSettings,
} from '../types/chess';
import { DRILLS } from '../data/curriculum';
import { getPieceName, pieceReachableSquares } from '../engine/chessHelpers';
import {
  generateBinaryGeometryQuestion,
  generateBlindAttackCheckTask,
  generatePathfinderTask,
  generatePieceFootprintPaintTask,
  generatePieceWalkTask,
  type BinaryGeometryQuestion,
  type BlindAttackCheckTask,
  type PathfinderTask,
  type PieceFootprintPaintTask,
  type PieceWalkTask,
} from '../engine/drillGenerators';
import { parseSpokenBinary, parseSpokenSquare } from '../engine/voiceParser';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { DrillStage } from '../components/DrillStage';
import { SanKeypad } from '../components/SanKeypad';
import { SegmentedTabs } from '../components/SegmentedTabs';
import { SessionSummary } from '../components/SessionSummary';
import { OrientationChip, SideSwitcher } from '../components/SideSwitcher';
import { VoiceControl } from '../components/VoiceControl';

type PieceFamilyDrillId = 'rook-vision' | 'bishop-vision' | 'knight-vision';
type FamilySubMode = 'guided' | 'paint' | 'walk' | 'check' | 'shortest' | 'orbit';

interface PieceFamilyDrillProps {
  drillId: PieceFamilyDrillId;
  settings: UserSettings;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
  onNextStep?: (nextId: DrillId) => void;
}

const PAINT_PHASE_ROUNDS = 2;
const GUIDED_TOTAL_ROUNDS = 6; // 2 board footprints -> 4 blind directional walks

export function PieceFamilyDrill({
  drillId,
  settings,
  onComplete,
  onBack,
  onToggleAudio,
  onNextStep,
}: PieceFamilyDrillProps) {
  const def = DRILLS[drillId];
  const piece: PieceType =
    drillId === 'rook-vision' ? 'r' : drillId === 'bishop-vision' ? 'b' : 'n';
  const pieceName = getPieceName(piece);
  const isKnight = piece === 'n';

  const [subMode, setSubMode] = useState<FamilySubMode>('guided');
  const [perspective, setPerspective] = useState<PerspectiveMode>('random');
  const [roundOrient, setRoundOrient] = useState<Color>('w');
  const [round, setRound] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [attemptsTotal, setAttemptsTotal] = useState(0);
  const [totalMs, setTotalMs] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  const activeTask: 'paint' | 'walk' | 'check' | 'shortest' | 'orbit' =
    subMode === 'guided'
      ? round < PAINT_PHASE_ROUNDS
        ? 'paint'
        : 'walk'
      : subMode;

  const totalRounds =
    subMode === 'guided'
      ? GUIDED_TOTAL_ROUNDS
      : subMode === 'paint'
        ? 3
        : subMode === 'walk'
          ? 6
          : subMode === 'shortest'
            ? 5
            : 10;

  // Paint state
  const [paintTask, setPaintTask] = useState<PieceFootprintPaintTask>(() =>
    generatePieceFootprintPaintTask(piece),
  );
  const [painted, setPainted] = useState<Set<string>>(() => new Set());
  const [paintMiss, setPaintMiss] = useState<Square | null>(null);

  // Directional walk state
  const [walkTask, setWalkTask] = useState<PieceWalkTask>(() => generatePieceWalkTask(piece, 2));
  const [revealedStep, setRevealedStep] = useState(0);
  const [readyForWalkAnswer, setReadyForWalkAnswer] = useState(false);
  const [walkFeedback, setWalkFeedback] = useState<{ ok: boolean; guess: string; expected: Square } | null>(null);

  // Blind 1-move attack check state
  const [checkTask, setCheckTask] = useState<BlindAttackCheckTask>(() =>
    generateBlindAttackCheckTask(piece),
  );
  const [checkFeedback, setCheckFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Shortest path state (Knight)
  const [pathTask, setPathTask] = useState<PathfinderTask>(() =>
    generatePathfinderTask('shortest-path', piece, 0),
  );
  const [pathSq, setPathSq] = useState<Square>(pathTask.start);
  const [pathVisited, setPathVisited] = useState<Square[]>([pathTask.start]);
  const [pathMsg, setPathMsg] = useState<string | null>(null);
  const [pathReveal, setPathReveal] = useState(false);

  // 2-move Knight orbit state
  const [orbitQ, setOrbitQ] = useState<BinaryGeometryQuestion>(() =>
    generateBinaryGeometryQuestion('two-knights', {}),
  );
  const [orbitFeedback, setOrbitFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const startedAtRef = useRef(Date.now());
  const promptAtRef = useRef(Date.now());
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  };

  const resolveRoundOrient = useCallback(
    (nextRoundIdx: number, modeVal: FamilySubMode, pMode: PerspectiveMode): Color => {
      if (pMode === 'w' || pMode === 'b') return pMode;
      // Guided progresses cleanly White -> Black in both phases (1W + 1B footprint, 2W + 2B walks)
      if (modeVal === 'guided') {
        if (nextRoundIdx === 0) return 'w';
        if (nextRoundIdx === 1) return 'b';
        return nextRoundIdx < 4 ? 'w' : 'b';
      }
      return Math.random() < 0.5 ? 'w' : 'b';
    },
    [],
  );

  const conclude = useCallback(
    (attempts: number, right: number, msSum: number, notes: string[]) => {
      const rec: SessionRecord = {
        id: crypto.randomUUID(),
        drillId,
        stage: 2,
        startedAt: startedAtRef.current,
        completedAt: Date.now(),
        durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
        attempts: Math.max(1, attempts),
        correct: right,
        accuracy: right / Math.max(1, attempts),
        avgResponseMs: Math.round(msSum / Math.max(1, attempts)),
        perspective: perspective === 'random' ? 'mixed' : perspective,
        mistakeNotes: notes,
      };
      setSummary(rec);
      onComplete(rec);
    },
    [drillId, onComplete, perspective],
  );

  const runWalkSequence = useCallback(
    (t: PieceWalkTask) => {
      clearTimers();
      setRevealedStep(0);
      setReadyForWalkAnswer(false);
      setWalkFeedback(null);

      const pieceClip = getPieceName(t.piece).toLowerCase();
      if (settings.audioEnabled) {
        void soundEngine.playClips([pieceClip, 'starts_on', t.start], settings.speechRate);
      }

      t.cues.forEach((cue, idx) => {
        const delay = 2100 + idx * 2300;
        const id = window.setTimeout(() => {
          setRevealedStep(idx + 1);
          if (settings.audioEnabled) {
            const prefix = idx > 0 ? ['then', ...cue.clipKeys] : cue.clipKeys;
            void soundEngine.playClips(prefix, settings.speechRate);
          }
          if (idx === t.cues.length - 1) {
            const doneId = window.setTimeout(() => {
              setReadyForWalkAnswer(true);
              promptAtRef.current = Date.now();
            }, 850);
            timersRef.current.push(doneId);
          }
        }, delay);
        timersRef.current.push(id);
      });
    },
    [settings.audioEnabled, settings.speechRate],
  );

  const resetSession = useCallback(
    (nextMode: FamilySubMode = 'guided', nextPersp?: PerspectiveMode) => {
      const pMode = nextPersp ?? perspective;
      const firstOrient = resolveRoundOrient(0, nextMode, pMode);
      clearTimers();
      void soundEngine.preload();
      setSubMode(nextMode);
      if (nextPersp) setPerspective(nextPersp);
      setRoundOrient(firstOrient);
      setSummary(null);
      setRound(0);
      setCorrect(0);
      setAttemptsTotal(0);
      setTotalMs(0);
      setMistakes([]);
      setPainted(new Set());
      setPaintMiss(null);
      setWalkFeedback(null);
      setCheckFeedback(null);
      setPathMsg(null);
      setPathReveal(false);
      setOrbitFeedback(null);
      startedAtRef.current = Date.now();
      promptAtRef.current = Date.now();

      const pTask = generatePieceFootprintPaintTask(piece);
      setPaintTask(pTask);

      if (nextMode === 'walk') {
        const w = generatePieceWalkTask(piece, 2, firstOrient);
        setWalkTask(w);
        runWalkSequence(w);
      } else if (nextMode === 'check') {
        const c = generateBlindAttackCheckTask(piece);
        setCheckTask(c);
        if (settings.audioEnabled) {
          void soundEngine.playClips(
            [pieceName.toLowerCase(), 'on', c.from, 'to', c.target],
            settings.speechRate,
          );
        }
      } else if (nextMode === 'shortest') {
        const pt = generatePathfinderTask('shortest-path', piece, 0);
        setPathTask(pt);
        setPathSq(pt.start);
        setPathVisited([pt.start]);
        if (settings.audioEnabled) {
          void soundEngine.playClips(
            [pieceName.toLowerCase(), 'from', pt.start, 'to', pt.target],
            settings.speechRate,
          );
        }
      } else if (nextMode === 'orbit') {
        const o = generateBinaryGeometryQuestion('two-knights', {});
        setOrbitQ(o);
        if (settings.audioEnabled && o.squares.length === 2) {
          void soundEngine.speakTwoSquares(o.squares[0], o.squares[1], settings.speechRate);
        }
      }
    },
    [perspective, piece, pieceName, resolveRoundOrient, runWalkSequence, settings.audioEnabled, settings.speechRate],
  );

  useEffect(() => {
    resetSession('guided');
    return () => {
      clearTimers();
      soundEngine.stopSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillId]);

  const handlePaintTap = (sq: Square) => {
    if (summary || activeTask !== 'paint') return;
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
        const nextRight = correct + 1;
        const nextAttempts = attemptsTotal + 1;
        const nextMs = totalMs + (Date.now() - promptAtRef.current);
        setCorrect(nextRight);
        setAttemptsTotal(nextAttempts);
        setTotalMs(nextMs);
        setRound(nextRound);

        const id = window.setTimeout(() => {
          if (nextRound >= totalRounds) {
            conclude(nextAttempts, nextRight, nextMs, mistakes);
          } else {
            const nextOrient = resolveRoundOrient(nextRound, subMode, perspective);
            setRoundOrient(nextOrient);
            if (subMode === 'guided' && nextRound >= PAINT_PHASE_ROUNDS) {
              const w = generatePieceWalkTask(piece, 2, nextOrient);
              setWalkTask(w);
              runWalkSequence(w);
            } else {
              setPaintTask(generatePieceFootprintPaintTask(piece));
              setPainted(new Set());
              promptAtRef.current = Date.now();
            }
          }
        }, 500);
        timersRef.current.push(id);
      }
    } else {
      if (settings.soundEffectsEnabled) soundEngine.playChime('wrong');
      setPaintMiss(sq);
      setAttemptsTotal((a) => a + 1);
      setMistakes((prev) => [...prev, `${pieceName} on ${paintTask.square} does not control ${sq}`]);
      window.setTimeout(() => setPaintMiss(null), 650);
    }
  };

  const submitWalkAnswer = useCallback(
    (guess: string) => {
      if (!readyForWalkAnswer || walkFeedback || summary || activeTask !== 'walk') return;
      const expected = walkTask.steps[walkTask.steps.length - 1];
      const elapsed = Date.now() - promptAtRef.current;
      const ok = guess.toLowerCase() === expected;

      if (settings.soundEffectsEnabled) soundEngine.playChime(ok ? 'correct' : 'wrong');

      const nextRight = correct + (ok ? 1 : 0);
      const nextAttempts = attemptsTotal + 1;
      const nextMs = totalMs + elapsed;
      const nextRound = round + 1;
      const nextMistakes = ok
        ? mistakes
        : [...mistakes, `${pieceName} ${walkTask.steps.join(' → ')}: answered ${guess}`];

      setCorrect(nextRight);
      setAttemptsTotal(nextAttempts);
      setTotalMs(nextMs);
      setRound(nextRound);
      setMistakes(nextMistakes);
      setWalkFeedback({ ok, guess, expected });

      const id = window.setTimeout(() => {
        if (nextRound >= totalRounds) {
          conclude(nextAttempts, nextRight, nextMs, nextMistakes);
        } else {
          const nextOrient = resolveRoundOrient(nextRound, subMode, perspective);
          setRoundOrient(nextOrient);
          const w = generatePieceWalkTask(piece, 2, nextOrient);
          setWalkTask(w);
          runWalkSequence(w);
        }
      }, ok ? 950 : 1850);
      timersRef.current.push(id);
    },
    [
      activeTask,
      attemptsTotal,
      conclude,
      correct,
      mistakes,
      piece,
      pieceName,
      readyForWalkAnswer,
      round,
      runWalkSequence,
      settings.soundEffectsEnabled,
      summary,
      totalMs,
      totalRounds,
      walkFeedback,
      walkTask,
    ],
  );

  const submitCheck = useCallback(
    (choseYes: boolean) => {
      if (summary || checkFeedback || activeTask !== 'check') return;
      const elapsed = Date.now() - promptAtRef.current;
      const ok = choseYes === checkTask.canAttack;
      if (settings.soundEffectsEnabled) soundEngine.playChime(ok ? 'correct' : 'wrong');

      const nextRight = correct + (ok ? 1 : 0);
      const nextAttempts = attemptsTotal + 1;
      const nextMs = totalMs + elapsed;
      const nextRound = round + 1;
      const nextMistakes = ok ? mistakes : [...mistakes, checkTask.explanation];

      setCorrect(nextRight);
      setAttemptsTotal(nextAttempts);
      setTotalMs(nextMs);
      setRound(nextRound);
      setMistakes(nextMistakes);
      setCheckFeedback({ ok, msg: checkTask.explanation });

      const id = window.setTimeout(() => {
        if (nextRound >= totalRounds) {
          conclude(nextAttempts, nextRight, nextMs, nextMistakes);
        } else {
          setRoundOrient(resolveRoundOrient(nextRound, subMode, perspective));
          const nextC = generateBlindAttackCheckTask(piece);
          setCheckTask(nextC);
          setCheckFeedback(null);
          promptAtRef.current = Date.now();
          if (settings.audioEnabled) {
            void soundEngine.playClips(
              [pieceName.toLowerCase(), 'on', nextC.from, 'to', nextC.target],
              settings.speechRate,
            );
          }
        }
      }, ok ? 850 : 1550);
      timersRef.current.push(id);
    },
    [
      activeTask,
      attemptsTotal,
      checkFeedback,
      checkTask,
      conclude,
      correct,
      mistakes,
      piece,
      pieceName,
      round,
      settings.audioEnabled,
      settings.soundEffectsEnabled,
      settings.speechRate,
      summary,
      totalMs,
      totalRounds,
    ],
  );

  const attemptShortestStep = useCallback(
    (sq: Square) => {
      if (summary || pathReveal || activeTask !== 'shortest') return;
      const reachable = pieceReachableSquares(pathTask.piece, pathSq);
      if (!reachable.includes(sq)) {
        if (settings.soundEffectsEnabled) soundEngine.playChime('wrong');
        setPathMsg(`${pieceName} cannot jump from ${pathSq} to ${sq}.`);
        return;
      }
      const nextVisited = [...pathVisited, sq];
      const movesUsed = nextVisited.length - 1;
      setPathSq(sq);
      setPathVisited(nextVisited);

      if (sq === pathTask.target) {
        const isOptimal = movesUsed <= pathTask.optimalMoves;
        if (settings.soundEffectsEnabled) soundEngine.playChime(isOptimal ? 'correct' : 'move');
        const msg = isOptimal
          ? `Reached ${pathTask.target} in ${movesUsed} moves (optimal)!`
          : `Reached in ${movesUsed} (optimal ${pathTask.optimalMoves}: ${pathTask.optimalPath.join(' → ')}).`;
        setPathMsg(msg);
        setPathReveal(true);

        const nextRight = correct + (isOptimal ? 1 : 0);
        const nextAttempts = attemptsTotal + 1;
        const nextMs = totalMs + (Date.now() - promptAtRef.current);
        const nextRound = round + 1;
        const nextMistakes = isOptimal ? mistakes : [...mistakes, msg];
        setCorrect(nextRight);
        setAttemptsTotal(nextAttempts);
        setTotalMs(nextMs);
        setRound(nextRound);
        setMistakes(nextMistakes);

        const id = window.setTimeout(() => {
          if (nextRound >= totalRounds) {
            conclude(nextAttempts, nextRight, nextMs, nextMistakes);
          } else {
            setRoundOrient(resolveRoundOrient(nextRound, subMode, perspective));
            const pt = generatePathfinderTask('shortest-path', piece, 0);
            setPathTask(pt);
            setPathSq(pt.start);
            setPathVisited([pt.start]);
            setPathMsg(null);
            setPathReveal(false);
            promptAtRef.current = Date.now();
          }
        }, isOptimal ? 900 : 1700);
        timersRef.current.push(id);
      } else {
        if (settings.soundEffectsEnabled) soundEngine.playChime('move');
        setPathMsg(`At ${sq} (${movesUsed}/${pathTask.optimalMoves} moves)`);
      }
    },
    [
      activeTask,
      attemptsTotal,
      conclude,
      correct,
      mistakes,
      pathReveal,
      pathSq,
      pathTask,
      pathVisited,
      piece,
      pieceName,
      round,
      settings.soundEffectsEnabled,
      summary,
      totalMs,
      totalRounds,
    ],
  );

  const submitOrbit = useCallback(
    (choseYes: boolean) => {
      if (summary || orbitFeedback || activeTask !== 'orbit') return;
      const elapsed = Date.now() - promptAtRef.current;
      const ok = choseYes === orbitQ.expected;
      if (settings.soundEffectsEnabled) soundEngine.playChime(ok ? 'correct' : 'wrong');

      const nextRight = correct + (ok ? 1 : 0);
      const nextAttempts = attemptsTotal + 1;
      const nextMs = totalMs + elapsed;
      const nextRound = round + 1;
      const nextMistakes = ok ? mistakes : [...mistakes, orbitQ.explanation];
      setCorrect(nextRight);
      setAttemptsTotal(nextAttempts);
      setTotalMs(nextMs);
      setRound(nextRound);
      setMistakes(nextMistakes);
      setOrbitFeedback({ ok, msg: orbitQ.explanation });

      const id = window.setTimeout(() => {
        if (nextRound >= totalRounds) {
          conclude(nextAttempts, nextRight, nextMs, nextMistakes);
        } else {
          setRoundOrient(resolveRoundOrient(nextRound, subMode, perspective));
          const o = generateBinaryGeometryQuestion('two-knights', {});
          setOrbitQ(o);
          setOrbitFeedback(null);
          promptAtRef.current = Date.now();
          if (settings.audioEnabled && o.squares.length === 2) {
            void soundEngine.speakTwoSquares(o.squares[0], o.squares[1], settings.speechRate);
          }
        }
      }, ok ? 850 : 1500);
      timersRef.current.push(id);
    },
    [
      activeTask,
      attemptsTotal,
      conclude,
      correct,
      mistakes,
      orbitFeedback,
      orbitQ,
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
      if (activeTask === 'walk') {
        const sq = parseSpokenSquare(raw);
        if (sq) submitWalkAnswer(sq);
      } else if (activeTask === 'shortest') {
        const sq = parseSpokenSquare(raw);
        if (sq) attemptShortestStep(sq);
      } else if (activeTask === 'check') {
        const b = parseSpokenBinary(raw, 'yesno');
        if (b !== null) submitCheck(b);
      } else if (activeTask === 'orbit') {
        const b = parseSpokenBinary(raw, 'yesno');
        if (b !== null) submitOrbit(b);
      }
    },
    [activeTask, attemptShortestStep, submitCheck, submitOrbit, submitWalkAnswer],
  );

  const paintHighlights = useMemo(() => {
    const map: Record<string, 'correct' | 'wrong' | 'prompt'> = {
      [paintTask.square]: 'prompt',
    };
    for (const s of painted) map[s] = 'correct';
    if (paintMiss) map[paintMiss] = 'wrong';
    return map;
  }, [paintMiss, paintTask.square, painted]);

  const walkHighlights: Record<string, 'path' | 'correct' | 'wrong' | 'prompt'> = {};
  if (walkFeedback) {
    walkTask.steps.slice(0, -1).forEach((s) => {
      walkHighlights[s] = 'path';
    });
    walkHighlights[walkFeedback.expected] = 'correct';
    if (!walkFeedback.ok) walkHighlights[walkFeedback.guess] = 'wrong';
  } else {
    walkHighlights[walkTask.start] = 'prompt';
  }

  const modeTabs: Array<[FamilySubMode, string]> = isKnight
    ? [
        ['guided', 'Board → Blind'],
        ['paint', 'Footprint'],
        ['walk', 'Blind Walk'],
        ['shortest', 'Shortest Path'],
        ['orbit', '2-Move Orbit'],
      ]
    : [
        ['guided', 'Board → Blind'],
        ['paint', 'Footprint'],
        ['walk', 'Blind Walk'],
        ['check', 'Blind Check'],
      ];

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-[var(--surface-canvas)]">
      <DrillHeader
        title={def.title}
        subtitle={
          !summary
            ? `Step ${def.stepCode} — ${activeTask === 'paint' ? 'Board Footprint' : activeTask === 'walk' ? 'Blind Walk' : activeTask === 'shortest' ? 'Shortest Path' : 'Blind Check'} (${Math.min(round + 1, totalRounds)}/${totalRounds})`
            : `Step ${def.stepCode}`
        }
        progress={!summary ? round / Math.max(1, totalRounds) : undefined}
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <div className="flex-1 overflow-y-auto">
          <SessionSummary
            drillId={drillId}
            record={summary}
            onRepeat={() => resetSession(subMode)}
            onDone={onBack}
            onNextStep={onNextStep}
          />
        </div>
      ) : (
        <DrillStage
          topBar={
            <>
              <SegmentedTabs
                options={modeTabs.map(([id, label]) => ({ id, label }))}
                value={subMode}
                onChange={(m) => resetSession(m)}
              />
              <SideSwitcher
                value={perspective}
                onChange={(p) => resetSession(subMode, p)}
              />
            </>
          }
          board={
            activeTask === 'paint' ? (
              <ChessBoard
                wireframe={round >= 1}
                gridOpacity={round >= 1 ? 0.2 : 1}
                orientation={roundOrient}
                revealedColorSquares={round >= 1 ? painted : null}
                pieces={{ [paintTask.square]: { type: paintTask.piece, color: roundOrient } }}
                showCoordinates={round === 0}
                highlightSquares={paintHighlights}
                onSquareClick={handlePaintTap}
              />
            ) : activeTask === 'walk' ? (
              <ChessBoard
                orientation={roundOrient}
                visibility={walkFeedback ? 'normal' : 'blank'}
                showCoordinates={settings.showCoordinates}
                pieces={
                  walkFeedback
                    ? { [walkFeedback.expected]: { type: walkTask.piece, color: roundOrient } }
                    : revealedStep === 0
                      ? { [walkTask.start]: { type: walkTask.piece, color: roundOrient } }
                      : {}
                }
                highlightSquares={walkHighlights}
                onSquareClick={(sq) => submitWalkAnswer(sq)}
                disabled={!readyForWalkAnswer || Boolean(walkFeedback)}
              />
            ) : activeTask === 'shortest' ? (
              <ChessBoard
                orientation={roundOrient}
                wireframe={!pathReveal}
                pieces={{ [pathSq]: { type: pathTask.piece, color: roundOrient } }}
                showCoordinates
                selectedSquare={pathSq}
                highlightSquares={{
                  [pathTask.target]: 'target',
                  ...Object.fromEntries(pathVisited.slice(0, -1).map((s) => [s, 'path' as const])),
                  ...(pathReveal
                    ? Object.fromEntries(pathTask.optimalPath.map((s) => [s, 'correct' as const]))
                    : {}),
                }}
                onSquareClick={attemptShortestStep}
                disabled={pathReveal}
              />
            ) : activeTask === 'check' ? (
              <ChessBoard
                orientation={roundOrient}
                hiddenSurface={!checkFeedback}
                hiddenLabel={`Picture ${pieceName} on ${checkTask.from}`}
                showCoordinates
                interactive={false}
                pieces={{ [checkTask.from]: { type: checkTask.piece, color: roundOrient } }}
                highlightSquares={
                  checkFeedback
                    ? {
                        ...Object.fromEntries(checkTask.raySquares.map((s) => [s, 'anchor' as const])),
                        [checkTask.target]: checkFeedback.ok ? 'correct' : 'wrong',
                      }
                    : {}
                }
              />
            ) : (
              <ChessBoard
                orientation={roundOrient}
                hiddenSurface={!orbitFeedback}
                hiddenLabel={`Picture 2 Knight hops from ${orbitQ.squares[0]}`}
                showCoordinates
                interactive={false}
                pieces={{ [orbitQ.squares[0]]: { type: 'n', color: roundOrient } }}
                highlightSquares={
                  orbitFeedback
                    ? {
                        [orbitQ.squares[0]]: 'prompt' as const,
                        ...(orbitQ.squares[1]
                          ? { [orbitQ.squares[1]]: (orbitFeedback.ok ? 'correct' : 'wrong') as 'correct' | 'wrong' }
                          : {}),
                      }
                    : {}
                }
              />
            )
          }
          panel={
            activeTask === 'paint' ? (
              <div className="surface-card rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="text-xs sm:text-sm font-bold text-[var(--ink-primary)]">
                      {paintTask.prompt}
                    </div>
                    <OrientationChip orientation={roundOrient} compact />
                  </div>
                  <div className="text-[11px] text-[var(--ink-secondary)]">
                    {paintMiss
                      ? `${pieceName} on ${paintTask.square} does not reach ${paintMiss}.`
                      : round >= 1
                        ? 'Almost-blank grid: paint reach from mental sight before blind walks.'
                        : 'Full board: lock in attack rays first, then step onto an almost-blank grid.'}
                  </div>
                </div>
                <strong className="font-notation text-lg text-[var(--accent-ring)] shrink-0">
                  {painted.size}/{paintTask.targets.length}
                </strong>
              </div>
            ) : activeTask === 'walk' ? (
              <>
                <div className="surface-card rounded-2xl px-3.5 py-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-semibold text-[var(--ink-primary)] truncate">
                        {pieceName} starts on{' '}
                        <strong className="font-notation text-[var(--accent-ring)]">{walkTask.start}</strong>
                      </span>
                      <OrientationChip orientation={roundOrient} compact />
                    </div>
                    <button
                      type="button"
                      onClick={() => runWalkSequence(walkTask)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink-secondary)] px-2 py-0.5 rounded-lg bg-[var(--surface-subtle)] hover:bg-[var(--surface-well)] cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Replay
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[11px] min-h-[22px] items-center">
                    {walkTask.cues.slice(0, revealedStep).map((cue, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 rounded-md bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] font-semibold"
                      >
                        {i + 1}. {cue.label}
                      </span>
                    ))}
                    {revealedStep < walkTask.cues.length && (
                      <span className="text-[var(--ink-muted)]">
                        Calling move {revealedStep + 1}...
                      </span>
                    )}
                  </div>

                  <div className="h-7 flex items-center">
                    {walkFeedback ? (
                      <div
                        className={`w-full rounded-lg px-2.5 py-1 text-[11px] font-medium truncate ${
                          walkFeedback.ok
                            ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                            : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                        }`}
                      >
                        {walkFeedback.ok
                          ? `Correct — ${walkFeedback.expected} (${walkTask.steps.join(' → ')})`
                          : `Landed on ${walkFeedback.expected} (${walkTask.steps.join(' → ')})`}
                      </div>
                    ) : (
                      <span className="text-[11px] text-[var(--ink-muted)]">
                        {readyForWalkAnswer ? 'Tap the landing square on board or keypad.' : 'Track each step mentally.'}
                      </span>
                    )}
                  </div>
                </div>

                <SanKeypad
                  mode="square"
                  disabled={!readyForWalkAnswer || Boolean(walkFeedback)}
                  onSubmit={submitWalkAnswer}
                  placeholder={readyForWalkAnswer ? 'Tap landing square or board' : 'Listen to moves...'}
                />
                <VoiceControl compact onTranscript={handleVoice} hint='Say landing square (e.g. "e5")' />
              </>
            ) : activeTask === 'shortest' ? (
              <>
                <div className="surface-card rounded-2xl px-3.5 py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--ink-primary)]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span>
                        {pieceName}: <span className="font-notation text-[var(--accent-ring)]">{pathSq}</span> →{' '}
                        <span className="font-notation text-[var(--accent-amber)]">{pathTask.target}</span>
                      </span>
                      <OrientationChip orientation={roundOrient} compact />
                    </div>
                    <span className="text-[var(--ink-secondary)] shrink-0">
                      {pathVisited.length - 1}/{pathTask.optimalMoves} moves
                    </span>
                  </div>
                  <div className="h-5 flex items-center text-[11px] font-medium text-[var(--ink-secondary)] truncate">
                    {pathMsg ?? `Guide ${pieceName} from ${pathTask.start} to ${pathTask.target} in ${pathTask.optimalMoves} moves.`}
                  </div>
                </div>
                <SanKeypad
                  mode="square"
                  disabled={pathReveal}
                  onSubmit={(sq) => attemptShortestStep(sq as Square)}
                  placeholder="Tap next square or board"
                />
                <VoiceControl compact onTranscript={handleVoice} hint='Say destination square' />
              </>
            ) : activeTask === 'check' ? (
              <>
                <div className="surface-card rounded-2xl px-4 py-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-[var(--ink-secondary)] m-0">
                      Can a <strong>{pieceName}</strong> on{' '}
                      <strong className="font-notation text-[var(--ink-primary)]">{checkTask.from}</strong>{' '}
                      attack this square in 1 move?
                    </p>
                    <OrientationChip orientation={roundOrient} compact />
                  </div>
                  <div className="font-notation text-3xl sm:text-4xl xl:text-5xl font-bold text-[var(--ink-primary)] leading-none">
                    {checkTask.from} → {checkTask.target}
                  </div>
                  <div className="h-9 flex items-center">
                    {checkFeedback ? (
                      <div
                        className={`w-full rounded-xl px-2.5 py-1 text-xs font-medium leading-tight line-clamp-2 ${
                          checkFeedback.ok
                            ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                            : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                        }`}
                      >
                        {checkFeedback.msg}
                      </div>
                    ) : (
                      <span className="text-[11px] text-[var(--ink-muted)]">
                        Board reveals in place after your answer.
                      </span>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={Boolean(checkFeedback)}
                    onClick={() => submitCheck(false)}
                    className="py-3.5 rounded-2xl font-bold text-base border bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)] shadow-[0_2px_0_rgba(20,28,22,0.1)] active:shadow-none cursor-pointer transition-colors"
                  >
                    No
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(checkFeedback)}
                    onClick={() => submitCheck(true)}
                    className="py-3.5 rounded-2xl font-bold text-base border bg-[var(--accent-ring)] text-white border-[var(--accent-ring)] shadow-[0_2px_0_#164430] active:shadow-none cursor-pointer transition-colors"
                  >
                    Yes
                  </button>
                </div>
                <VoiceControl compact onTranscript={handleVoice} hint='Say "Yes" or "No"' />
              </>
            ) : (
              <>
                <div className="surface-card rounded-2xl px-4 py-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-[var(--ink-secondary)] m-0">
                      Can a Knight travel between these squares in 2 moves?
                    </p>
                    <OrientationChip orientation={roundOrient} compact />
                  </div>
                  <div className="font-notation text-3xl sm:text-4xl xl:text-5xl font-bold text-[var(--ink-primary)] leading-none">
                    {orbitQ.squares[0]} / {orbitQ.squares[1]}
                  </div>
                  <div className="h-9 flex items-center">
                    {orbitFeedback ? (
                      <div
                        className={`w-full rounded-xl px-2.5 py-1 text-xs font-medium leading-tight line-clamp-2 ${
                          orbitFeedback.ok
                            ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                            : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                        }`}
                      >
                        {orbitFeedback.msg}
                      </div>
                    ) : (
                      <span className="text-[11px] text-[var(--ink-muted)]">
                        Hint: 2 Knight hops always land on the same square color.
                      </span>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={Boolean(orbitFeedback)}
                    onClick={() => submitOrbit(false)}
                    className="py-3.5 rounded-2xl font-bold text-base border bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)] shadow-[0_2px_0_rgba(20,28,22,0.1)] active:shadow-none cursor-pointer transition-colors"
                  >
                    No
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(orbitFeedback)}
                    onClick={() => submitOrbit(true)}
                    className="py-3.5 rounded-2xl font-bold text-base border bg-[var(--accent-ring)] text-white border-[var(--accent-ring)] shadow-[0_2px_0_#164430] active:shadow-none cursor-pointer transition-colors"
                  >
                    Yes
                  </button>
                </div>
                <VoiceControl compact onTranscript={handleVoice} hint='Say "Yes" or "No"' />
              </>
            )
          }
        />
      )}
    </div>
  );
}
