import { useCallback, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Award, SkipForward, Volume2 } from 'lucide-react';
import type { SessionRecord, SquareStat, UserSettings } from '../types/chess';
import {
  boardMapFromFen,
  getPieceName,
  pieceReachableSquares,
} from '../engine/chessHelpers';
import {
  generateBinaryGeometryQuestion,
  generatePathfinderTask,
  pickAdaptiveSquare,
  type BinaryGeometryQuestion,
  type PathfinderTask,
} from '../engine/drillGenerators';
import { BLIND_PUZZLES, type BlindPuzzle } from '../data/puzzles';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { SanKeypad } from '../components/SanKeypad';
import { SessionSummary } from '../components/SessionSummary';

interface RingCapstoneDrillProps {
  capstoneId: 'ring-1-capstone' | 'ring-2-capstone' | 'ring-4-capstone';
  settings: UserSettings;
  squareStats: Record<string, SquareStat>;
  onRecordSquare: (sq: string, correct: boolean, ms: number) => void;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
}

export function RingCapstoneDrill({
  capstoneId,
  settings,
  squareStats,
  onRecordSquare,
  onComplete,
  onBack,
  onToggleAudio,
}: RingCapstoneDrillProps) {
  if (capstoneId === 'ring-1-capstone') {
    return (
      <Ring1BoardFluencyTrial
        settings={settings}
        squareStats={squareStats}
        onRecordSquare={onRecordSquare}
        onComplete={onComplete}
        onBack={onBack}
        onToggleAudio={onToggleAudio}
      />
    );
  }
  if (capstoneId === 'ring-2-capstone') {
    return (
      <Ring2KnightTrial
        settings={settings}
        onComplete={onComplete}
        onBack={onBack}
        onToggleAudio={onToggleAudio}
      />
    );
  }
  return (
    <Ring4TacticsGauntlet
      settings={settings}
      onComplete={onComplete}
      onBack={onBack}
      onToggleAudio={onToggleAudio}
    />
  );
}

