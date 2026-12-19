import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Compass, Eye, Play, SkipForward, Volume2 } from 'lucide-react';
import type {
  DrillSrsState,
  SessionRecord,
  TierLevel,
  UserSettings,
} from '../types/chess';
import { MASTER_MINIATURES, type MasterMiniature, type MiniatureCheck } from '../data/miniatures';
import { boardMapFromFen, getPieceName } from '../engine/chessHelpers';
import { buildVerbalAnchor } from '../engine/verbalNarrator';
import { parseSpokenSquare, parseVoiceTurnCommand } from '../engine/voiceParser';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { SanKeypad } from '../components/SanKeypad';
import { SessionSummary } from '../components/SessionSummary';
import { TierSelector } from '../components/TierSelector';
import { VoiceControl } from '../components/VoiceControl';

type MiniatureDrillId =
  | 'short-miniatures'
  | 'master-miniatures'
  | 'audio-miniatures'
  | 'ring-5-capstone';

type SheetMode = 'full' | 'last-2' | 'audio-only';

interface MiniatureFollowerProps {
  drillId: MiniatureDrillId;
  settings: UserSettings;
  srs?: DrillSrsState;
  initialTier?: TierLevel;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
}

function buildDynamicCheck(fen: string, ply: number): MiniatureCheck {
  const chess = new Chess(fen);
  const pieces: Array<{ square: Square; type: 'n' | 'b' | 'r' | 'q'; color: 'w' | 'b' }> = [];
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && (cell.type === 'n' || cell.type === 'b' || cell.type === 'r' || cell.type === 'q')) {
        pieces.push({ square: cell.square, type: cell.type, color: cell.color });
      }
    }
  }
  const target = pieces[ply % Math.max(1, pieces.length)];
  if (!target) {
    return {
      afterPly: ply,
      question: 'Where is White’s king?',
      answerType: 'square',
      expected: 'e1',
      explanation: 'Verify king position on the revealed board.',
    };
  }
  const side = target.color === 'w' ? 'White' : 'Black';
  const pieceLabel = getPieceName(target.type).toLowerCase();
  const sameType = pieces.filter((p) => p.color === target.color && p.type === target.type);
  const qualifier = sameType.length === 1 ? '' : 'one of ';

  return {
    afterPly: ply,
    question: `Before revealing: locate ${qualifier}${side}’s ${pieceLabel}.`,
    answerType: 'square',
    expected: sameType.map((p) => p.square).join('|'),
    explanation: `${side}’s ${pieceLabel} ${sameType.length > 1 ? 'squares are' : 'is on'} ${sameType.map((p) => p.square).join(' and ')}.`,
  };
}

