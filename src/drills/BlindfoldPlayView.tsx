import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import {
  Compass,
  Eye,
  Flag,
  HelpCircle,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type {
  ActiveGameSnapshot,
  Color,
  DrillId,
  PerspectiveMode,
  PieceType,
  SessionRecord,
  UserSettings,
  VisibilityMode,
} from '../types/chess';
import { DRILLS } from '../data/curriculum';
import { MINI_GAME_SETUPS, type MiniGameSetup } from '../data/endgames';
import { flipFenSide } from '../engine/chessHelpers';
import { clearActiveGame, saveActiveGame } from '../storage/db';
import { stockfishEngine } from '../engine/stockfishEngine';
import {
  buildVerbalAnchor,
  queryPieceLocations,
  querySquare,
} from '../engine/verbalNarrator';
import { parseVoiceTurnCommand } from '../engine/voiceParser';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard, type BoardPiece } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { DrillStage } from '../components/DrillStage';
import { SanKeypad } from '../components/SanKeypad';
import { SegmentedTabs } from '../components/SegmentedTabs';
import { SessionSummary } from '../components/SessionSummary';
import { SideSwitcher } from '../components/SideSwitcher';
import { VoiceControl } from '../components/VoiceControl';

export type PlayDrillMode = ActiveGameSnapshot['mode'];

interface BlindfoldPlayViewProps {
  mode: PlayDrillMode;
  settings: UserSettings;
  resumeSnapshot?: ActiveGameSnapshot | null;
  recommendedPerspective?: PerspectiveMode;
  sidesMastered?: { w: boolean; b: boolean };
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
  onNextStep?: (nextId: DrillId) => void;
}

const VIS_LABELS: Record<VisibilityMode, string> = {
  normal: 'Normal',
  'colored-tokens': 'Colored tokens',
  'neutral-tokens': 'Neutral tokens',
  'fade-out': 'Fade-out',
  blank: 'Blank board',
};

function getPresetConfig(
  mode: PlayDrillMode,
  defaultElo: number,
): {
  vis: VisibilityMode;
  elo: number;
  peeks: number;
  autoReveal: number;
  targetMoves: number;
  setupId: string;
} {
  if (mode === 'mini-game') {
    return { vis: 'colored-tokens', elo: 650, peeks: 5, autoReveal: 0, targetMoves: 0, setupId: 'kr-vs-k' };
  }
  if (mode === 'opening-sprint') {
    return { vis: 'colored-tokens', elo: 550, peeks: 3, autoReveal: 0, targetMoves: 4, setupId: 'kr-vs-k' };
  }
  if (mode === 'token-game') {
    return { vis: 'colored-tokens', elo: 650, peeks: 5, autoReveal: 0, targetMoves: 0, setupId: 'kr-vs-k' };
  }
  if (mode === 'blindfold-rung-1') {
    return { vis: 'blank', elo: 500, peeks: 5, autoReveal: 4, targetMoves: 0, setupId: 'kr-vs-k' };
  }
  if (mode === 'blindfold-rung-2') {
    return { vis: 'blank', elo: 600, peeks: 0, autoReveal: 0, targetMoves: 0, setupId: 'kr-vs-k' };
  }
  return {
    vis: 'blank',
    elo: Math.max(700, defaultElo),
    peeks: 0,
    autoReveal: 0,
    targetMoves: 0,
    setupId: 'kr-vs-k',
  };
}

