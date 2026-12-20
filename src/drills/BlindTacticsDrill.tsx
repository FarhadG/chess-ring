import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { EyeOff, Lightbulb, RotateCcw, SkipForward } from 'lucide-react';
import type {
  Color,
  DrillId,
  PerspectiveMode,
  SessionRecord,
  UserSettings,
  VisibilityMode,
} from '../types/chess';
import { DRILLS } from '../data/curriculum';
import { BLIND_PUZZLES, type BlindPuzzle } from '../data/puzzles';
import { boardMapFromFen, getPieceName } from '../engine/chessHelpers';
import { parseVoiceTurnCommand } from '../engine/voiceParser';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { DrillStage } from '../components/DrillStage';
import { SanKeypad } from '../components/SanKeypad';
import { SegmentedTabs } from '../components/SegmentedTabs';
import { SessionSummary } from '../components/SessionSummary';
import { OrientationChip, SideSwitcher } from '../components/SideSwitcher';
import { VoiceControl } from '../components/VoiceControl';

type TacticStyle = 'guided' | 'blank' | 'hard';

interface BlindTacticsDrillProps {
  drillId: 'memory-tactics' | 'stepback-tactics' | 'deep-stepback';
  settings: UserSettings;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
  onNextStep?: (nextId: DrillId) => void;
}

function describePositionText(fen: string): { white: string[]; black: string[]; turn: string } {
  const chess = new Chess(fen);
  const white: string[] = [];
  const black: string[] = [];
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell) continue;
      const label = `${getPieceName(cell.type)} ${cell.square}`;
      if (cell.color === 'w') white.push(label);
      else black.push(label);
    }
  }
  return { white, black, turn: chess.turn() === 'w' ? 'White' : 'Black' };
}

function puzzleWinningSide(p: BlindPuzzle): Color {
  const c = new Chess(p.fen);
  for (const mv of p.setupMoves) c.move(mv);
  return c.turn();
}

function selectPool(
  drillId: 'memory-tactics' | 'stepback-tactics' | 'deep-stepback',
  style: TacticStyle,
  perspective: PerspectiveMode,
): BlindPuzzle[] {
  let base: BlindPuzzle[];
  if (drillId === 'memory-tactics') {
    base = BLIND_PUZZLES.filter((p) => p.kind === 'memory');
  } else if (drillId === 'deep-stepback') {
    if (style === 'guided') base = BLIND_PUZZLES.filter((p) => p.kind === 'stepback' && p.setupMoves.length === 3);
    else if (style === 'blank') base = BLIND_PUZZLES.filter((p) => p.kind === 'stepback' && p.setupMoves.length >= 4);
    else base = BLIND_PUZZLES.filter((p) => p.kind === 'stepback' && p.setupMoves.length >= 3);
  } else {
    base =
      style === 'guided'
        ? BLIND_PUZZLES.filter((p) => p.kind === 'stepback' && p.setupMoves.length === 1)
        : BLIND_PUZZLES.filter((p) => p.kind === 'stepback' && p.setupMoves.length === 2);
  }

  if (perspective === 'w' || perspective === 'b') {
    const sideOnly = base.filter((p) => puzzleWinningSide(p) === perspective);
    if (sideOnly.length > 0) return sideOnly;
  }

  // Balanced Mix: interleave White and Black puzzles so every run trains both seats
  const whites = base.filter((p) => puzzleWinningSide(p) === 'w').sort(() => Math.random() - 0.5);
  const blacks = base.filter((p) => puzzleWinningSide(p) === 'b').sort(() => Math.random() - 0.5);
  const mixed: BlindPuzzle[] = [];
  const maxLen = Math.max(whites.length, blacks.length);
  for (let i = 0; i < maxLen; i++) {
    if (whites[i]) mixed.push(whites[i]);
    if (blacks[i]) mixed.push(blacks[i]);
  }
  return mixed;
}

