import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import {
  Compass,
  Eye,
  Flag,
  HelpCircle,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type {
  ActiveGameSnapshot,
  Color,
  DrillSrsState,
  PieceType,
  SessionRecord,
  TierLevel,
  UserSettings,
  VisibilityMode,
} from '../types/chess';
import { DRILLS } from '../data/curriculum';
import { MINI_GAME_SETUPS, type MiniGameSetup } from '../data/endgames';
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
import { SanKeypad } from '../components/SanKeypad';
import { SessionSummary } from '../components/SessionSummary';
import { TierSelector } from '../components/TierSelector';
import { VoiceControl } from '../components/VoiceControl';

export type PlayDrillMode = ActiveGameSnapshot['mode'];

interface BlindfoldPlayViewProps {
  mode: PlayDrillMode;
  settings: UserSettings;
  srs?: DrillSrsState;
  initialTier?: TierLevel;
  resumeSnapshot?: ActiveGameSnapshot | null;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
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
  tier: TierLevel,
  defaultElo: number,
): {
  vis: VisibilityMode;
  elo: number;
  peeks: number;
  autoReveal: number;
  targetMoves: number; // 0 = full game
  setupId: string;
} {
  if (mode === 'mini-game') {
    if (tier === 1) return { vis: 'colored-tokens', elo: 650, peeks: 5, autoReveal: 0, targetMoves: 0, setupId: 'kr-vs-k' };
    if (tier === 2) return { vis: 'neutral-tokens', elo: 750, peeks: 3, autoReveal: 0, targetMoves: 0, setupId: 'rook-endgame-6' };
    return { vis: 'blank', elo: 800, peeks: 2, autoReveal: 0, targetMoves: 0, setupId: 'minor-skirmish-8' };
  }
  if (mode === 'opening-sprint') {
    if (tier === 1) return { vis: 'colored-tokens', elo: 550, peeks: 3, autoReveal: 0, targetMoves: 6, setupId: 'kr-vs-k' };
    if (tier === 2) return { vis: 'fade-out', elo: 600, peeks: 2, autoReveal: 0, targetMoves: 8, setupId: 'kr-vs-k' };
    return { vis: 'blank', elo: 650, peeks: 0, autoReveal: 0, targetMoves: 10, setupId: 'kr-vs-k' };
  }
  if (mode === 'token-game') {
    if (tier === 1) return { vis: 'colored-tokens', elo: 650, peeks: 5, autoReveal: 0, targetMoves: 0, setupId: 'kr-vs-k' };
    if (tier === 2) return { vis: 'neutral-tokens', elo: 700, peeks: 3, autoReveal: 0, targetMoves: 0, setupId: 'kr-vs-k' };
    return { vis: 'fade-out', elo: 750, peeks: 3, autoReveal: 0, targetMoves: 0, setupId: 'kr-vs-k' };
  }
  if (mode === 'ring-3-capstone') {
    return { vis: 'blank', elo: 750, peeks: 1, autoReveal: 0, targetMoves: 0, setupId: 'minor-skirmish-8' };
  }
  if (mode === 'blindfold-rung-1') {
    return { vis: 'blank', elo: 500, peeks: 5, autoReveal: 4, targetMoves: 0, setupId: 'kr-vs-k' };
  }
  if (mode === 'blindfold-rung-2') {
    return { vis: 'blank', elo: 600, peeks: 3, autoReveal: 0, targetMoves: 0, setupId: 'kr-vs-k' };
  }
  if (mode === 'blindfold-rung-3') {
    return { vis: 'blank', elo: 700, peeks: 1, autoReveal: 0, targetMoves: 0, setupId: 'kr-vs-k' };
  }
  // blindfold-game (Rung 4: Pure Blindfold)
  return { vis: 'blank', elo: Math.max(700, defaultElo), peeks: 0, autoReveal: 0, targetMoves: 0, setupId: 'kr-vs-k' };
}

export function BlindfoldPlayView({
  mode,
  settings,
  srs,
  initialTier,
  resumeSnapshot = null,
  onComplete,
  onBack,
  onToggleAudio,
}: BlindfoldPlayViewProps) {
  const def = DRILLS[mode];
  const hasTiers = !def.singleRung;
  const defaultTier: TierLevel = def.singleRung
    ? 3
    : (initialTier ?? srs?.recommendedTier ?? 1);

  const resuming = Boolean(resumeSnapshot && resumeSnapshot.mode === mode);
  const preset = getPresetConfig(mode, defaultTier, settings.preferredBotElo);

  const [tier, setTier] = useState<TierLevel>(
    resuming && resumeSnapshot?.tier ? resumeSnapshot.tier : defaultTier,
  );
  const [selectedSetup, setSelectedSetup] = useState<MiniGameSetup>(
    () =>
      MINI_GAME_SETUPS.find(
        (s) => s.id === (resuming && resumeSnapshot?.setupId ? resumeSnapshot.setupId : preset.setupId),
      ) ?? MINI_GAME_SETUPS[0],
  );
  const [visibility, setVisibility] = useState<VisibilityMode>(
    resuming && resumeSnapshot ? resumeSnapshot.visibility : preset.vis,
  );
  const [playerColor, setPlayerColor] = useState<Color>(
    resuming && resumeSnapshot ? resumeSnapshot.playerColor : 'w',
  );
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

  const [started, setStarted] = useState(resuming);
  const [fen, setFen] = useState<string>(() =>
    resuming && resumeSnapshot ? resumeSnapshot.fen : new Chess().fen(),
  );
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
      }
      return c;
    })(),
  );
  const startedAtRef = useRef<number>(
    resuming && resumeSnapshot ? resumeSnapshot.startedAt : Date.now(),
  );
  const revealTimerRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  const usesReducedSetup = mode === 'mini-game' || mode === 'ring-3-capstone';

  const handleSelectTier = (t: TierLevel) => {
    setTier(t);
    const p = getPresetConfig(mode, t, settings.preferredBotElo);
    setVisibility(p.vis);
    setBotElo(p.elo);
    setPeekBudget(p.peeks);
    setAutoRevealEvery(p.autoReveal);
    setTargetMoves(p.targetMoves);
    const found = MINI_GAME_SETUPS.find((s) => s.id === p.setupId);
    if (found) setSelectedSetup(found);
  };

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
    void stockfishEngine.init();
    return () => {
      if (revealTimerRef.current) window.clearTimeout(revealTimerRef.current);
      soundEngine.stopSpeech();
    };
  }, []);

  useEffect(() => {
    if (!started || summary || finishedRef.current) return;
    if (history.length === 0 && !usesReducedSetup) return;
    saveActiveGame({
      mode,
      tier,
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
    started,
    summary,
    targetMoves,
    tier,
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
        tier: def.singleRung ? 3 : tier,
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
        result,
        mistakeNotes,
        pgn: chessRef.current.pgn(),
      };
      setSummary(rec);
      onComplete(rec);
    },
    [
      botElo,
      def.singleRung,
      def.stage,
      firstIllegalMove,
      firstPeekMove,
      illegalAttempts,
      maxBlindStreak,
      mistakeNotes,
      mode,
      onComplete,
      peeksUsed,
      tier,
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

  const triggerBotMove = useCallback(async () => {
    const c = chessRef.current;
    if (c.isGameOver() || c.turn() === playerColor) return;
    setBotThinking(true);

    await new Promise((r) => setTimeout(r, 600));
    const uci = await stockfishEngine.getBestMove(c.fen(), botElo);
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
  }, [
    autoRevealEvery,
    botElo,
    checkGameOver,
    flashBoard,
    playerColor,
    settings.audioEnabled,
    settings.soundEffectsEnabled,
    settings.speechRate,
  ]);

  const startNewGame = () => {
    void soundEngine.preload();
    clearActiveGame();
    const initialFen = usesReducedSetup ? selectedSetup.fen : new Chess().fen();
    const c = new Chess(initialFen);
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
    setStarted(true);

    if (c.turn() !== playerColor) {
      setTimeout(() => void triggerBotMove(), 350);
    }
  };

  const applyPlayerMove = useCallback(
    (moveInput: string | { from: Square; to: Square; promotion?: string }) => {
      const c = chessRef.current;
      if (!started || summary || botThinking || c.turn() !== playerColor) return;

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
      started,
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
    <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
      <DrillHeader
        title={def.title}
        subtitle={
          started && !summary
            ? `${stockfishEngine.isUsingStockfish() ? 'Stockfish' : 'Local bot'} ${botElo} Elo · ${VIS_LABELS[visibility]} · Peeks ${peeksUsed}/${peekBudget === 99 ? '∞' : peekBudget}${targetMoves > 0 ? ` · Move ${Math.min(moveNum, targetMoves)}/${targetMoves}` : ''}`
            : `Ring ${def.stage} · Step ${def.stepCode}`
        }
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <SessionSummary
          drillId={mode}
          record={summary}
          onRepeat={startNewGame}
          onDone={onBack}
        />
      ) : !started ? (
        <div className="max-w-xl mx-auto w-full px-4 py-6">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold m-0 text-[var(--ink-primary)]">
                {def.title}
              </h2>
              <p className="text-sm text-[var(--ink-secondary)] mt-1 m-0">
                {def.summary}
              </p>
            </div>

            {hasTiers && (
              <TierSelector
                drillId={mode}
                selectedTier={tier}
                srs={srs}
                onSelectTier={handleSelectTier}
              />
            )}

            {!hasTiers && (
              <div className="text-xs text-[var(--ink-secondary)] bg-[var(--accent-ring-soft)] rounded-xl px-3.5 py-2.5 leading-relaxed">
                <strong className="text-[var(--accent-ring)]">Milestone goal: </strong>
                {def.mastery.description}
              </div>
            )}

            {mode === 'mini-game' && (
              <div>
                <div className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Reduced-piece setup
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {MINI_GAME_SETUPS.map((setup) => (
                    <button
                      key={setup.id}
                      type="button"
                      onClick={() => {
                        setSelectedSetup(setup);
                        setBotElo(setup.recommendedElo);
                      }}
                      className={`text-left p-3 rounded-xl border cursor-pointer ${
                        selectedSetup.id === setup.id
                          ? 'bg-[var(--accent-ring-soft)] border-[var(--accent-ring)]'
                          : 'bg-[var(--surface-panel)] border-[var(--border-subtle)] hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      <div className="text-sm font-semibold text-[var(--ink-primary)]">
                        {setup.title}
                      </div>
                      <div className="text-xs text-[var(--ink-secondary)] mt-0.5">
                        {setup.goal}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Visibility Mode */}
            <div>
              <div className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                Piece visibility
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(
                  ['colored-tokens', 'neutral-tokens', 'fade-out', 'blank', 'normal'] as VisibilityMode[]
                ).map((vis) => (
                  <button
                    key={vis}
                    type="button"
                    onClick={() => setVisibility(vis)}
                    className={`py-2 px-2.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                      visibility === vis
                        ? 'bg-[var(--accent-ring)] text-white border-[var(--accent-ring)]'
                        : 'bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)]'
                    }`}
                  >
                    {VIS_LABELS[vis]}
                  </button>
                ))}
              </div>
            </div>

            {/* Bot Elo */}
            <div>
              <div className="flex justify-between text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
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

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Play as
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['w', 'White'],
                      ['b', 'Black'],
                    ] as const
                  ).map(([c, label]) => (
                    <button
                      key={c}
                      type="button"
                      disabled={usesReducedSetup && c === 'b'}
                      onClick={() => setPlayerColor(c)}
                      className={`py-2 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-40 ${
                        playerColor === c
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
                <div className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Peek budget
                </div>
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
                      className={`py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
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
            </div>

            {mode.startsWith('blindfold') && (
              <div>
                <div className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Auto-reveal cadence
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    [0, 'Off'],
                    [2, 'Every 2'],
                    [4, 'Every 4'],
                    [8, 'Every 8'],
                  ].map(([n, label]) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setAutoRevealEvery(Number(n))}
                      className={`py-2 rounded-lg text-xs font-medium border cursor-pointer ${
                        autoRevealEvery === Number(n)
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
              onClick={startNewGame}
              className="w-full py-3 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-sm cursor-pointer"
            >
              {targetMoves > 0 ? `Start ${targetMoves}-move opening sprint` : 'Start game'}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 max-w-5xl mx-auto w-full px-4 py-4 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-5">
          <div className="w-full max-w-[480px] space-y-2.5">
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

            <div className="flex items-center justify-between text-xs px-1 text-[var(--ink-secondary)]">
              <span>
                {botThinking ? 'Bot is thinking...' : isPlayerTurn ? 'Your turn' : 'Waiting...'}
              </span>
              <span>
                Blind streak: <strong>{blindStreak}p</strong> · Illegal:{' '}
                <strong>{illegalAttempts}</strong>
              </span>
            </div>
          </div>

          <div className="w-full max-w-[480px] lg:w-96 flex flex-col gap-3">
            <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                  Moves ({history.length} plies{targetMoves > 0 ? ` / ${targetMoves * 2}` : ''})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleReplayLastTwo()}
                    className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md bg-[var(--surface-subtle)] text-[var(--ink-primary)] cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Last 2
                  </button>
                  <button
                    type="button"
                    onClick={() => concludeGame('completed')}
                    className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md text-[var(--accent-coral)] hover:bg-[var(--accent-coral-soft)] cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    End & save
                  </button>
                </div>
              </div>

              <div className="font-notation text-xs bg-[var(--surface-subtle)] rounded-xl p-2.5 max-h-24 overflow-y-auto leading-relaxed text-[var(--ink-primary)]">
                {history.length === 0
                  ? 'No moves yet.'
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

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={handleVerbalRecap}
                  className="py-2 px-2 rounded-lg text-xs font-medium bg-[var(--surface-subtle)] hover:bg-[#DCE6DF] text-[var(--ink-primary)] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5 text-[var(--accent-ring)]" />
                  Anchor
                </button>
                <button
                  type="button"
                  onClick={() => setQueryOpen((q) => !q)}
                  className="py-2 px-2 rounded-lg text-xs font-medium bg-[var(--surface-subtle)] hover:bg-[#DCE6DF] text-[var(--ink-primary)] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-[var(--accent-ring)]" />
                  Query piece
                </button>
                <button
                  type="button"
                  onClick={() => handlePeek(visibility === 'blank' ? 'tokens' : 'normal')}
                  className="py-2 px-2 rounded-lg text-xs font-medium bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {visibility === 'blank' ? 'Token 2s' : 'Peek'}
                </button>
              </div>

              {visibility === 'blank' && (
                <button
                  type="button"
                  onClick={() => handlePeek('normal')}
                  disabled={peekBudget !== 99 && peeksUsed >= peekBudget}
                  className="w-full py-1.5 px-3 rounded-lg border border-[var(--border-subtle)] text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] disabled:opacity-40 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Full peek ({peeksUsed}/{peekBudget === 99 ? '∞' : peekBudget})
                </button>
              )}

              {queryOpen && (
                <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[var(--border-subtle)]">
                  {(
                    [
                      ['k', 'Kings'],
                      ['q', 'Queens'],
                      ['r', 'Rooks'],
                      ['b', 'Bishops'],
                      ['n', 'Knights'],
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
                      className="text-xs px-2.5 py-1 rounded-md bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] font-medium cursor-pointer"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {anchorMessage && (
                <div className="rounded-xl px-3 py-2 text-xs bg-[var(--accent-ring-soft)] text-[var(--ink-primary)] leading-relaxed">
                  {anchorMessage}
                </div>
              )}

              {errorMessage && (
                <div className="rounded-xl px-3 py-2 text-xs font-medium bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]">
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
              onTranscript={handleVoice}
              hint='Say move ("Knight f3", "O-O") or "recap", "where are the knights"'
            />

            <button
              type="button"
              onClick={startNewGame}
              className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)] inline-flex items-center justify-center gap-1 py-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restart game
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