export function BlindfoldPlayView({
  mode,
  settings,
  resumeSnapshot = null,
  recommendedPerspective = 'w',
  sidesMastered,
  onComplete,
  onBack,
  onToggleAudio,
  onNextStep,
}: BlindfoldPlayViewProps) {
  const def = DRILLS[mode];
  const resuming = Boolean(resumeSnapshot && resumeSnapshot.mode === mode);
  const preset = getPresetConfig(mode, settings.preferredBotElo);
  const usesReducedSetup = mode === 'mini-game' || mode === 'ring-3-capstone';

  const initialSetup =
    MINI_GAME_SETUPS.find(
      (s) => s.id === (resuming && resumeSnapshot?.setupId ? resumeSnapshot.setupId : preset.setupId),
    ) ?? MINI_GAME_SETUPS[0];

  const [sideChoice, setSideChoice] = useState<PerspectiveMode>(() =>
    resuming && resumeSnapshot ? resumeSnapshot.playerColor : recommendedPerspective,
  );
  const [selectedSetup, setSelectedSetup] = useState<MiniGameSetup>(initialSetup);
  const [visibility, setVisibility] = useState<VisibilityMode>(
    resuming && resumeSnapshot ? resumeSnapshot.visibility : preset.vis,
  );
  const [playerColor, setPlayerColor] = useState<Color>(() => {
    if (resuming && resumeSnapshot) return resumeSnapshot.playerColor;
    if (recommendedPerspective === 'random') return Math.random() < 0.5 ? 'w' : 'b';
    return recommendedPerspective;
  });
  const [botElo, setBotElo] = useState<number>(
    resuming && resumeSnapshot ? resumeSnapshot.botElo : preset.elo,
  );
  const [peekBudget, setPeekBudget] = useState<number>(
    resuming && resumeSnapshot ? resumeSnapshot.peekBudget : preset.peeks,
  );
  const [autoRevealEvery, setAutoRevealEvery] = useState<number>(
    resuming && resumeSnapshot ? resumeSnapshot.autoRevealEvery : preset.autoReveal,
  );
  const [targetMoves, setTargetMoves] = useState<number>(
    resuming && resumeSnapshot?.targetMoves !== undefined
      ? resumeSnapshot.targetMoves
      : preset.targetMoves,
  );
  const [optionsOpen, setOptionsOpen] = useState(false);

  const initialFen = resuming && resumeSnapshot
    ? resumeSnapshot.fen
    : usesReducedSetup
      ? playerColor === 'b'
        ? flipFenSide(initialSetup.fen)
        : initialSetup.fen
      : new Chess().fen();

  const [fen, setFen] = useState<string>(initialFen);
  const [history, setHistory] = useState<string[]>(() =>
    resuming && resumeSnapshot ? resumeSnapshot.history : [],
  );
  const [lastMovedPlyBySquare, setLastMovedPlyBySquare] = useState<Record<string, number>>(() =>
    resuming && resumeSnapshot ? resumeSnapshot.lastMovedPlyBySquare : {},
  );
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(() =>
    resuming && resumeSnapshot ? resumeSnapshot.lastMove : null,
  );
  const [selectedSq, setSelectedSq] = useState<Square | null>(null);
  const [botThinking, setBotThinking] = useState(false);

  const [tempRevealMode, setTempRevealMode] = useState<'none' | 'normal' | 'tokens'>('none');
  const [peeksUsed, setPeeksUsed] = useState(() =>
    resuming && resumeSnapshot ? resumeSnapshot.peeksUsed : 0,
  );
  const [illegalAttempts, setIllegalAttempts] = useState(() =>
    resuming && resumeSnapshot ? resumeSnapshot.illegalAttempts : 0,
  );
  const [firstPeekMove, setFirstPeekMove] = useState<number | undefined>(() =>
    resuming && resumeSnapshot ? resumeSnapshot.firstPeekMove : undefined,
  );
  const [firstIllegalMove, setFirstIllegalMove] = useState<number | undefined>(() =>
    resuming && resumeSnapshot ? resumeSnapshot.firstIllegalMove : undefined,
  );
  const [blindStreak, setBlindStreak] = useState(() =>
    resuming && resumeSnapshot ? resumeSnapshot.blindStreak : 0,
  );
  const [maxBlindStreak, setMaxBlindStreak] = useState(() =>
    resuming && resumeSnapshot ? resumeSnapshot.maxBlindStreak : 0,
  );
  const [anchorMessage, setAnchorMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [mistakeNotes, setMistakeNotes] = useState<string[]>(() =>
    resuming && resumeSnapshot ? resumeSnapshot.mistakeNotes : [],
  );
  const [queryOpen, setQueryOpen] = useState(false);
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  const chessRef = useRef<Chess>(
    (() => {
      const c = new Chess();
      if (resuming && resumeSnapshot) {
        if (resumeSnapshot.pgn) {
          try {
            c.loadPgn(resumeSnapshot.pgn);
            return c;
          } catch {
            // fallback
          }
        }
        c.load(resumeSnapshot.fen);
      } else if (usesReducedSetup) {
        c.load(initialFen);
      }
      return c;
    })(),
  );
  const startedAtRef = useRef<number>(
    resuming && resumeSnapshot ? resumeSnapshot.startedAt : Date.now(),
  );
  const revealTimerRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  const isPlayerTurn = useMemo(() => {
    const c = new Chess(fen);
    return !c.isGameOver() && c.turn() === playerColor;
  }, [fen, playerColor]);

  const legalSans = useMemo(() => new Chess(fen).moves(), [fen]);

  const legalTargetsForSelected = useMemo(() => {
    if (!selectedSq || visibility === 'blank') return {};
    const c = new Chess(fen);
    const out: Record<string, 'legal'> = {};
    for (const m of c.moves({ square: selectedSq, verbose: true })) out[m.to] = 'legal';
    return out;
  }, [fen, selectedSq, visibility]);

  useEffect(() => {
    void soundEngine.preload();
    void stockfishEngine.init();
    return () => {
      if (revealTimerRef.current) window.clearTimeout(revealTimerRef.current);
      soundEngine.stopSpeech();
    };
  }, []);

  useEffect(() => {
    if (summary || finishedRef.current) return;
    if (history.length === 0) return;
    saveActiveGame({
      mode,
      setupId: usesReducedSetup ? selectedSetup.id : undefined,
      targetMoves,
      fen,
      pgn: chessRef.current.pgn(),
      history,
      lastMovedPlyBySquare,
      lastMove,
      visibility,
      playerColor,
      botElo,
      peekBudget,
      autoRevealEvery,
      peeksUsed,
      illegalAttempts,
      firstPeekMove,
      firstIllegalMove,
      blindStreak,
      maxBlindStreak,
      mistakeNotes,
      startedAt: startedAtRef.current,
      updatedAt: Date.now(),
    });
  }, [
    autoRevealEvery,
    blindStreak,
    botElo,
    fen,
    firstIllegalMove,
    firstPeekMove,
    history,
    illegalAttempts,
    lastMove,
    lastMovedPlyBySquare,
    maxBlindStreak,
    mistakeNotes,
    mode,
    peekBudget,
    peeksUsed,
    playerColor,
    selectedSetup.id,
    summary,
    targetMoves,
    usesReducedSetup,
    visibility,
  ]);

  const flashBoard = useCallback((kind: 'normal' | 'tokens', durationMs = 2600) => {
    if (revealTimerRef.current) window.clearTimeout(revealTimerRef.current);
    setTempRevealMode(kind);
    revealTimerRef.current = window.setTimeout(() => {
      setTempRevealMode('none');
    }, durationMs);
  }, []);

  const concludeGame = useCallback(
    (result: 'win' | 'loss' | 'draw' | 'completed') => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      clearActiveGame();

      const totalPlayerMoves = Math.max(1, Math.ceil(chessRef.current.history().length / 2));
      const cleanRatio = Math.max(
        0,
        (totalPlayerMoves - illegalAttempts) / Math.max(1, totalPlayerMoves + illegalAttempts),
      );

      const rec: SessionRecord = {
        id: crypto.randomUUID(),
        drillId: mode,
        stage: def.stage,
        startedAt: startedAtRef.current,
        completedAt: Date.now(),
        durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
        attempts: totalPlayerMoves + illegalAttempts,
        correct: totalPlayerMoves,
        accuracy: Number(cleanRatio.toFixed(2)),
        avgResponseMs: Math.round(
          (Date.now() - startedAtRef.current) / Math.max(1, totalPlayerMoves),
        ),
        maxBlindPlies: Math.max(maxBlindStreak, chessRef.current.history().length),
        peeksUsed,
        illegalAttempts,
        firstPeekMove,
        firstIllegalMove,
        botElo,
        visibilityMode: visibility,
        perspective: playerColor,
        result,
        mistakeNotes,
        pgn: chessRef.current.pgn(),
      };
      setSummary(rec);
      onComplete(rec);
    },
    [
      botElo,
      def.stage,
      firstIllegalMove,
      firstPeekMove,
      illegalAttempts,
      maxBlindStreak,
      mistakeNotes,
      mode,
      onComplete,
      peeksUsed,
      playerColor,
      visibility,
    ],
  );

  const checkGameOver = useCallback(
    (c: Chess): boolean => {
      if (targetMoves > 0 && c.history().length >= targetMoves * 2) {
        concludeGame('completed');
        return true;
      }
      if (!c.isGameOver()) return false;
      if (c.isCheckmate()) {
        const winner: Color = c.turn() === 'w' ? 'b' : 'w';
        concludeGame(winner === playerColor ? 'win' : 'loss');
      } else {
        concludeGame('draw');
      }
      return true;
    },
    [concludeGame, playerColor, targetMoves],
  );

  const triggerBotMove = useCallback(
    async (eloOverride?: number, colorOverride?: Color) => {
      const c = chessRef.current;
      const pColor = colorOverride ?? playerColor;
      if (c.isGameOver() || c.turn() === pColor) return;
      setBotThinking(true);

      await new Promise((r) => setTimeout(r, 600));
      const uci = await stockfishEngine.getBestMove(c.fen(), eloOverride ?? botElo);
      setBotThinking(false);
      if (!uci || finishedRef.current) return;

      const from = uci.slice(0, 2) as Square;
      const to = uci.slice(2, 4) as Square;
      const promotion = uci.length > 4 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined;

      try {
        const mv = c.move({ from, to, promotion });
        if (!mv) return;
        const newPly = c.history().length;
        setFen(c.fen());
        setHistory(c.history());
        setLastMove({ from: mv.from, to: mv.to });
        setLastMovedPlyBySquare((prev) => ({ ...prev, [mv.to]: newPly }));

        setBlindStreak((s) => {
          const next = s + 1;
          setMaxBlindStreak((m) => Math.max(m, next));
          return next;
        });

        if (settings.audioEnabled) {
          void soundEngine.speakSan(mv.san, settings.speechRate);
        } else if (settings.soundEffectsEnabled) {
          soundEngine.playChime(
            mv.san.includes('+') || mv.san.includes('#')
              ? 'check'
              : mv.captured
                ? 'capture'
                : 'move',
          );
        }

        if (autoRevealEvery > 0 && newPly % (autoRevealEvery * 2) === 0) {
          flashBoard('normal', 3000);
        }

        checkGameOver(c);
      } catch {
        // ignore stale move
      }
    },
    [
      autoRevealEvery,
      botElo,
      checkGameOver,
      flashBoard,
      playerColor,
      settings.audioEnabled,
      settings.soundEffectsEnabled,
      settings.speechRate,
    ],
  );

  const startNewGame = useCallback(
    (setupOverride?: MiniGameSetup, colorOverride?: Color, eloOverride?: number) => {
      void soundEngine.preload();
      clearActiveGame();
      const chosenSetup = setupOverride ?? selectedSetup;
      const chosenColor = colorOverride ?? playerColor;
      const startFen = usesReducedSetup
        ? chosenColor === 'b'
          ? flipFenSide(chosenSetup.fen)
          : chosenSetup.fen
        : new Chess().fen();
      const c = new Chess(startFen);
      chessRef.current = c;
      finishedRef.current = false;
      startedAtRef.current = Date.now();

      setFen(c.fen());
      setHistory([]);
      setLastMove(null);
      setLastMovedPlyBySquare({});
      setSelectedSq(null);
      setPeeksUsed(0);
      setIllegalAttempts(0);
      setFirstPeekMove(undefined);
      setFirstIllegalMove(undefined);
      setBlindStreak(0);
      setMaxBlindStreak(0);
      setAnchorMessage(null);
      setErrorMessage(null);
      setMistakeNotes([]);
      setTempRevealMode('none');
      setSummary(null);
      setOptionsOpen(false);

      if (c.turn() !== chosenColor) {
        setTimeout(() => void triggerBotMove(eloOverride, chosenColor), 350);
      }
    },
    [playerColor, selectedSetup, triggerBotMove, usesReducedSetup],
  );

  // If the game starts with Stockfish to move (e.g. full game as Black), trigger opening reply
  useEffect(() => {
    if (!summary && chessRef.current.turn() !== playerColor) {
      const id = window.setTimeout(() => void triggerBotMove(botElo, playerColor), 450);
      return () => window.clearTimeout(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSideChoiceChange = (nextChoice: PerspectiveMode) => {
    setSideChoice(nextChoice);
    const resolved: Color =
      nextChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : nextChoice;
    setPlayerColor(resolved);
    startNewGame(selectedSetup, resolved, botElo);
  };

  const unmasteredSide: Color | null =
    sidesMastered && sidesMastered.w && !sidesMastered.b
      ? 'b'
      : sidesMastered && !sidesMastered.w && sidesMastered.b
        ? 'w'
        : null;

  const applyPlayerMove = useCallback(
    (moveInput: string | { from: Square; to: Square; promotion?: string }) => {
      const c = chessRef.current;
      if (summary || botThinking || c.turn() !== playerColor) return;

      let mv = null;
      try {
        mv = c.move(moveInput);
      } catch {
        if (typeof moveInput === 'string') {
          const clean = moveInput.replace(/[+#]/g, '').toLowerCase();
          const match = c
            .moves()
            .find((m) => m.replace(/[+#]/g, '').toLowerCase() === clean);
          if (match) mv = c.move(match);
        }
      }

      if (!mv) {
        if (settings.soundEffectsEnabled) soundEngine.playChime('wrong');
        if (settings.audioEnabled) void soundEngine.playClips(['illegal'], settings.speechRate);
        const moveNum = Math.floor(c.history().length / 2) + 1;
        setFirstIllegalMove((prev) => prev ?? moveNum);
        const label =
          typeof moveInput === 'string'
            ? moveInput
            : `${moveInput.from}→${moveInput.to}`;
        const note = `Move ${moveNum}: illegal attempt ${label}${
          c.inCheck() ? ' (king is in check)' : ''
        }`;
        setIllegalAttempts((n) => n + 1);
        setMistakeNotes((prev) => [...prev, note]);
        setErrorMessage(`Illegal move (${label})${c.inCheck() ? ' — your king is in check.' : '.'}`);
        return;
      }

      setErrorMessage(null);
      setAnchorMessage(null);
      setSelectedSq(null);

      const newPly = c.history().length;
      setFen(c.fen());
      setHistory(c.history());
      setLastMove({ from: mv.from, to: mv.to });
      setLastMovedPlyBySquare((prev) => ({ ...prev, [mv.to]: newPly }));
      setBlindStreak((s) => {
        const next = s + 1;
        setMaxBlindStreak((m) => Math.max(m, next));
        return next;
      });

      if (settings.soundEffectsEnabled) {
        soundEngine.playChime(
          mv.san.includes('+') || mv.san.includes('#')
            ? 'check'
            : mv.captured
              ? 'capture'
              : 'move',
        );
      }

      if (!checkGameOver(c)) {
        void triggerBotMove();
      }
    },
    [
      botThinking,
      checkGameOver,
      playerColor,
      settings.audioEnabled,
      settings.soundEffectsEnabled,
      settings.speechRate,
      summary,
      triggerBotMove,
    ],
  );

  const handleBoardClick = (sq: Square) => {
    if (!isPlayerTurn || botThinking) return;
    if (!selectedSq) {
      setSelectedSq(sq);
      return;
    }
    if (selectedSq === sq) {
      setSelectedSq(null);
      return;
    }
    applyPlayerMove({ from: selectedSq, to: sq, promotion: 'q' });
  };

  const handleVerbalRecap = useCallback(() => {
    const lastSan = history[history.length - 1];
    const summaryObj = buildVerbalAnchor(fen, lastSan);
    setAnchorMessage(summaryObj.spokenText);
    if (settings.audioEnabled) soundEngine.speakFreeText(summaryObj.spokenText, settings.speechRate);
  }, [fen, history, settings.audioEnabled, settings.speechRate]);

  const handleReplayLastTwo = useCallback(async () => {
    const recent = history.slice(-2);
    if (recent.length === 0) {
      setAnchorMessage('No moves played yet.');
      return;
    }
    setAnchorMessage(`Recent moves: ${recent.join(', ')}`);
    if (settings.audioEnabled) {
      for (const san of recent) {
        await soundEngine.speakSan(san, settings.speechRate);
        await new Promise((r) => setTimeout(r, 700));
      }
    }
  }, [history, settings.audioEnabled, settings.speechRate]);

  const handlePeek = useCallback(
    (kind: 'normal' | 'tokens') => {
      if (kind === 'normal' && peekBudget !== 99 && peeksUsed >= peekBudget) {
        setErrorMessage('Peek budget exhausted. Try Verbal Anchor or Query Piece instead.');
        return;
      }
      if (kind === 'normal') {
        const moveNum = Math.floor(chessRef.current.history().length / 2) + 1;
        setFirstPeekMove((prev) => prev ?? moveNum);
        setPeeksUsed((p) => p + 1);
        setBlindStreak(0);
      }
      flashBoard(kind, kind === 'tokens' ? 2200 : 3200);
    },
    [flashBoard, peekBudget, peeksUsed],
  );

  const handleVoice = useCallback(
    (raw: string) => {
      const cmd = parseVoiceTurnCommand(raw, fen);
      if (cmd.kind === 'move') applyPlayerMove(cmd.san);
      else if (cmd.kind === 'recap') handleVerbalRecap();
      else if (cmd.kind === 'replay_last') void handleReplayLastTwo();
      else if (cmd.kind === 'peek') handlePeek('normal');
      else if (cmd.kind === 'query_square') {
        const msg = querySquare(fen, cmd.square);
        setAnchorMessage(msg);
        if (settings.audioEnabled) soundEngine.speakFreeText(msg, settings.speechRate);
      } else if (cmd.kind === 'query_piece') {
        const msg = queryPieceLocations(fen, cmd.piece);
        setAnchorMessage(msg);
        if (settings.audioEnabled) soundEngine.speakFreeText(msg, settings.speechRate);
      } else {
        setErrorMessage(`Heard "${raw}" — try "Knight f3", "e4", "recap", or "where are the knights".`);
      }
    },
    [
      applyPlayerMove,
      fen,
      handlePeek,
      handleReplayLastTwo,
      handleVerbalRecap,
      settings.audioEnabled,
      settings.speechRate,
    ],
  );

  const boardPieces = useMemo(() => {
    const c = new Chess(fen);
    const currentPly = history.length;
    const map: Record<string, BoardPiece> = {};
    for (const row of c.board()) {
      for (const cell of row) {
        if (!cell) continue;
        let opacity = 1;
        if (visibility === 'fade-out' && tempRevealMode === 'none') {
          const lastPly = lastMovedPlyBySquare[cell.square] ?? 0;
          const age = currentPly - lastPly;
          if (currentPly >= 2) opacity = Math.max(0, 1 - age * 0.28);
        }
        map[cell.square] = { type: cell.type, color: cell.color, opacity };
      }
    }
    return map;
  }, [fen, history.length, lastMovedPlyBySquare, tempRevealMode, visibility]);

  const activeVisibility: VisibilityMode =
    tempRevealMode === 'normal'
      ? 'normal'
      : tempRevealMode === 'tokens'
        ? 'colored-tokens'
        : visibility;

  const moveNum = Math.floor(history.length / 2) + 1;

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-[var(--surface-canvas)]">
      <DrillHeader
        title={def.title}
        subtitle={
          !summary
            ? `Step ${def.stepCode} — ${playerColor === 'w' ? 'White' : 'Black'} vs ${stockfishEngine.isUsingStockfish() ? 'Stockfish' : 'Bot'} ${botElo} (${VIS_LABELS[visibility]})${targetMoves > 0 ? ` · Move ${Math.min(moveNum, targetMoves)}/${targetMoves}` : ''}`
            : `Step ${def.stepCode}`
        }
        progress={
          !summary && targetMoves > 0
            ? Math.min(1, history.length / (targetMoves * 2))
            : undefined
        }
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
        rightSlot={
          !summary ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => concludeGame('completed')}
                title="End game and view report"
                className="sm:hidden inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-full text-[var(--accent-coral)] bg-[var(--accent-coral-soft)] cursor-pointer"
              >
                <Flag className="w-3 h-3" />
                End
              </button>
              <button
                type="button"
                onClick={() => setOptionsOpen((v) => !v)}
                aria-label="Game options"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
                  optionsOpen
                    ? 'bg-[var(--accent-ring)] text-white border-[var(--accent-ring)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--ink-primary)] hover:bg-[var(--surface-well)]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Options</span>
              </button>
            </div>
          ) : undefined
        }
      />

      {summary ? (
        <div className="flex-1 overflow-y-auto">
          <SessionSummary
            drillId={mode}
            record={summary}
            onRepeat={() => {
              const nextColor =
                sideChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : playerColor;
              setPlayerColor(nextColor);
              startNewGame(selectedSetup, nextColor, botElo);
            }}
            onDone={onBack}
            onNextStep={onNextStep}
            onPlayOppositeSide={(side) => {
              setSideChoice(side);
              setPlayerColor(side);
              startNewGame(selectedSetup, side, botElo);
            }}
          />
        </div>
      ) : (
        <DrillStage
          topBar={
            <>
              <div className="flex items-center gap-1.5 shrink-0">
                {mode === 'mini-game' && (
                  <select
                    value={selectedSetup.id}
                    onChange={(e) => {
                      const found = MINI_GAME_SETUPS.find((s) => s.id === e.target.value);
                      if (found) {
                        setSelectedSetup(found);
                        setBotElo(found.recommendedElo);
                        startNewGame(found, playerColor, found.recommendedElo);
                      }
                    }}
                    className="hidden md:block text-xs font-semibold px-2.5 py-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--ink-primary)]"
                  >
                    {MINI_GAME_SETUPS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                )}

                <SegmentedTabs
                  options={[
                    { id: 'colored-tokens', label: 'Tokens' },
                    { id: 'neutral-tokens', label: 'Neutral' },
                    { id: 'fade-out', label: 'Fade' },
                    { id: 'blank', label: 'Blank' },
                  ]}
                  value={visibility === 'normal' ? 'colored-tokens' : visibility}
                  onChange={(vis) => setVisibility(vis as VisibilityMode)}
                  ariaLabel="Piece visibility"
                />
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <SideSwitcher
                  value={sideChoice}
                  onChange={handleSideChoiceChange}
                  recommendedSide={unmasteredSide}
                />
                <button
                  type="button"
                  onClick={() => startNewGame()}
                  title="Restart game"
                  className="hidden sm:flex w-7 h-7 rounded-full items-center justify-center border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => concludeGame('completed')}
                  className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full text-[var(--accent-coral)] bg-[var(--accent-coral-soft)] cursor-pointer"
                >
                  <Flag className="w-3 h-3" />
                  End
                </button>
              </div>
            </>
          }
          overlay={
            optionsOpen ? (
              <div className="absolute top-11 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[920px] z-30 bg-[var(--surface-panel)] border border-[var(--border-strong)] shadow-lg rounded-2xl p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                {mode === 'mini-game' && (
                  <div className="md:hidden">
                    <div className="font-medium text-[var(--ink-secondary)] mb-1">Endgame setup</div>
                    <select
                      value={selectedSetup.id}
                      onChange={(e) => {
                        const found = MINI_GAME_SETUPS.find((s) => s.id === e.target.value);
                        if (found) {
                          setSelectedSetup(found);
                          setBotElo(found.recommendedElo);
                          startNewGame(found, playerColor, found.recommendedElo);
                        }
                      }}
                      className="w-full text-xs font-semibold px-2.5 py-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--ink-primary)]"
                    >
                      {MINI_GAME_SETUPS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <div className="flex justify-between font-medium text-[var(--ink-secondary)] mb-1">
                    <span>Bot strength</span>
                    <span className="font-notation font-semibold text-[var(--ink-primary)]">
                      {botElo} Elo
                    </span>
                  </div>
                  <input
                    type="range"
                    min={400}
                    max={1800}
                    step={50}
                    value={botElo}
                    onChange={(e) => setBotElo(Number(e.target.value))}
                    className="w-full accent-[var(--accent-ring)]"
                  />
                </div>

                <div>
                  <div className="font-medium text-[var(--ink-secondary)] mb-1">Play as</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        ['w', 'White'],
                        ['b', 'Black'],
                        ['random', 'Mix'],
                      ] as const
                    ).map(([c, label]) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => handleSideChoiceChange(c)}
                        className={`py-1.5 rounded-lg font-semibold border cursor-pointer ${
                          sideChoice === c
                            ? 'bg-[var(--accent-ring)] text-white border-[var(--accent-ring)]'
                            : 'bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="font-medium text-[var(--ink-secondary)] mb-1">Peek budget</div>
                  <div className="grid grid-cols-4 gap-1">
                    {[
                      [0, '0'],
                      [1, '1'],
                      [3, '3'],
                      [99, '∞'],
                    ].map(([n, label]) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setPeekBudget(Number(n))}
                        className={`py-1.5 rounded-lg font-semibold border cursor-pointer ${
                          peekBudget === Number(n)
                            ? 'bg-[var(--accent-ring)] text-white border-[var(--accent-ring)]'
                            : 'bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="font-medium text-[var(--ink-secondary)] mb-1">
                    {mode === 'opening-sprint' ? 'Sprint length' : 'Auto-reveal'}
                  </div>
                  {mode === 'opening-sprint' ? (
                    <div className="grid grid-cols-4 gap-1">
                      {[4, 6, 8, 10].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setTargetMoves(m)}
                          className={`py-1.5 rounded-lg font-semibold border cursor-pointer ${
                            targetMoves === m
                              ? 'bg-[var(--accent-ring)] text-white border-[var(--accent-ring)]'
                              : 'bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)]'
                          }`}
                        >
                          {m}m
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-4 gap-1">
                      {[
                        [0, 'Off'],
                        [2, '2m'],
                        [4, '4m'],
                        [8, '8m'],
                      ].map(([n, label]) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setAutoRevealEvery(Number(n))}
                          className={`py-1.5 rounded-lg font-semibold border cursor-pointer ${
                            autoRevealEvery === Number(n)
                              ? 'bg-[var(--accent-ring)] text-white border-[var(--accent-ring)]'
                              : 'bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="sm:hidden flex gap-2 pt-1 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => startNewGame()}
                    className="flex-1 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] font-semibold text-[var(--ink-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restart game
                  </button>
                </div>
              </div>
            ) : null
          }
          board={
            <ChessBoard
              pieces={boardPieces}
              orientation={playerColor}
              visibility={activeVisibility}
              showCoordinates={settings.showCoordinates}
              selectedSquare={selectedSq}
              lastMove={activeVisibility === 'blank' ? null : lastMove}
              highlightSquares={legalTargetsForSelected}
              onSquareClick={handleBoardClick}
              disabled={!isPlayerTurn || botThinking}
            />
          }
          boardFooter={
            <div className="flex items-center justify-between text-[11px] px-0.5 text-[var(--ink-secondary)]">
              <span>
                {botThinking ? 'Bot thinking...' : isPlayerTurn ? 'Your turn' : 'Waiting...'}
              </span>
              <span>
                Streak <strong>{blindStreak}p</strong> · Illegal <strong>{illegalAttempts}</strong>
              </span>
            </div>
          }
          panel={
            <>
              <div className="surface-card rounded-2xl p-2 sm:p-2.5 xl:p-3 space-y-1.5">
                {/* Mobile: swap move strip for active message so panel height never overflows short screens */}
                {(errorMessage || anchorMessage) && (
                  <div
                    className={`lg:hidden flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[11px] leading-tight ${
                      errorMessage
                        ? 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)] font-medium'
                        : 'bg-[var(--accent-ring-soft)] text-[var(--ink-primary)]'
                    }`}
                  >
                    <span className="truncate">{errorMessage ?? anchorMessage}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMessage(null);
                        setAnchorMessage(null);
                      }}
                      aria-label="Dismiss message"
                      className="p-0.5 shrink-0 opacity-75 hover:opacity-100 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div
                  className={`items-center gap-2 ${
                    errorMessage || anchorMessage ? 'hidden lg:flex' : 'flex'
                  }`}
                >
                  <div className="flex-1 min-w-0 font-notation text-[11px] xl:text-xs bg-[var(--surface-subtle)] rounded-lg px-2 py-1 truncate lg:whitespace-normal lg:max-h-20 lg:overflow-y-auto text-[var(--ink-primary)]">
                    {history.length === 0
                      ? 'Make your first move (tap board, keypad, or voice).'
                      : history.map((mv, idx) => (
                          <span
                            key={idx}
                            className={
                              idx === history.length - 1
                                ? 'font-bold text-[var(--accent-ring)]'
                                : ''
                            }
                          >
                            {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                            {mv}{' '}
                          </span>
                        ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleReplayLastTwo()}
                    className="shrink-0 inline-flex items-center gap-1 text-[11px] xl:text-xs px-2 py-1 rounded-md bg-[var(--surface-subtle)] text-[var(--ink-primary)] cursor-pointer"
                  >
                    <Volume2 className="w-3 h-3" />
                    Last 2
                  </button>
                </div>

                {queryOpen ? (
                  <div className="flex items-center gap-1">
                    <div className="flex-1 grid grid-cols-5 gap-1">
                      {(
                        [
                          ['k', 'K'],
                          ['q', 'Q'],
                          ['r', 'R'],
                          ['b', 'B'],
                          ['n', 'N'],
                        ] as Array<[PieceType, string]>
                      ).map(([pt, label]) => (
                        <button
                          key={pt}
                          type="button"
                          onClick={() => {
                            const msg = queryPieceLocations(fen, pt);
                            setAnchorMessage(msg);
                            if (settings.audioEnabled) soundEngine.speakFreeText(msg, settings.speechRate);
                            setQueryOpen(false);
                          }}
                          title={`Locate ${label}`}
                          className="py-1.5 rounded-lg bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] text-[11px] xl:text-xs font-notation font-bold cursor-pointer"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setQueryOpen(false)}
                      aria-label="Close piece query"
                      className="p-1.5 rounded-lg bg-[var(--surface-subtle)] text-[var(--ink-secondary)] cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-1">
                    <button
                      type="button"
                      onClick={handleVerbalRecap}
                      className="py-1 sm:py-1.5 px-1.5 rounded-lg text-[11px] xl:text-xs font-medium bg-[var(--surface-subtle)] hover:bg-[#DCE6DF] text-[var(--ink-primary)] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Compass className="w-3 h-3 text-[var(--accent-ring)]" />
                      Anchor
                    </button>
                    <button
                      type="button"
                      onClick={() => setQueryOpen(true)}
                      className="py-1 sm:py-1.5 px-1.5 rounded-lg text-[11px] xl:text-xs font-medium bg-[var(--surface-subtle)] hover:bg-[#DCE6DF] text-[var(--ink-primary)] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <HelpCircle className="w-3 h-3 text-[var(--accent-ring)]" />
                      Query
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePeek('tokens')}
                      disabled={mode === 'blindfold-game'}
                      className="py-1 sm:py-1.5 px-1.5 rounded-lg text-[11px] xl:text-xs font-medium bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] disabled:opacity-35 flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      Tokens
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePeek('normal')}
                      disabled={peekBudget !== 99 && peeksUsed >= peekBudget}
                      className="py-1 sm:py-1.5 px-1.5 rounded-lg border border-[var(--border-subtle)] text-[11px] xl:text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] disabled:opacity-35 flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      {peeksUsed}/{peekBudget === 99 ? '∞' : peekBudget}
                    </button>
                  </div>
                )}

                {anchorMessage && (
                  <div className="hidden lg:block rounded-lg px-2.5 py-1.5 text-xs bg-[var(--accent-ring-soft)] text-[var(--ink-primary)] leading-snug">
                    {anchorMessage}
                  </div>
                )}

                {errorMessage && (
                  <div className="hidden lg:block rounded-lg px-2.5 py-1.5 text-xs font-medium bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]">
                    {errorMessage}
                  </div>
                )}
              </div>

              <SanKeypad
                mode="san"
                legalSans={legalSans}
                disabled={!isPlayerTurn || botThinking}
                onSubmit={(san) => applyPlayerMove(san)}
                placeholder="Enter move or tap board"
              />

              <VoiceControl
                compact
                onTranscript={handleVoice}
                hint='Say move ("Knight f3", "O-O") or "recap"'
              />
            </>
          }
        />
      )}
    </div>
  );
}
