import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { EyeOff, Lightbulb, SkipForward, Volume2 } from 'lucide-react';
import type {
  DrillId,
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
import { SanKeypad } from '../components/SanKeypad';
import { SessionSummary } from '../components/SessionSummary';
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

function selectPool(
  drillId: 'memory-tactics' | 'stepback-tactics' | 'deep-stepback',
  style: TacticStyle,
): BlindPuzzle[] {
  if (drillId === 'memory-tactics') {
    return BLIND_PUZZLES.filter((p) => p.kind === 'memory');
  }
  if (drillId === 'deep-stepback') {
    if (style === 'guided') return BLIND_PUZZLES.filter((p) => p.kind === 'stepback' && p.setupMoves.length === 3);
    if (style === 'blank') return BLIND_PUZZLES.filter((p) => p.kind === 'stepback' && p.setupMoves.length >= 4);
    return BLIND_PUZZLES.filter((p) => p.kind === 'stepback' && p.setupMoves.length >= 3);
  }
  // stepback-tactics (1-2 plies)
  if (style === 'guided') return BLIND_PUZZLES.filter((p) => p.kind === 'stepback' && p.setupMoves.length === 1);
  return BLIND_PUZZLES.filter((p) => p.kind === 'stepback' && p.setupMoves.length === 2);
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
  const [queue, setQueue] = useState<BlindPuzzle[]>(() =>
    selectPool(drillId, 'guided').slice(0, 5),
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
    (nextStyle: TacticStyle) => {
      void soundEngine.preload();
      const pool = selectPool(drillId, nextStyle);
      const list = [...pool].sort(() => Math.random() - 0.5).slice(0, Math.min(5, pool.length));
      setStyle(nextStyle);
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
    [drillId],
  );

  useEffect(() => {
    resetSession('guided');
    return () => soundEngine.stopSpeech();
  }, [drillId, resetSession]);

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
        ['guided', 'Colored Tokens'],
        ['blank', 'Blank Board'],
        ['hard', 'Text List'],
      ]
    : isDeep
      ? [
          ['guided', '3-Ply (Frozen)'],
          ['blank', '4-Ply (Frozen)'],
          ['hard', '3–4 Ply (Blank)'],
        ]
      : [
          ['guided', '1-Ply'],
          ['blank', '2-Ply'],
          ['hard', '2-Ply (Blank)'],
        ];

  return (
    <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
      <DrillHeader
        title={def.title}
        subtitle={
          !summary && current
            ? `Step ${def.stepCode} · Puzzle ${index + 1} of ${totalPuzzles} · ${current.motif}`
            : `Step ${def.stepCode}`
        }
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <SessionSummary
          drillId={drillId}
          record={summary}
          onRepeat={() => resetSession(style)}
          onDone={onBack}
          onNextStep={onNextStep}
        />
      ) : (
        current && (
          <div className="flex-1 max-w-4xl mx-auto w-full px-4 py-4 space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {styleTabs.map(([s, label]) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => resetSession(s)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    style === s
                      ? 'bg-[var(--accent-ring)] text-white'
                      : 'bg-[var(--surface-panel)] border border-[var(--border-subtle)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6">
              <div className="w-full max-w-[460px]">
                {phase === 'study' && studyFormat === 'textual' ? (
                  <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-4">
                    <div className="text-sm font-semibold text-[var(--ink-primary)]">
                      Build this position in your mind ({textSummary.turn} to move)
                    </div>
                    <div className="space-y-2 text-sm">
                      <div className="p-3 rounded-xl bg-[var(--surface-subtle)]">
                        <div className="text-xs font-semibold text-[var(--ink-muted)] mb-1">
                          White pieces
                        </div>
                        <div className="font-notation text-[var(--ink-primary)]">
                          {textSummary.white.join(', ')}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-[#1F2C25] text-[#EFF4F1]">
                        <div className="text-xs font-semibold text-[#9EB0A5] mb-1">
                          Black pieces
                        </div>
                        <div className="font-notation">{textSummary.black.join(', ')}</div>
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
                )}
              </div>

              <div className="w-full max-w-[460px] lg:w-84 flex flex-col gap-3">
                <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold m-0 text-[var(--ink-primary)]">
                      {current.title}
                    </h3>
                    <span className="text-xs text-[var(--ink-muted)]">
                      {targetState.turn === 'w' ? 'White to win' : 'Black to win'}
                    </span>
                  </div>

                  {phase === 'study' && (
                    <>
                      <p className="text-xs text-[var(--ink-secondary)] m-0">
                        {isMemory
                          ? 'Anchor every piece mentally, then switch to blind solve.'
                          : `Study the starting board, then tap through ${current.setupMoves.length} setup move${current.setupMoves.length > 1 ? 's' : ''} one by one without the board updating.`}
                      </p>
                      <button
                        type="button"
                        onClick={beginSteppingOrSolve}
                        className="w-full py-2.5 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <EyeOff className="w-4 h-4" />
                        {isMemory ? 'Hide & solve' : 'Show setup move 1'}
                      </button>
                    </>
                  )}

                  {(phase === 'stepping' || (phase === 'solve' && current.setupMoves.length > 0)) && (
                    <div className="p-3 rounded-xl bg-[var(--accent-amber-soft)] border border-[#E8D2AC] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[var(--accent-amber)]">
                          Mental setup ({setupStepped}/{current.setupMoves.length}):
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const last = current.setupMoves[Math.max(0, setupStepped - 1)];
                            if (last) void soundEngine.speakSan(last, settings.speechRate);
                          }}
                          className="inline-flex items-center gap-1 text-xs text-[var(--accent-amber)] cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          Repeat
                        </button>
                      </div>
                      <div className="font-notation text-base font-bold text-[var(--ink-primary)]">
                        {current.setupMoves.slice(0, setupStepped).join('  →  ')}
                      </div>

                      {phase === 'stepping' && (
                        <button
                          type="button"
                          onClick={stepNextSetupMove}
                          className="w-full py-2 rounded-lg bg-[var(--accent-amber)] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <SkipForward className="w-3.5 h-3.5" />
                          Next setup move ({setupStepped + 1}/{current.setupMoves.length})
                        </button>
                      )}
                    </div>
                  )}

                  {phase === 'solve' && (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-[var(--ink-secondary)]">
                          Enter winning move for {targetState.turn === 'w' ? 'White' : 'Black'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowHint((h) => !h)}
                          className="inline-flex items-center gap-1 text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                        >
                          <Lightbulb className="w-3.5 h-3.5" />
                          Hint
                        </button>
                      </div>
                      {showHint && (
                        <p className="text-xs text-[var(--ink-secondary)] bg-[var(--surface-subtle)] rounded-lg p-2.5 m-0">
                          {current.hint}
                        </p>
                      )}
                    </>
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
                      onClick={nextPuzzle}
                      className="w-full py-2.5 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-sm cursor-pointer"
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
                      placeholder="Enter winning move (e.g. Rd8)"
                    />
                    <VoiceControl
                      onTranscript={handleVoice}
                      hint='Speak move (e.g. "Rook d8", "Knight c7")'
                    />
                  </>
                )}
              </div>
            </div>
          </div>
        )
      )}
    </div>
  );
}