// === RING 1 CAPSTONE: 5 Coords + 5 Blind Colors + 5 Blind Diagonals ===
function Ring1BoardFluencyTrial({
  settings,
  squareStats,
  onRecordSquare,
  onComplete,
  onBack,
  onToggleAudio,
}: Omit<RingCapstoneDrillProps, 'capstoneId'>) {
  const TOTAL = 15;
  const [started, setStarted] = useState(false);
  const [idx, setIdx] = useState(0);
  const [coordTarget, setCoordTarget] = useState<Square>(() => pickAdaptiveSquare(squareStats));
  const [geoQ, setGeoQ] = useState<BinaryGeometryQuestion>(() =>
    generateBinaryGeometryQuestion('square-colors', squareStats),
  );
  const [correct, setCorrect] = useState(0);
  const [totalMs, setTotalMs] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [flash, setFlash] = useState<Record<string, 'correct' | 'wrong'>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  const startedAtRef = useRef(Date.now());
  const promptAtRef = useRef(Date.now());
  const phase: 'coord' | 'color' | 'diagonal' =
    idx < 5 ? 'coord' : idx < 10 ? 'color' : 'diagonal';

  const setupStep = useCallback(
    (nextIdx: number) => {
      setFlash({});
      setFeedback(null);
      promptAtRef.current = Date.now();
      if (nextIdx < 5) {
        const sq = pickAdaptiveSquare(squareStats);
        setCoordTarget(sq);
        if (settings.audioEnabled) void soundEngine.speakSquare(sq, settings.speechRate);
      } else if (nextIdx < 10) {
        const q = generateBinaryGeometryQuestion('square-colors', squareStats);
        setGeoQ(q);
        if (settings.audioEnabled) void soundEngine.speakSquare(q.squares[0], settings.speechRate);
      } else {
        const q = generateBinaryGeometryQuestion('same-diagonal', squareStats);
        setGeoQ(q);
        if (settings.audioEnabled && q.squares.length === 2) {
          void soundEngine.speakTwoSquares(q.squares[0], q.squares[1], settings.speechRate);
        }
      }
    },
    [settings.audioEnabled, settings.speechRate, squareStats],
  );

  const start = () => {
    void soundEngine.preload();
    setSummary(null);
    setIdx(0);
    setCorrect(0);
    setTotalMs(0);
    setMistakes([]);
    startedAtRef.current = Date.now();
    setStarted(true);
    setupStep(0);
  };

  const recordAndNext = (ok: boolean, note?: string, hl?: Record<string, 'correct' | 'wrong'>) => {
    const elapsed = Date.now() - promptAtRef.current;
    if (settings.soundEffectsEnabled) soundEngine.playChime(ok ? 'correct' : 'wrong');
    const nextCorrect = correct + (ok ? 1 : 0);
    const nextMs = totalMs + elapsed;
    const nextIdx = idx + 1;
    const nextMistakes = note ? [...mistakes, note] : mistakes;

    setCorrect(nextCorrect);
    setTotalMs(nextMs);
    setMistakes(nextMistakes);
    if (hl) setFlash(hl);
    setFeedback(ok ? 'Correct' : note ?? 'Missed');

    window.setTimeout(() => {
      if (nextIdx >= TOTAL) {
        const rec: SessionRecord = {
          id: crypto.randomUUID(),
          drillId: 'ring-1-capstone',
          stage: 1,
          tier: 3,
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
        setIdx(nextIdx);
        setupStep(nextIdx);
      }
    }, ok ? 380 : 950);
  };

  return (
    <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
      <DrillHeader
        title="Ring 1 Capstone: Board Fluency"
        subtitle={started && !summary ? `${idx + 1} of ${TOTAL} · ${phase}` : 'Close Ring 1'}
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <SessionSummary drillId="ring-1-capstone" record={summary} onRepeat={start} onDone={onBack} />
      ) : !started ? (
        <div className="max-w-lg mx-auto w-full px-4 py-8">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold m-0 text-[var(--ink-primary)]">
                  Close Ring 1: The Board
                </h2>
                <p className="text-sm text-[var(--ink-secondary)] mt-1 m-0">
                  Pass 15 rapid mixed prompts at 85%+ (5 label-free coordinates, 5 blind square colors, and 5 blind diagonals) to unlock Ring 2: Piece Vision.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={start}
              className="w-full py-3 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-sm cursor-pointer"
            >
              Begin Ring 1 Trial
            </button>
          </div>
        </div>
      ) : phase === 'coord' ? (
        <div className="flex-1 max-w-3xl mx-auto w-full px-4 py-4 flex flex-col lg:flex-row items-center gap-6 justify-center">
          <div className="w-full max-w-[440px]">
            <ChessBoard
              showCoordinates={false}
              highlightSquares={flash}
              onSquareClick={(sq) => {
                if (feedback) return;
                const ok = sq === coordTarget;
                onRecordSquare(coordTarget, ok, Date.now() - promptAtRef.current);
                recordAndNext(
                  ok,
                  ok ? undefined : `Coordinate ${coordTarget}: tapped ${sq}`,
                  ok ? { [sq]: 'correct' } : { [sq]: 'wrong', [coordTarget]: 'correct' },
                );
              }}
            />
          </div>
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 text-center w-full lg:w-64">
            <div className="text-xs text-[var(--ink-muted)]">Part 1 of 3 · Tap coordinate</div>
            <div className="font-notation text-5xl font-bold text-[var(--ink-primary)] mt-2">
              {coordTarget}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 max-w-xl mx-auto w-full px-4 py-6 flex flex-col justify-between gap-5">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 text-center space-y-3">
            <div className="text-xs font-medium text-[var(--ink-muted)]">
              {phase === 'color' ? 'Part 2 of 3 · Blind square color' : 'Part 3 of 3 · Blind diagonal'}
            </div>
            <div className="font-notation text-5xl font-bold text-[var(--ink-primary)] py-2">
              {geoQ.squares.length === 1 ? geoQ.squares[0] : `${geoQ.squares[0]} / ${geoQ.squares[1]}`}
            </div>
            {feedback && (
              <div className="text-xs font-medium text-[var(--ink-secondary)]">{feedback}</div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={Boolean(feedback)}
              onClick={() => {
                const ok = false === geoQ.expected;
                recordAndNext(ok, ok ? undefined : geoQ.explanation);
              }}
              className="py-4 rounded-xl font-semibold text-base border bg-[#1F2D26] text-white cursor-pointer"
            >
              {phase === 'color' ? 'Dark' : 'No'}
            </button>
            <button
              type="button"
              disabled={Boolean(feedback)}
              onClick={() => {
                const ok = true === geoQ.expected;
                recordAndNext(ok, ok ? undefined : geoQ.explanation);
              }}
              className="py-4 rounded-xl font-semibold text-base border bg-[var(--accent-ring)] text-white cursor-pointer"
            >
              {phase === 'color' ? 'Light' : 'Yes'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// === RING 2 CAPSTONE: 3 Blank-Board Safe Knight Routes ===
function Ring2KnightTrial({
  settings,
  onComplete,
  onBack,
  onToggleAudio,
}: Omit<RingCapstoneDrillProps, 'capstoneId' | 'squareStats' | 'onRecordSquare'>) {
  const TOTAL = 3;
  const [started, setStarted] = useState(false);
  const [task, setTask] = useState<PathfinderTask>(() =>
    generatePathfinderTask('safe-navigation', 'n', 1),
  );
  const [curr, setCurr] = useState<Square>(task.start);
  const [visited, setVisited] = useState<Square[]>([task.start]);
  const [round, setRound] = useState(0);
  const [clean, setClean] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [summary, setSummary] = useState<SessionRecord | null>(null);
  const startedAtRef = useRef(Date.now());

  const loadNext = () => {
    const t = generatePathfinderTask('safe-navigation', 'n', 1);
    setTask(t);
    setCurr(t.start);
    setVisited([t.start]);
    setRevealed(false);
    setMsg(null);
  };

  const start = () => {
    void soundEngine.preload();
    setSummary(null);
    setRound(0);
    setClean(0);
    setMistakes([]);
    startedAtRef.current = Date.now();
    loadNext();
    setStarted(true);
  };

  const endRound = (ok: boolean, note?: string) => {
    const nextClean = clean + (ok ? 1 : 0);
    const nextRound = round + 1;
    const nextNotes = note ? [...mistakes, note] : mistakes;
    setClean(nextClean);
    setRound(nextRound);
    setMistakes(nextNotes);
    setRevealed(true);

    window.setTimeout(() => {
      if (nextRound >= TOTAL) {
        const rec: SessionRecord = {
          id: crypto.randomUUID(),
          drillId: 'ring-2-capstone',
          stage: 2,
          tier: 3,
          startedAt: startedAtRef.current,
          completedAt: Date.now(),
          durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
          attempts: TOTAL,
          correct: nextClean,
          accuracy: nextClean / TOTAL,
          avgResponseMs: Math.round((Date.now() - startedAtRef.current) / TOTAL),
          mistakeNotes: nextNotes,
        };
        setSummary(rec);
        onComplete(rec);
      } else {
        loadNext();
      }
    }, ok ? 1000 : 1800);
  };

  const stepTo = (sq: Square) => {
    if (!started || summary || revealed) return;
    const occ = new Set(task.enemies.map((e) => e.square));
    if (!pieceReachableSquares('n', curr, occ).includes(sq)) {
      if (settings.soundEffectsEnabled) soundEngine.playChime('wrong');
      setMsg(`Knight cannot jump from ${curr} to ${sq}.`);
      return;
    }
    if (task.attackedSquares.has(sq)) {
      if (settings.soundEffectsEnabled) soundEngine.playChime('wrong');
      setMsg(`Stepped into hidden enemy attack on ${sq}!`);
      endRound(false, `Hit enemy ray on ${sq} (${task.start} → ${task.target})`);
      return;
    }
    const nextV = [...visited, sq];
    setCurr(sq);
    setVisited(nextV);
    if (sq === task.target) {
      if (settings.soundEffectsEnabled) soundEngine.playChime('correct');
      setMsg(`Reached ${task.target} safely in ${nextV.length - 1} jumps!`);
      endRound(true);
    } else {
      if (settings.soundEffectsEnabled) soundEngine.playChime('move');
      setMsg(`Jumped safely to ${sq}.`);
    }
  };

  return (
    <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
      <DrillHeader
        title="Ring 2 Capstone: Blind Knight Trial"
        subtitle={started && !summary ? `Target ${round + 1} of ${TOTAL}` : 'Close Ring 2'}
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />
      {summary ? (
        <SessionSummary drillId="ring-2-capstone" record={summary} onRepeat={start} onDone={onBack} />
      ) : !started ? (
        <div className="max-w-lg mx-auto w-full px-4 py-8">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold m-0 text-[var(--ink-primary)]">
                  Close Ring 2: Piece Vision
                </h2>
                <p className="text-sm text-[var(--ink-secondary)] mt-1 m-0">
                  Navigate a Knight on a blank board across 3 consecutive targets while dodging a hidden enemy piece. Complete 2 of 3 cleanly to unlock Ring 3.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={start}
              className="w-full py-3 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-sm cursor-pointer"
            >
              Begin Ring 2 Trial
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 max-w-4xl mx-auto w-full px-4 py-4 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6">
          <div className="w-full max-w-[460px]">
            <ChessBoard
              visibility={revealed ? 'normal' : 'blank'}
              pieces={
                revealed
                  ? {
                      [curr]: { type: 'n', color: 'w' },
                      ...Object.fromEntries(
                        task.enemies.map((e) => [e.square, { type: e.type, color: 'b' as const }]),
                      ),
                    }
                  : {}
              }
              highlightSquares={{
                [task.target]: 'target',
                ...(revealed
                  ? Object.fromEntries([...task.attackedSquares].map((s) => [s, 'danger' as const]))
                  : {}),
              }}
              showCoordinates={settings.showCoordinates}
              onSquareClick={stepTo}
              disabled={revealed}
            />
          </div>
          <div className="w-full max-w-[460px] lg:w-80 space-y-3">
            <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-4 space-y-2">
              <div className="text-sm font-bold text-[var(--ink-primary)]">
                White Knight on <span className="font-notation text-[var(--accent-ring)]">{curr}</span> → Target{' '}
                <span className="font-notation text-[var(--accent-amber)]">{task.target}</span>
              </div>
              <div className="text-xs font-medium text-[var(--accent-coral)]">
                Avoid hidden:{' '}
                {task.enemies.map((e) => `Black ${getPieceName(e.type)} on ${e.square}`).join(', ')}
              </div>
              {msg && <div className="text-xs text-[var(--ink-secondary)] pt-1">{msg}</div>}
            </div>
            <SanKeypad mode="square" disabled={revealed} onSubmit={(s) => stepTo(s as Square)} />
          </div>
        </div>
      )}
    </div>
  );
}

// === RING 4 CAPSTONE: 5-Puzzle Mixed Blindfold & Stepback Gauntlet ===
function Ring4TacticsGauntlet({
  settings,
  onComplete,
  onBack,
  onToggleAudio,
}: Omit<RingCapstoneDrillProps, 'capstoneId' | 'squareStats' | 'onRecordSquare'>) {
  const queue = useMemo<BlindPuzzle[]>(() => {
    const mem = BLIND_PUZZLES.filter((p) => p.kind === 'memory').slice(0, 2);
    const s1 = BLIND_PUZZLES.filter((p) => p.kind === 'stepback' && p.setupMoves.length === 1).slice(0, 1);
    const s2 = BLIND_PUZZLES.filter((p) => p.kind === 'stepback' && p.setupMoves.length === 2).slice(0, 1);
    const s3 = BLIND_PUZZLES.filter((p) => p.kind === 'stepback' && p.setupMoves.length >= 3).slice(0, 1);
    return [...mem, ...s1, ...s2, ...s3];
  }, []);

  const [started, setStarted] = useState(false);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<'study' | 'stepping' | 'solve' | 'reveal'>('study');
  const [stepped, setStepped] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [summary, setSummary] = useState<SessionRecord | null>(null);
  const startedAtRef = useRef(Date.now());

  const current = queue[idx];
  const targetState = useMemo(() => {
    if (!current) return { fen: new Chess().fen(), legalSans: [] as string[], turn: 'w' as const };
    const c = new Chess(current.fen);
    for (const m of current.setupMoves) c.move(m);
    return { fen: c.fen(), legalSans: c.moves(), turn: c.turn() };
  }, [current]);

  const start = () => {
    void soundEngine.preload();
    setIdx(0);
    setCorrect(0);
    setMistakes([]);
    setFeedback(null);
    setStepped(0);
    setPhase('study');
    setSummary(null);
    startedAtRef.current = Date.now();
    setStarted(true);
  };

  const begin = () => {
    if (!current || current.setupMoves.length === 0) {
      setPhase('solve');
      return;
    }
    setStepped(1);
    if (settings.audioEnabled) void soundEngine.speakSan(current.setupMoves[0], settings.speechRate);
    setPhase(current.setupMoves.length === 1 ? 'solve' : 'stepping');
  };

  const stepNext = () => {
    if (!current) return;
    const mv = current.setupMoves[stepped];
    if (mv && settings.audioEnabled) void soundEngine.speakSan(mv, settings.speechRate);
    const next = stepped + 1;
    setStepped(next);
    if (next >= current.setupMoves.length) setPhase('solve');
  };

  const submitSan = (raw: string) => {
    if (!current || phase !== 'solve') return;
    const c = new Chess(targetState.fen);
    let played = null;
    try {
      played = c.move(raw);
    } catch {
      const match = c
        .moves()
        .find((m) => m.replace(/[+#]/g, '').toLowerCase() === raw.replace(/[+#]/g, '').toLowerCase());
      if (match) played = c.move(match);
    }
    if (!played) {
      setFeedback({ ok: false, msg: `"${raw}" is not legal here.` });
      return;
    }
    const ok = current.solutionSans.some(
      (s) => s.replace(/[+#]/g, '') === played!.san.replace(/[+#]/g, ''),
    );
    if (settings.soundEffectsEnabled) soundEngine.playChime(ok ? 'correct' : 'wrong');
    if (ok) setCorrect((n) => n + 1);
    else setMistakes((m) => [...m, `${current.title}: played ${played!.san}, expected ${current.solutionSans[0]}`]);
    setFeedback({
      ok,
      msg: ok ? `Solved with ${played.san}!` : `Solution was ${current.solutionSans[0]}.`,
    });
    setPhase('reveal');
  };

  const next = () => {
    if (idx + 1 >= queue.length) {
      const rec: SessionRecord = {
        id: crypto.randomUUID(),
        drillId: 'ring-4-capstone',
        stage: 4,
        tier: 3,
        startedAt: startedAtRef.current,
        completedAt: Date.now(),
        durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
        attempts: queue.length,
        correct,
        accuracy: correct / queue.length,
        avgResponseMs: Math.round((Date.now() - startedAtRef.current) / queue.length),
        mistakeNotes: mistakes,
      };
      setSummary(rec);
      onComplete(rec);
    } else {
      setIdx(idx + 1);
      setStepped(0);
      setFeedback(null);
      setPhase('study');
    }
  };

  return (
    <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
      <DrillHeader
        title="Ring 4 Capstone: Tactics Gauntlet"
        subtitle={started && !summary ? `Puzzle ${idx + 1} of ${queue.length}` : 'Close Ring 4'}
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />
      {summary ? (
        <SessionSummary drillId="ring-4-capstone" record={summary} onRepeat={start} onDone={onBack} />
      ) : !started ? (
        <div className="max-w-lg mx-auto w-full px-4 py-8">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold m-0 text-[var(--ink-primary)]">
                  Close Ring 4: Blindfold Calculation
                </h2>
                <p className="text-sm text-[var(--ink-secondary)] mt-1 m-0">
                  Solve 5 mixed blindfold puzzles (2 zero-ply blank tactics + 1-ply, 2-ply, and 3-ply stepbacks) at 80%+ to unlock Ring 5: Game Flow.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={start}
              className="w-full py-3 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-sm cursor-pointer"
            >
              Begin Tactics Gauntlet
            </button>
          </div>
        </div>
      ) : (
        current && (
          <div className="flex-1 max-w-4xl mx-auto w-full px-4 py-4 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6">
            <div className="w-full max-w-[460px]">
              <ChessBoard
                pieces={boardMapFromFen(phase === 'reveal' ? targetState.fen : current.fen)}
                orientation={targetState.turn}
                visibility={
                  phase === 'study' || phase === 'reveal'
                    ? 'normal'
                    : current.setupMoves.length > 0
                      ? 'normal'
                      : 'blank'
                }
                showCoordinates={settings.showCoordinates}
                interactive={false}
              />
            </div>
            <div className="w-full max-w-[460px] lg:w-84 space-y-3">
              <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-4 space-y-3">
                <div className="text-sm font-bold text-[var(--ink-primary)]">
                  {current.title} ({current.motif})
                </div>
                {phase === 'study' && (
                  <button
                    type="button"
                    onClick={begin}
                    className="w-full py-2.5 rounded-xl bg-[var(--accent-ring)] text-white text-sm font-semibold cursor-pointer"
                  >
                    {current.setupMoves.length > 0 ? 'Show setup move 1' : 'Hide & solve'}
                  </button>
                )}
                {(phase === 'stepping' || (phase === 'solve' && current.setupMoves.length > 0)) && (
                  <div className="p-3 rounded-xl bg-[var(--accent-amber-soft)] space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-[var(--accent-amber)]">
                      <span>Setup ({stepped}/{current.setupMoves.length})</span>
                      <button
                        type="button"
                        onClick={() => void soundEngine.speakSan(current.setupMoves[stepped - 1], settings.speechRate)}
                        className="inline-flex items-center gap-1 cursor-pointer bg-transparent border-0 text-[var(--accent-amber)]"
                      >
                        <Volume2 className="w-3.5 h-3.5" /> Repeat
                      </button>
                    </div>
                    <div className="font-notation text-base font-bold text-[var(--ink-primary)]">
                      {current.setupMoves.slice(0, stepped).join('  →  ')}
                    </div>
                    {phase === 'stepping' && (
                      <button
                        type="button"
                        onClick={stepNext}
                        className="w-full py-2 rounded-lg bg-[var(--accent-amber)] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <SkipForward className="w-3.5 h-3.5" /> Next setup move
                      </button>
                    )}
                  </div>
                )}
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
                {phase === 'reveal' && (
                  <button
                    type="button"
                    onClick={next}
                    className="w-full py-2.5 rounded-xl bg-[var(--accent-ring)] text-white text-sm font-semibold cursor-pointer"
                  >
                    {idx + 1 >= queue.length ? 'View trial result' : 'Next puzzle'}
                  </button>
                )}
              </div>
              {phase === 'solve' && (
                <SanKeypad
                  mode="san"
                  legalSans={targetState.legalSans}
                  onSubmit={submitSan}
                  placeholder="Enter winning move"
                />
              )}
            </div>
          </div>
        )
      )}
    </div>
  );
}