export function BlindTacticsDrill({
  drillId,
  settings,
  onComplete,
  onBack,
  onToggleAudio,
  onNextStep,
}: BlindTacticsDrillProps) {
  const def = DRILLS[drillId];
  const isMemory = drillId === 'memory-tactics';
  const isDeep = drillId === 'deep-stepback';

  const [style, setStyle] = useState<TacticStyle>('guided');
  const [perspective, setPerspective] = useState<PerspectiveMode>('random');
  const [queue, setQueue] = useState<BlindPuzzle[]>(() =>
    selectPool(drillId, 'guided', 'random').slice(0, 5),
  );
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<'study' | 'stepping' | 'solve' | 'reveal'>('study');
  const [setupStepped, setSetupStepped] = useState(0);
  const [selectedSq, setSelectedSq] = useState<Square | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [correct, setCorrect] = useState(0);
  const [totalMs, setTotalMs] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  const startedAtRef = useRef(Date.now());
  const solveAtRef = useRef(Date.now());

  const studyFormat: 'visual' | 'textual' = isMemory && style === 'hard' ? 'textual' : 'visual';
  const solveVisibility: VisibilityMode =
    isMemory && style === 'guided' ? 'colored-tokens' : 'blank';
  const frozenBoardOnSolve = !isMemory && style !== 'hard';

  const current = queue[index];
  const totalPuzzles = queue.length;

  const targetState = useMemo(() => {
    if (!current) return { fen: new Chess().fen(), legalSans: [] as string[], turn: 'w' as const };
    const c = new Chess(current.fen);
    for (const mv of current.setupMoves) c.move(mv);
    return { fen: c.fen(), legalSans: c.moves(), turn: c.turn() };
  }, [current]);

  const textSummary = useMemo(
    () => (current ? describePositionText(current.fen) : { white: [], black: [], turn: 'White' }),
    [current],
  );

  const resetSession = useCallback(
    (nextStyle: TacticStyle, nextPersp: PerspectiveMode = perspective) => {
      void soundEngine.preload();
      const pool = selectPool(drillId, nextStyle, nextPersp);
      const list = pool.slice(0, Math.min(5, pool.length));
      setStyle(nextStyle);
      setPerspective(nextPersp);
      setQueue(list);
      setIndex(0);
      setCorrect(0);
      setTotalMs(0);
      setMistakes([]);
      setSummary(null);
      setFeedback(null);
      setShowHint(false);
      setSelectedSq(null);
      setSetupStepped(0);
      setPhase('study');
      startedAtRef.current = Date.now();
    },
    [drillId, perspective],
  );

  useEffect(() => {
    resetSession('guided', 'random');
    return () => soundEngine.stopSpeech();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillId]);

  const beginSteppingOrSolve = () => {
    setSelectedSq(null);
    if (!current || current.setupMoves.length === 0) {
      setPhase('solve');
      solveAtRef.current = Date.now();
      return;
    }
    setSetupStepped(1);
    if (settings.audioEnabled) {
      void soundEngine.speakSan(current.setupMoves[0], settings.speechRate);
    }
    if (current.setupMoves.length === 1) {
      setPhase('solve');
      solveAtRef.current = Date.now();
    } else {
      setPhase('stepping');
    }
  };

  const stepNextSetupMove = () => {
    if (!current) return;
    const nextCount = setupStepped + 1;
    const san = current.setupMoves[setupStepped];
    if (san && settings.audioEnabled) {
      void soundEngine.speakSan(san, settings.speechRate);
    }
    setSetupStepped(nextCount);
    if (nextCount >= current.setupMoves.length) {
      setPhase('solve');
      solveAtRef.current = Date.now();
    }
  };

  const evaluateMoveSan = useCallback(
    (rawMove: string) => {
      if (!current || phase !== 'solve') return;
      const chess = new Chess(targetState.fen);
      let played;
      try {
        played = chess.move(rawMove);
      } catch {
        const match = chess
          .moves()
          .find(
            (m) =>
              m.replace(/[+#]/g, '').toLowerCase() ===
              rawMove.replace(/[+#]/g, '').toLowerCase(),
          );
        if (match) played = chess.move(match);
      }

      if (!played) {
        if (settings.soundEffectsEnabled) soundEngine.playChime('wrong');
        setFeedback({ ok: false, msg: `"${rawMove}" is not legal in the updated position.` });
        return;
      }

      const normPlayed = played.san.replace(/[+#]/g, '');
      const isRight = current.solutionSans.some(
        (sol) => sol.replace(/[+#]/g, '') === normPlayed,
      );
      const elapsed = Date.now() - solveAtRef.current;

      if (settings.soundEffectsEnabled) {
        soundEngine.playChime(isRight ? 'correct' : 'wrong');
      }

      const nextCorrect = correct + (isRight ? 1 : 0);
      const nextMs = totalMs + elapsed;
      const nextMistakes = isRight
        ? mistakes
        : [...mistakes, `${current.title}: played ${played.san}, solution ${current.solutionSans[0]}`];

      setCorrect(nextCorrect);
      setTotalMs(nextMs);
      setMistakes(nextMistakes);
      setPhase('reveal');
      setFeedback({
        ok: isRight,
        msg: isRight
          ? `Solved with ${played.san}!`
          : `You played ${played.san}. Winning move was ${current.solutionSans[0]}.`,
      });
    },
    [correct, current, mistakes, phase, settings.soundEffectsEnabled, targetState.fen, totalMs],
  );

  const handleBoardClick = (sq: Square) => {
    if (phase !== 'solve') return;
    if (!selectedSq) {
      setSelectedSq(sq);
      return;
    }
    if (selectedSq === sq) {
      setSelectedSq(null);
      return;
    }
    const chess = new Chess(targetState.fen);
    try {
      const mv = chess.move({ from: selectedSq, to: sq, promotion: 'q' });
      setSelectedSq(null);
      if (mv) evaluateMoveSan(mv.san);
    } catch {
      setSelectedSq(sq);
    }
  };

  const handleVoice = useCallback(
    (transcript: string) => {
      if (phase !== 'solve') return;
      const cmd = parseVoiceTurnCommand(transcript, targetState.fen);
      if (cmd.kind === 'move') evaluateMoveSan(cmd.san);
      else setFeedback({ ok: false, msg: `Heard "${transcript}" — could not match a legal move.` });
    },
    [evaluateMoveSan, phase, targetState.fen],
  );

  const nextPuzzle = () => {
    const nextIdx = index + 1;
    if (nextIdx >= totalPuzzles) {
      const rec: SessionRecord = {
        id: crypto.randomUUID(),
        drillId,
        stage: 4,
        startedAt: startedAtRef.current,
        completedAt: Date.now(),
        durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
        attempts: totalPuzzles,
        correct,
        accuracy: correct / Math.max(1, totalPuzzles),
        avgResponseMs: Math.round(totalMs / Math.max(1, totalPuzzles)),
        maxBlindPlies: isMemory ? 1 : Math.max(...queue.map((p) => p.setupMoves.length)),
        visibilityMode: solveVisibility,
        perspective: perspective === 'random' ? 'mixed' : perspective,
        mistakeNotes: mistakes,
      };
      setSummary(rec);
      onComplete(rec);
    } else {
      setIndex(nextIdx);
      setPhase('study');
      setSetupStepped(0);
      setFeedback(null);
      setShowHint(false);
      setSelectedSq(null);
    }
  };

  const styleTabs: Array<[TacticStyle, string]> = isMemory
    ? [
        ['guided', 'Tokens'],
        ['blank', 'Blank'],
        ['hard', 'Text'],
      ]
    : isDeep
      ? [
          ['guided', '3-Ply'],
          ['blank', '4-Ply'],
          ['hard', 'Blank'],
        ]
      : [
          ['guided', '1-Ply'],
          ['blank', '2-Ply'],
          ['hard', 'Blank'],
        ];

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-[var(--surface-canvas)]">
      <DrillHeader
        title={def.title}
        subtitle={
          !summary && current
            ? `Step ${def.stepCode} — Puzzle ${index + 1} of ${totalPuzzles} (${current.motif})`
            : `Step ${def.stepCode}`
        }
        progress={!summary ? index / Math.max(1, totalPuzzles) : undefined}
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <div className="flex-1 overflow-y-auto">
          <SessionSummary
            drillId={drillId}
            record={summary}
            onRepeat={() => resetSession(style, perspective)}
            onDone={onBack}
            onNextStep={onNextStep}
          />
        </div>
      ) : (
        current && (
          <DrillStage
            topBar={
              <>
                <SegmentedTabs
                  options={styleTabs.map(([id, label]) => ({ id, label }))}
                  value={style}
                  onChange={(s) => resetSession(s, perspective)}
                />
                <SideSwitcher
                  value={perspective}
                  onChange={(p) => resetSession(style, p)}
                />
              </>
            }
            board={
              phase === 'study' && studyFormat === 'textual' ? (
                <div className="w-full h-full bg-[#262421] text-[#EFF4F1] rounded-[4px] p-4 sm:p-6 lg:p-8 flex flex-col justify-center gap-3 lg:gap-4 overflow-hidden">
                  <div className="text-xs sm:text-sm lg:text-base font-semibold text-[#C9C6BF]">
                    Build position ({textSummary.turn} to move)
                  </div>
                  <div className="p-2.5 sm:p-3.5 lg:p-4 rounded-lg bg-[#34312D]">
                    <div className="text-[11px] sm:text-xs font-semibold text-[#A8A49D] mb-1">White</div>
                    <div className="font-notation text-xs sm:text-sm lg:text-base text-white leading-relaxed">
                      {textSummary.white.join(', ')}
                    </div>
                  </div>
                  <div className="p-2.5 sm:p-3.5 lg:p-4 rounded-lg bg-[#1D1B18]">
                    <div className="text-[11px] sm:text-xs font-semibold text-[#A8A49D] mb-1">Black</div>
                    <div className="font-notation text-xs sm:text-sm lg:text-base text-[#E4E1DA] leading-relaxed">
                      {textSummary.black.join(', ')}
                    </div>
                  </div>
                </div>
              ) : (
                <ChessBoard
                  pieces={boardMapFromFen(
                    phase === 'reveal'
                      ? targetState.fen
                      : !isMemory
                        ? current.fen
                        : targetState.fen,
                  )}
                  orientation={targetState.turn}
                  visibility={
                    phase === 'study' || phase === 'reveal'
                      ? 'normal'
                      : frozenBoardOnSolve
                        ? 'normal'
                        : solveVisibility
                  }
                  showCoordinates={settings.showCoordinates}
                  selectedSquare={selectedSq}
                  onSquareClick={handleBoardClick}
                  disabled={phase !== 'solve'}
                />
              )
            }
            panel={
              <>
                <div className="surface-card rounded-2xl p-2.5 sm:p-3 xl:p-4 space-y-1.5 sm:space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs sm:text-sm font-bold m-0 text-[var(--ink-primary)] truncate">
                      {current.title}
                    </h3>
                    <OrientationChip orientation={targetState.turn} compact />
                  </div>

                  {phase === 'study' && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[var(--ink-secondary)]">
                        {isMemory
                          ? 'Anchor pieces, then hide.'
                          : `Tap through ${current.setupMoves.length} setup move${current.setupMoves.length > 1 ? 's' : ''}.`}
                      </span>
                      <button
                        type="button"
                        onClick={beginSteppingOrSolve}
                        className="shrink-0 px-3 py-1.5 rounded-lg bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        {isMemory ? 'Hide & solve' : 'Move 1'}
                      </button>
                    </div>
                  )}

                  {(phase === 'stepping' || (phase === 'solve' && current.setupMoves.length > 0)) && (
                    <div className="p-2 rounded-lg bg-[var(--accent-amber-soft)] border border-[#E8D2AC] space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[var(--accent-amber)]">
                          Setup ({setupStepped}/{current.setupMoves.length}):{' '}
                          <strong className="font-notation text-xs text-[var(--ink-primary)]">
                            {current.setupMoves.slice(0, setupStepped).join(' → ')}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const last = current.setupMoves[Math.max(0, setupStepped - 1)];
                            if (last) void soundEngine.speakSan(last, settings.speechRate);
                          }}
                          className="text-[var(--accent-amber)] cursor-pointer shrink-0 ml-1"
                          aria-label="Repeat setup move"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {phase === 'stepping' && (
                        <button
                          type="button"
                          onClick={stepNextSetupMove}
                          className="w-full py-1.5 rounded-md bg-[var(--accent-amber)] text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <SkipForward className="w-3.5 h-3.5" />
                          Next move ({setupStepped + 1}/{current.setupMoves.length})
                        </button>
                      )}
                    </div>
                  )}

                  {phase === 'solve' && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[var(--ink-secondary)]">
                        {showHint ? current.hint : `Enter winning move for ${targetState.turn === 'w' ? 'White' : 'Black'}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowHint((h) => !h)}
                        className="shrink-0 inline-flex items-center gap-1 text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                      >
                        <Lightbulb className="w-3 h-3" />
                        Hint
                      </button>
                    </div>
                  )}

                  {feedback && (
                    <div
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium ${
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
                      onClick={nextPuzzle}
                      className="w-full py-2 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-xs sm:text-sm cursor-pointer"
                    >
                      {index + 1 >= totalPuzzles ? 'View summary' : 'Next puzzle'}
                    </button>
                  )}
                </div>

                {phase === 'solve' && (
                  <>
                    <SanKeypad
                      mode="san"
                      legalSans={targetState.legalSans}
                      onSubmit={evaluateMoveSan}
                      placeholder="Winning move (e.g. Rd8)"
                    />
                    <VoiceControl
                      compact
                      onTranscript={handleVoice}
                      hint='Speak move (e.g. "Rook d8")'
                    />
                  </>
                )}
              </>
            }
          />
        )
      )}
    </div>
  );
}
