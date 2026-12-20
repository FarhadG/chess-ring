import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Compass, Eye, RotateCcw, SkipForward } from 'lucide-react';
import type {
  Color,
  DrillId,
  PerspectiveMode,
  SessionRecord,
  UserSettings,
} from '../types/chess';
import { DRILLS } from '../data/curriculum';
import { MASTER_MINIATURES, type MasterMiniature, type MiniatureCheck } from '../data/miniatures';
import { boardMapFromFen, getPieceName } from '../engine/chessHelpers';
import { buildVerbalAnchor } from '../engine/verbalNarrator';
import { parseSpokenSquare, parseVoiceTurnCommand } from '../engine/voiceParser';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { DrillStage } from '../components/DrillStage';
import { SanKeypad } from '../components/SanKeypad';
import { SegmentedTabs } from '../components/SegmentedTabs';
import { SessionSummary } from '../components/SessionSummary';
import { OrientationChip, SideSwitcher } from '../components/SideSwitcher';
import { VoiceControl } from '../components/VoiceControl';

type MiniatureDrillId = 'short-miniatures' | 'mid-miniatures' | 'master-miniatures';
type SheetMode = 'full' | 'last-2' | 'audio-only';

interface MiniatureFollowerProps {
  drillId: MiniatureDrillId;
  settings: UserSettings;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
  onNextStep?: (nextId: DrillId) => void;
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
  onComplete,
  onBack,
  onToggleAudio,
  onNextStep,
}: MiniatureFollowerProps) {
  const def = DRILLS[drillId];
  const filteredGames = useMemo(() => {
    const sorted = [...MASTER_MINIATURES].sort((a, b) => a.moves.length - b.moves.length);
    if (drillId === 'short-miniatures') {
      return sorted.filter((g) => g.moves.length <= 16);
    }
    if (drillId === 'mid-miniatures') {
      return sorted.filter((g) => g.moves.length > 16 && g.moves.length < 30);
    }
    const opera = sorted.find((g) => g.id === 'opera-game');
    const rest = sorted.filter((g) => g.moves.length >= 26 && g.id !== 'opera-game');
    return opera ? [opera, ...rest] : sorted;
  }, [drillId]);

  const [selectedGame, setSelectedGame] = useState<MasterMiniature>(
    () => filteredGames[0] ?? MASTER_MINIATURES[0],
  );
  const [blindWindow, setBlindWindow] = useState<number>(
    drillId === 'short-miniatures' ? 4 : 99,
  );
  const [sheetMode, setSheetMode] = useState<SheetMode>(
    drillId === 'short-miniatures' ? 'full' : 'last-2',
  );
  const [perspective, setPerspective] = useState<PerspectiveMode>('random');
  const activeOrientation: Color =
    perspective === 'random' ? selectedGame.winningSide : perspective;

  const [ply, setPly] = useState(0);
  const [blindStreak, setBlindStreak] = useState(0);
  const [maxBlindStreak, setMaxBlindStreak] = useState(0);
  const [boardVisible, setBoardVisible] = useState(false);
  const [activeCheck, setActiveCheck] = useState<MiniatureCheck | null>(null);
  const [checkFeedback, setCheckFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [anchorNote, setAnchorNote] = useState<string | null>(null);
  const [checksTotal, setChecksTotal] = useState(0);
  const [checksCorrect, setChecksCorrect] = useState(0);
  const [peeksUsed, setPeeksUsed] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  const startedAtRef = useRef(Date.now());

  const resetGame = useCallback((game: MasterMiniature) => {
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
  }, []);

  useEffect(() => {
    const first = filteredGames[0] ?? MASTER_MINIATURES[0];
    setBlindWindow(drillId === 'short-miniatures' ? 4 : drillId === 'mid-miniatures' ? 6 : 99);
    setSheetMode(drillId === 'short-miniatures' ? 'full' : 'last-2');
    resetGame(first);
    return () => soundEngine.stopSpeech();
  }, [drillId, filteredGames, resetGame]);

  const { fen, lastMove, legalSans } = useMemo(() => {
    const c = new Chess();
    let last: { from: string; to: string } | null = null;
    for (let i = 0; i < ply && i < selectedGame.moves.length; i++) {
      const m = c.move(selectedGame.moves[i]);
      if (m) last = { from: m.from, to: m.to };
    }
    return { fen: c.fen(), lastMove: last, legalSans: c.moves() };
  }, [ply, selectedGame]);

  const finishGame = useCallback(
    (finalTotal: number, finalCorrect: number, finalMax: number, finalPeeks: number, finalMistakes: string[]) => {
      const attempts = Math.max(1, finalTotal);
      const correctCount = finalTotal > 0 ? finalCorrect : 1;
      const rec: SessionRecord = {
        id: crypto.randomUUID(),
        drillId,
        stage: 5,
        startedAt: startedAtRef.current,
        completedAt: Date.now(),
        durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
        attempts,
        correct: correctCount,
        accuracy: correctCount / attempts,
        avgResponseMs: 3000,
        maxBlindPlies: finalMax,
        peeksUsed: finalPeeks,
        perspective: activeOrientation,
        mistakeNotes: finalMistakes,
      };
      setSummary(rec);
      onComplete(rec);
    },
    [activeOrientation, drillId, onComplete],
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

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-[var(--surface-canvas)]">
      <DrillHeader
        title={def.title}
        subtitle={
          !summary
            ? `Step ${def.stepCode} — ${selectedGame.title} (${ply}/${selectedGame.moves.length} plies)`
            : `Step ${def.stepCode}`
        }
        progress={!summary ? ply / Math.max(1, selectedGame.moves.length) : undefined}
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <div className="flex-1 overflow-y-auto">
          {sheetMode !== 'audio-only' && (
            <div className="max-w-lg mx-auto px-4 pt-5">
              <button
                type="button"
                onClick={() => {
                  setSheetMode('audio-only');
                  resetGame(selectedGame);
                }}
                className="w-full py-2.5 px-4 rounded-2xl border border-[var(--accent-ring)] bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] text-xs font-semibold cursor-pointer"
              >
                Replay “{selectedGame.title}” Audio-Only (no move sheet)
              </button>
            </div>
          )}
          <SessionSummary
            drillId={drillId}
            record={summary}
            onRepeat={() => resetGame(selectedGame)}
            onDone={onBack}
            onNextStep={onNextStep}
            onPlayOppositeSide={(side) => {
              setPerspective(side);
              resetGame(selectedGame);
            }}
          />
        </div>
      ) : (
        <DrillStage
          topBar={
            <>
              <select
                value={selectedGame.id}
                onChange={(e) => {
                  const found = filteredGames.find((g) => g.id === e.target.value);
                  if (found) resetGame(found);
                }}
                className="max-w-[96px] sm:max-w-[200px] truncate text-xs font-semibold px-2 py-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--ink-primary)] shrink-0"
              >
                {filteredGames.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title} ({g.winningSide === 'b' ? 'Black' : 'White'} · {g.moves.length}p)
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5 shrink-0">
                <SegmentedTabs
                  options={[
                    { id: 'full', label: 'Full' },
                    { id: 'last-2', label: 'Last 2' },
                    { id: 'audio-only', label: 'Audio' },
                  ]}
                  value={sheetMode}
                  onChange={setSheetMode}
                />
                <SideSwitcher
                  value={perspective}
                  onChange={setPerspective}
                  randomLabel="Auto"
                />
              </div>
            </>
          }
          board={
            <ChessBoard
              orientation={activeOrientation}
              pieces={boardMapFromFen(fen)}
              visibility={boardVisible ? 'normal' : 'blank'}
              showCoordinates={settings.showCoordinates}
              lastMove={boardVisible ? lastMove : null}
              onSquareClick={(sq) => {
                if (activeCheck?.answerType === 'square') submitCheckAnswer(sq);
              }}
              interactive={activeCheck?.answerType === 'square'}
            />
          }
          boardFooter={
            <div className="flex items-center justify-between text-[11px] text-[var(--ink-secondary)] px-0.5">
              <span>{boardVisible ? 'Verified' : `Blind streak: ${blindStreak}p`}</span>
              <span>
                Checks {checksCorrect}/{checksTotal} · Peeks {peeksUsed}
              </span>
            </div>
          }
          panel={
            <>
              <div className="surface-card rounded-2xl p-2.5 sm:p-3 xl:p-4 space-y-1.5 sm:space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[11px] xl:text-xs font-medium text-[var(--ink-muted)] truncate">
                      Ply {ply}/{selectedGame.moves.length}
                    </span>
                    <OrientationChip orientation={activeOrientation} compact />
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {ply > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          void soundEngine.speakSan(selectedGame.moves[ply - 1], settings.speechRate)
                        }
                        className="inline-flex items-center gap-1 text-[11px] xl:text-xs text-[var(--ink-secondary)] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Replay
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
                        className="inline-flex items-center gap-1 text-[11px] xl:text-xs text-[var(--accent-ring)] cursor-pointer"
                      >
                        <Compass className="w-3.5 h-3.5" />
                        Anchor
                      </button>
                    )}
                  </div>
                </div>

                <div className="font-notation text-[11px] xl:text-xs bg-[var(--surface-subtle)] rounded-lg p-1.5 sm:p-2 max-h-10 sm:max-h-14 lg:max-h-28 overflow-y-auto leading-relaxed text-[var(--ink-primary)]">
                  {ply === 0 ? (
                    'Starting position. Press Next move to begin.'
                  ) : sheetMode === 'audio-only' && !boardVisible ? (
                    <span className="text-[var(--ink-secondary)] font-sans">
                      Audio-only — tap Repeat to hear ply {ply}.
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
                  <div className="rounded-lg px-2.5 py-1.5 text-[11px] bg-[var(--accent-ring-soft)] text-[var(--ink-primary)]">
                    {anchorNote}
                  </div>
                )}

                {checkFeedback && (
                  <div
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium ${
                      checkFeedback.ok
                        ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                        : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                    }`}
                  >
                    {checkFeedback.msg}
                  </div>
                )}

                {activeCheck ? (
                  <div className="rounded-lg bg-[var(--accent-amber-soft)] border border-[#E8D2AC] px-2.5 py-2">
                    <div className="text-[11px] font-semibold text-[var(--accent-amber)]">
                      Verification check
                    </div>
                    <p className="text-xs font-medium text-[var(--ink-primary)] m-0">
                      {activeCheck.question}
                    </p>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={stepNextPly}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <SkipForward className="w-4 h-4" />
                      {ply >= selectedGame.moves.length
                        ? 'Finish miniature'
                        : boardVisible && ply > 0
                          ? 'Hide & next move'
                          : 'Next move'}
                    </button>
                    {!boardVisible && ply > 0 && (
                      <button
                        type="button"
                        onClick={triggerManualPeek}
                        className="px-3 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-primary)] flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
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
                        : 'Tap square or board'
                    }
                  />
                  <VoiceControl
                    compact
                    onTranscript={handleVoice}
                    hint={activeCheck.answerType === 'san' ? 'Speak move' : 'Speak square'}
                  />
                </>
              )}
            </>
          }
        />
      )}
    </div>
  );
}