export function MiniatureFollower({
  drillId,
  settings,
  srs,
  initialTier,
  onComplete,
  onBack,
  onToggleAudio,
}: MiniatureFollowerProps) {
  const isCapstone = drillId === 'ring-5-capstone';
  const defaultTier: TierLevel = isCapstone ? 3 : (initialTier ?? srs?.recommendedTier ?? 1);
  const [tier, setTier] = useState<TierLevel>(defaultTier);

  const filteredGames = useMemo(() => {
    const sorted = [...MASTER_MINIATURES].sort((a, b) => a.moves.length - b.moves.length);
    if (drillId === 'ring-5-capstone') {
      return sorted.filter((g) => g.id === 'opera-game');
    }
    if (drillId === 'short-miniatures') {
      return sorted.filter((g) => g.moves.length <= 16);
    }
    if (drillId === 'master-miniatures') {
      return sorted.filter((g) => g.moves.length >= 18 && g.moves.length <= 28);
    }
    return sorted.filter((g) => g.moves.length >= 30);
  }, [drillId]);

  const computeDefaults = useCallback(
    (t: TierLevel): { windowPlies: number; sheet: SheetMode } => {
      if (drillId === 'ring-5-capstone') return { windowPlies: 99, sheet: 'last-2' };
      if (drillId === 'short-miniatures') {
        if (t === 1) return { windowPlies: 2, sheet: 'full' };
        if (t === 2) return { windowPlies: 4, sheet: 'full' };
        return { windowPlies: 99, sheet: 'last-2' };
      }
      if (drillId === 'master-miniatures') {
        if (t === 1) return { windowPlies: 4, sheet: 'full' };
        if (t === 2) return { windowPlies: 6, sheet: 'last-2' };
        return { windowPlies: 10, sheet: 'audio-only' };
      }
      // audio-miniatures
      return { windowPlies: t === 1 ? 12 : 99, sheet: 'audio-only' };
    },
    [drillId],
  );

  const initDef = computeDefaults(defaultTier);
  const [selectedGame, setSelectedGame] = useState<MasterMiniature>(
    () => filteredGames[0] ?? MASTER_MINIATURES[0],
  );
  const [blindWindow, setBlindWindow] = useState<number>(initDef.windowPlies);
  const [sheetMode, setSheetMode] = useState<SheetMode>(initDef.sheet);
  const [started, setStarted] = useState(false);

  const [ply, setPly] = useState(0);
  const [blindStreak, setBlindStreak] = useState(0);
  const [maxBlindStreak, setMaxBlindStreak] = useState(0);
  const [boardVisible, setBoardVisible] = useState(true);
  const [activeCheck, setActiveCheck] = useState<MiniatureCheck | null>(null);
  const [checkFeedback, setCheckFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [anchorNote, setAnchorNote] = useState<string | null>(null);
  const [checksTotal, setChecksTotal] = useState(0);
  const [checksCorrect, setChecksCorrect] = useState(0);
  const [peeksUsed, setPeeksUsed] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  const startedAtRef = useRef(Date.now());

  const handleSelectTier = (t: TierLevel) => {
    setTier(t);
    const d = computeDefaults(t);
    setBlindWindow(d.windowPlies);
    setSheetMode(d.sheet);
  };

  const { fen, lastMove, legalSans } = useMemo(() => {
    const c = new Chess();
    let last: { from: string; to: string } | null = null;
    for (let i = 0; i < ply && i < selectedGame.moves.length; i++) {
      const m = c.move(selectedGame.moves[i]);
      if (m) last = { from: m.from, to: m.to };
    }
    return { fen: c.fen(), lastMove: last, legalSans: c.moves() };
  }, [ply, selectedGame]);

  useEffect(() => {
    return () => soundEngine.stopSpeech();
  }, []);

  const startGame = (game: MasterMiniature = selectedGame) => {
    void soundEngine.preload();
    setSelectedGame(game);
    setPly(0);
    setBlindStreak(0);
    setMaxBlindStreak(0);
    setBoardVisible(false);
    setActiveCheck(null);
    setCheckFeedback(null);
    setAnchorNote(null);
    setChecksTotal(0);
    setChecksCorrect(0);
    setPeeksUsed(0);
    setMistakes([]);
    setSummary(null);
    startedAtRef.current = Date.now();
    setStarted(true);
  };

  const finishGame = useCallback(
    (finalTotal: number, finalCorrect: number, finalMax: number, finalPeeks: number, finalMistakes: string[]) => {
      const attempts = Math.max(1, finalTotal);
      const correctCount = finalTotal > 0 ? finalCorrect : 1;
      const rec: SessionRecord = {
        id: crypto.randomUUID(),
        drillId,
        stage: 5,
        tier: isCapstone ? 3 : tier,
        startedAt: startedAtRef.current,
        completedAt: Date.now(),
        durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
        attempts,
        correct: correctCount,
        accuracy: correctCount / attempts,
        avgResponseMs: 3000,
        maxBlindPlies: finalMax,
        peeksUsed: finalPeeks,
        mistakeNotes: finalMistakes,
      };
      setSummary(rec);
      onComplete(rec);
    },
    [drillId, isCapstone, onComplete, tier],
  );

  const stepNextPly = useCallback(() => {
    if (activeCheck || summary) return;
    if (ply >= selectedGame.moves.length) {
      finishGame(checksTotal, checksCorrect, maxBlindStreak, peeksUsed, mistakes);
      return;
    }

    const nextSan = selectedGame.moves[ply];
    const nextPly = ply + 1;
    const nextStreak = blindStreak + 1;
    const nextMax = Math.max(maxBlindStreak, nextStreak);

    setPly(nextPly);
    setBlindStreak(nextStreak);
    setMaxBlindStreak(nextMax);
    setBoardVisible(false);
    setCheckFeedback(null);
    setAnchorNote(null);

    if (settings.audioEnabled) {
      void soundEngine.speakSan(nextSan, settings.speechRate);
    } else if (settings.soundEffectsEnabled) {
      soundEngine.playChime(nextSan.includes('x') ? 'capture' : 'move');
    }

    const curated = selectedGame.checks.find((ch) => ch.afterPly === nextPly);
    if (curated) {
      setActiveCheck(curated);
      return;
    }

    if (blindWindow < 99 && nextStreak >= blindWindow && nextPly < selectedGame.moves.length) {
      const tempChess = new Chess();
      for (let i = 0; i < nextPly; i++) tempChess.move(selectedGame.moves[i]);
      setActiveCheck(buildDynamicCheck(tempChess.fen(), nextPly));
    }
  }, [
    activeCheck,
    blindStreak,
    blindWindow,
    checksCorrect,
    checksTotal,
    finishGame,
    maxBlindStreak,
    mistakes,
    peeksUsed,
    ply,
    selectedGame,
    settings.audioEnabled,
    settings.soundEffectsEnabled,
    settings.speechRate,
    summary,
  ]);

  const submitCheckAnswer = useCallback(
    (raw: string) => {
      if (!activeCheck) return;
      const clean = raw.trim().replace(/[+#]/g, '').toLowerCase();
      let ok = false;

      if (activeCheck.answerType === 'square') {
        const validList = activeCheck.expected.toLowerCase().split('|');
        ok = validList.includes(clean);
      } else {
        ok = clean === activeCheck.expected.replace(/[+#]/g, '').toLowerCase();
      }

      if (settings.soundEffectsEnabled) soundEngine.playChime(ok ? 'correct' : 'wrong');

      setChecksTotal((t) => t + 1);
      if (ok) setChecksCorrect((c) => c + 1);
      else setMistakes((m) => [...m, `Ply ${ply}: ${activeCheck.question} (${activeCheck.explanation})`]);

      setBoardVisible(true);
      setBlindStreak(0);
      setCheckFeedback({
        ok,
        msg: ok ? `Correct — ${activeCheck.explanation}` : `Missed — ${activeCheck.explanation}`,
      });
      setActiveCheck(null);
    },
    [activeCheck, ply, settings.soundEffectsEnabled],
  );

  const handleVoice = useCallback(
    (raw: string) => {
      if (!activeCheck) {
        if (/\b(next|continue|move)\b/i.test(raw)) stepNextPly();
        return;
      }
      if (activeCheck.answerType === 'square') {
        const sq = parseSpokenSquare(raw);
        if (sq) submitCheckAnswer(sq);
      } else {
        const cmd = parseVoiceTurnCommand(raw, fen);
        if (cmd.kind === 'move') submitCheckAnswer(cmd.san);
      }
    },
    [activeCheck, fen, stepNextPly, submitCheckAnswer],
  );

  const triggerManualPeek = () => {
    setBoardVisible(true);
    setPeeksUsed((p) => p + 1);
    setBlindStreak(0);
  };

  const title =
    drillId === 'ring-5-capstone'
      ? 'Ring 5 Capstone: Opera Game'
      : drillId === 'short-miniatures'
        ? 'Short Traps (8–14 Plies)'
        : drillId === 'audio-miniatures'
          ? 'Full Blindfold Replay (30+ Plies)'
          : 'Classical Miniatures (20–26 Plies)';

  return (
    <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
      <DrillHeader
        title={title}
        subtitle={
          started && !summary
            ? `${selectedGame.title} · Ply ${ply}/${selectedGame.moves.length} · ${sheetMode}`
            : 'Ring 5 · Game Flow'
        }
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <SessionSummary
          drillId={drillId}
          record={summary}
          onRepeat={() => startGame(selectedGame)}
          onDone={onBack}
        />
      ) : !started ? (
        <div className="max-w-2xl mx-auto w-full px-4 py-6 space-y-5">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold m-0 text-[var(--ink-primary)]">
                {isCapstone
                  ? 'Follow Morphy’s 1858 Opera Game blindfolded'
                  : 'Follow forcing master games as a continuous story'}
              </h2>
              <p className="text-sm text-[var(--ink-secondary)] mt-1 m-0">
                {isCapstone
                  ? 'Track all 33 plies with at most 1 peek, pass the active checks, and play 17. Rd8# blindfolded to close Ring 5.'
                  : 'Fade smoothly from the full move sheet to last-2-moves-only to pure audio-only tracking.'}
              </p>
            </div>

            {!isCapstone && (
              <TierSelector
                drillId={drillId}
                selectedTier={tier}
                srs={srs}
                onSelectTier={handleSelectTier}
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Move-sheet fade
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['full', 'Full sheet'],
                      ['last-2', 'Last 2'],
                      ['audio-only', 'Audio only'],
                    ] as const
                  ).map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSheetMode(m)}
                      className={`py-2 px-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        sheetMode === m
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
                  Check window
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    [2, '2p'],
                    [4, '4p'],
                    [8, '8p'],
                    [99, 'Full'],
                  ].map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setBlindWindow(Number(val))}
                      className={`py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                        blindWindow === Number(val)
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

            <div className="space-y-2">
              <div className="text-xs font-medium text-[var(--ink-secondary)]">
                Game selection (sorted by length)
              </div>
              <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
                {filteredGames.map((game) => {
                  const active = selectedGame.id === game.id;
                  return (
                    <button
                      key={game.id}
                      type="button"
                      onClick={() => setSelectedGame(game)}
                      className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        active ? 'bg-[var(--accent-ring-soft)]' : 'bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--ink-primary)] truncate">
                          {game.title} ({game.year})
                        </div>
                        <div className="text-xs text-[var(--ink-secondary)] truncate">
                          {game.players} · {game.opening}
                        </div>
                      </div>
                      <span className="font-notation text-xs text-[var(--ink-muted)] shrink-0">
                        {game.moves.length} plies
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => startGame(selectedGame)}
              className="w-full py-3 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              Start “{selectedGame.title}”
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 max-w-4xl mx-auto w-full px-4 py-4 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6">
          <div className="w-full max-w-[460px] space-y-2">
            <ChessBoard
              pieces={boardMapFromFen(fen)}
              visibility={boardVisible ? 'normal' : 'blank'}
              showCoordinates={settings.showCoordinates}
              lastMove={boardVisible ? lastMove : null}
              onSquareClick={(sq) => {
                if (activeCheck?.answerType === 'square') submitCheckAnswer(sq);
              }}
              interactive={activeCheck?.answerType === 'square'}
            />
            <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)] px-1">
              <span>
                {boardVisible
                  ? 'Board revealed for verification'
                  : `Blind streak: ${blindStreak}p`}
              </span>
              <span>
                Checks: {checksCorrect}/{checksTotal} · Peeks: {peeksUsed}
              </span>
            </div>
          </div>

          <div className="w-full max-w-[460px] lg:w-88 flex flex-col gap-3">
            <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--ink-muted)]">
                  Ply {ply}/{selectedGame.moves.length} ·{' '}
                  {sheetMode === 'full'
                    ? 'Full sheet'
                    : sheetMode === 'last-2'
                      ? 'Last 2 moves'
                      : 'Audio only'}
                </span>
                <div className="flex items-center gap-2">
                  {ply > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        void soundEngine.speakSan(selectedGame.moves[ply - 1], settings.speechRate)
                      }
                      className="inline-flex items-center gap-1 text-xs text-[var(--ink-secondary)] cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Repeat
                    </button>
                  )}
                  {ply > 0 && !boardVisible && (
                    <button
                      type="button"
                      onClick={() => {
                        const a = buildVerbalAnchor(fen, selectedGame.moves[ply - 1]);
                        setAnchorNote(a.spokenText);
                        if (settings.audioEnabled) soundEngine.speakFreeText(a.spokenText, settings.speechRate);
                      }}
                      className="inline-flex items-center gap-1 text-xs text-[var(--accent-ring)] cursor-pointer"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      Anchor
                    </button>
                  )}
                </div>
              </div>

              <div className="font-notation text-xs bg-[var(--surface-subtle)] rounded-xl p-3 max-h-28 overflow-y-auto leading-relaxed text-[var(--ink-primary)]">
                {ply === 0 ? (
                  'Starting position. Press Next move to begin.'
                ) : sheetMode === 'audio-only' && !boardVisible ? (
                  <span className="text-[var(--ink-secondary)] font-sans">
                    Audio-only mode — press Repeat to hear ply {ply} again.
                  </span>
                ) : sheetMode === 'last-2' && !boardVisible ? (
                  <span>
                    Recent:{' '}
                    <strong className="text-[var(--accent-ring)]">
                      {selectedGame.moves.slice(Math.max(0, ply - 2), ply).join('  ')}
                    </strong>
                  </span>
                ) : (
                  selectedGame.moves.slice(0, ply).map((mv, idx) => (
                    <span
                      key={idx}
                      className={idx === ply - 1 ? 'font-bold text-[var(--accent-ring)]' : ''}
                    >
                      {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                      {mv}{' '}
                    </span>
                  ))
                )}
              </div>

              {anchorNote && (
                <div className="rounded-xl px-3 py-2 text-xs bg-[var(--accent-ring-soft)] text-[var(--ink-primary)]">
                  {anchorNote}
                </div>
              )}

              {checkFeedback && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                    checkFeedback.ok
                      ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                      : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                  }`}
                >
                  {checkFeedback.msg}
                </div>
              )}

              {activeCheck ? (
                <div className="rounded-xl bg-[var(--accent-amber-soft)] border border-[#E8D2AC] p-3.5 space-y-2">
                  <div className="text-xs font-semibold text-[var(--accent-amber)]">
                    Verification check before reveal
                  </div>
                  <p className="text-sm font-medium text-[var(--ink-primary)] m-0">
                    {activeCheck.question}
                  </p>
                </div>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={stepNextPly}
                    className="flex-1 py-3 px-4 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <SkipForward className="w-4 h-4" />
                    {ply >= selectedGame.moves.length
                      ? 'Finish miniature'
                      : boardVisible && ply > 0
                        ? 'Hide board & next move'
                        : 'Next move'}
                  </button>
                  {!boardVisible && ply > 0 && (
                    <button
                      type="button"
                      onClick={triggerManualPeek}
                      className="px-3.5 py-3 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-primary)] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                      Peek
                    </button>
                  )}
                </div>
              )}
            </div>

            {activeCheck && (
              <>
                <SanKeypad
                  mode={activeCheck.answerType === 'san' ? 'san' : 'square'}
                  legalSans={activeCheck.answerType === 'san' ? legalSans : undefined}
                  onSubmit={submitCheckAnswer}
                  placeholder={
                    activeCheck.answerType === 'san'
                      ? 'Enter move (e.g. Rd8)'
                      : 'Tap square on keypad or board'
                  }
                />
                <VoiceControl
                  onTranscript={handleVoice}
                  hint={
                    activeCheck.answerType === 'san'
                      ? 'Speak the move'
                      : 'Speak the square (e.g. "f3")'
                  }
                />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
