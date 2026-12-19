import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { EyeOff, Lightbulb, Volume2 } from 'lucide-react';
import type { SessionRecord, UserSettings, VisibilityMode } from '../types/chess';
import { BLIND_PUZZLES, type BlindPuzzle } from '../data/puzzles';
import { boardMapFromFen, getPieceName } from '../engine/chessHelpers';
import { parseVoiceTurnCommand } from '../engine/voiceParser';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { SanKeypad } from '../components/SanKeypad';
import { SessionSummary } from '../components/SessionSummary';
import { VoiceControl } from '../components/VoiceControl';

interface BlindTacticsDrillProps {
  kind: 'memory' | 'stepback';
  settings: UserSettings;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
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

export function BlindTacticsDrill({
  kind,
  settings,
  onComplete,
  onBack,
  onToggleAudio,
}: BlindTacticsDrillProps) {
  const pool = useMemo(
    () => BLIND_PUZZLES.filter((p) => p.kind === kind),
    [kind],
  );
  const totalPuzzles = Math.min(6, pool.length);

  const [studyFormat, setStudyFormat] = useState<'visual' | 'textual'>('visual');
  const [solveVisibility, setSolveVisibility] = useState<VisibilityMode>(
    kind === 'memory' ? 'blank' : 'blank',
  );
  const [started, setStarted] = useState(false);

  const [queue, setQueue] = useState<BlindPuzzle[]>(() => pool.slice(0, totalPuzzles));
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<'study' | 'solve' | 'reveal'>('study');
  const [selectedSq, setSelectedSq] = useState<Square | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [correct, setCorrect] = useState(0);
  const [totalMs, setTotalMs] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  const startedAtRef = useRef(Date.now());
  const solveAtRef = useRef(Date.now());

  const current = queue[index];

  // Compute target FEN after setupMoves (for stepback)
  const targetState = useMemo(() => {
    if (!current) return { fen: new Chess().fen(), legalSans: [] as string[], turn: 'w' as const };
    const c = new Chess(current.fen);
    for (const mv of current.setupMoves) {
      c.move(mv);
    }
    return {
      fen: c.fen(),
      legalSans: c.moves(),
      turn: c.turn(),
    };
  }, [current]);

  const textSummary = useMemo(
    () => (current ? describePositionText(current.fen) : { white: [], black: [], turn: 'White' }),
    [current],
  );

  useEffect(() => {
    return () => soundEngine.stopSpeech();
  }, []);

  const startSession = () => {
    void soundEngine.preload();
    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, totalPuzzles);
    setQueue(shuffled);
    setIndex(0);
    setCorrect(0);
    setTotalMs(0);
    setMistakes([]);
    setSummary(null);
    setFeedback(null);
    setShowHint(false);
    setSelectedSq(null);
    setPhase('study');
    startedAtRef.current = Date.now();
    setStarted(true);
  };

  const speakSetupMoves = useCallback(
    async (puzzle: BlindPuzzle) => {
      if (!settings.audioEnabled || puzzle.setupMoves.length === 0) return;
      for (const san of puzzle.setupMoves) {
        await soundEngine.speakSan(san, settings.speechRate);
        await new Promise((r) => setTimeout(r, 950));
      }
    },
    [settings.audioEnabled, settings.speechRate],
  );

  const beginSolve = () => {
    setPhase('solve');
    setSelectedSq(null);
    solveAtRef.current = Date.now();
    if (current && current.setupMoves.length > 0) {
      void speakSetupMoves(current);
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
        // Try forgiving match stripping check symbols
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
        setFeedback({ ok: false, msg: `"${rawMove}" is not a legal move in the updated position.` });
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
      if (cmd.kind === 'move') {
        evaluateMoveSan(cmd.san);
      } else {
        setFeedback({ ok: false, msg: `Heard "${transcript}" — could not match a legal move.` });
      }
    },
    [evaluateMoveSan, phase, targetState.fen],
  );

  const nextPuzzle = () => {
    const nextIdx = index + 1;
    if (nextIdx >= totalPuzzles) {
      const rec: SessionRecord = {
        id: crypto.randomUUID(),
        drillId: kind === 'memory' ? 'memory-tactics' : 'stepback-tactics',
        stage: 4,
        startedAt: startedAtRef.current,
        completedAt: Date.now(),
        durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
        attempts: totalPuzzles,
        correct,
        accuracy: correct / totalPuzzles,
        avgResponseMs: Math.round(totalMs / Math.max(1, totalPuzzles)),
        maxBlindPlies: kind === 'stepback' ? Math.max(...queue.map((p) => p.setupMoves.length)) : 1,
        visibilityMode: solveVisibility,
        mistakeNotes: mistakes,
      };
      setSummary(rec);
      onComplete(rec);
    } else {
      setIndex(nextIdx);
      setPhase('study');
      setFeedback(null);
      setShowHint(false);
      setSelectedSq(null);
    }
  };

  const title = kind === 'memory' ? 'Memory & Textual Tactics' : 'Stepback Visualization';

  return (
    <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
      <DrillHeader
        title={title}
        subtitle={
          started && !summary && current
            ? `Puzzle ${index + 1} of ${totalPuzzles} · ${current.motif}`
            : 'Stage 4 · Blindfold Tactics'
        }
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <SessionSummary
          drillId={kind === 'memory' ? 'memory-tactics' : 'stepback-tactics'}
          record={summary}
          onRepeat={startSession}
          onDone={onBack}
        />
      ) : !started ? (
        <div className="max-w-lg mx-auto w-full px-4 py-8">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold m-0 text-[var(--ink-primary)]">
                {kind === 'memory'
                  ? 'Memorize the position, then solve without pieces'
                  : 'Update a frozen board in your head, then find the tactic'}
              </h2>
              <p className="text-sm text-[var(--ink-secondary)] mt-1 m-0">
                {kind === 'memory'
                  ? 'Study either a board diagram or NoirChess-style text coordinates, hide the pieces, and enter the winning move.'
                  : 'Inspect the starting diagram, then visualize 1 to 4 setup moves without the board updating before solving.'}
              </p>
            </div>

            {kind === 'memory' && (
              <div>
                <div className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Study format
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['visual', 'Board diagram'],
                      ['textual', 'Text coordinates only'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setStudyFormat(val)}
                      className={`py-2 rounded-lg text-sm font-medium border cursor-pointer ${
                        studyFormat === val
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

            <div>
              <div className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                Solve mode visibility
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['colored-tokens', 'Colored tokens'],
                    ['neutral-tokens', 'Neutral tokens'],
                    ['blank', 'Blank board'],
                  ] as const
                ).map(([vis, label]) => (
                  <button
                    key={vis}
                    type="button"
                    onClick={() => setSolveVisibility(vis)}
                    className={`py-2 px-2 rounded-lg text-xs font-medium border cursor-pointer ${
                      solveVisibility === vis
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
              Start {totalPuzzles}-puzzle set
            </button>
          </div>
        </div>
      ) : (
        current && (
          <div className="flex-1 max-w-4xl mx-auto w-full px-4 py-4 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6">
            {/* Left: Board or Textual Card */}
            <div className="w-full max-w-[460px]">
              {phase === 'study' && kind === 'memory' && studyFormat === 'textual' ? (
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
                      : kind === 'stepback'
                        ? current.fen // stays frozen on starting position during stepback!
                        : targetState.fen,
                  )}
                  orientation={targetState.turn}
                  visibility={
                    phase === 'study' || phase === 'reveal'
                      ? 'normal'
                      : kind === 'stepback' && solveVisibility !== 'blank'
                        ? 'normal' // frozen visual board for stepback unless user chose blank
                        : solveVisibility
                  }
                  showCoordinates={settings.showCoordinates}
                  selectedSquare={selectedSq}
                  onSquareClick={handleBoardClick}
                  disabled={phase !== 'solve'}
                />
              )}
            </div>

            {/* Right: Phase Controls, Keypad, Voice */}
            <div className="w-full max-w-[460px] lg:w-80 flex flex-col gap-3">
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
                      {kind === 'memory'
                        ? 'Take as long as you need to anchor every piece. When ready, switch to blindfold solve.'
                        : `Study the starting board. When you click Begin, ${current.setupMoves.length} move${current.setupMoves.length > 1 ? 's' : ''} will be played mentally without updating the board.`}
                    </p>
                    <button
                      type="button"
                      onClick={beginSolve}
                      className="w-full py-2.5 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <EyeOff className="w-4 h-4" />
                      {kind === 'memory' ? 'Hide & solve' : 'Begin stepback moves'}
                    </button>
                  </>
                )}

                {phase === 'solve' && (
                  <>
                    {current.setupMoves.length > 0 && (
                      <div className="p-3 rounded-xl bg-[var(--accent-amber-soft)] border border-[#E8D2AC] space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[var(--accent-amber)]">
                            Visualize these moves:
                          </span>
                          <button
                            type="button"
                            onClick={() => void speakSetupMoves(current)}
                            className="inline-flex items-center gap-1 text-xs text-[var(--accent-amber)] cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            Speak
                          </button>
                        </div>
                        <div className="font-notation text-base font-bold text-[var(--ink-primary)]">
                          {current.setupMoves.join('  →  ')}
                        </div>
                      </div>
                    )}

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
        )
      )}
    </div>
  );
}
