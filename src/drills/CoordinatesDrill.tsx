import { useCallback, useEffect, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { Volume2 } from 'lucide-react';
import type {
  Color,
  DrillSrsState,
  SessionRecord,
  SquareStat,
  TierLevel,
  UserSettings,
} from '../types/chess';
import { getSquareColor } from '../engine/chessHelpers';
import { pickAdaptiveSquare } from '../engine/drillGenerators';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { SessionSummary } from '../components/SessionSummary';
import { TierSelector } from '../components/TierSelector';

interface CoordinatesDrillProps {
  settings: UserSettings;
  squareStats: Record<string, SquareStat>;
  srs?: DrillSrsState;
  initialTier?: TierLevel;
  onRecordSquare: (sq: string, correct: boolean, ms: number) => void;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
}

const TOTAL_PROMPTS = 20;

export function CoordinatesDrill({
  settings,
  squareStats,
  srs,
  initialTier,
  onRecordSquare,
  onComplete,
  onBack,
  onToggleAudio,
}: CoordinatesDrillProps) {
  const defaultTier: TierLevel = initialTier ?? srs?.recommendedTier ?? 1;
  const [tier, setTier] = useState<TierLevel>(defaultTier);
  const [perspectiveMode, setPerspectiveMode] = useState<'w' | 'b' | 'random'>(
    defaultTier === 3 ? 'random' : 'w',
  );
  const [showCoords, setShowCoords] = useState(defaultTier === 1);
  const [audioOnlyPrompt, setAudioOnlyPrompt] = useState(false);

  const handleSelectTier = (t: TierLevel) => {
    setTier(t);
    if (t === 1) {
      setShowCoords(true);
      setPerspectiveMode('w');
    } else if (t === 2) {
      setShowCoords(false);
      setPerspectiveMode('w');
    } else {
      setShowCoords(false);
      setPerspectiveMode('random');
    }
  };
  const [started, setStarted] = useState(false);
  const [orientation, setOrientation] = useState<Color>('w');
  const [target, setTarget] = useState<Square>('e4');
  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [totalMs, setTotalMs] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [flash, setFlash] = useState<Record<string, 'correct' | 'wrong'>>({});
  const [colorEcho, setColorEcho] = useState<{ sq: Square; color: 'light' | 'dark' } | null>(null);
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  const startedAtRef = useRef<number>(Date.now());
  const promptAtRef = useRef<number>(Date.now());
  const statsRef = useRef(squareStats);
  statsRef.current = squareStats;

  const nextPrompt = useCallback(
    (prevSq?: string) => {
      const sq = pickAdaptiveSquare(statsRef.current, prevSq);
      const nextOrient: Color =
        perspectiveMode === 'random'
          ? Math.random() < 0.5
            ? 'w'
            : 'b'
          : perspectiveMode;
      setOrientation(nextOrient);
      setTarget(sq);
      promptAtRef.current = Date.now();
      if (settings.audioEnabled) {
        void soundEngine.speakSquare(sq, settings.speechRate);
      }
    },
    [perspectiveMode, settings.audioEnabled, settings.speechRate],
  );

  const startSession = () => {
    void soundEngine.preload();
    setSummary(null);
    setIndex(0);
    setCorrect(0);
    setTotalMs(0);
    setMistakes([]);
    setFlash({});
    startedAtRef.current = Date.now();
    setStarted(true);
    nextPrompt();
  };

  useEffect(() => {
    return () => soundEngine.stopSpeech();
  }, []);

  const handleSquareClick = (sq: Square) => {
    if (!started || summary) return;
    const elapsed = Date.now() - promptAtRef.current;
    const isRight = sq === target;
    onRecordSquare(target, isRight, elapsed);

    const nextCorrect = correct + (isRight ? 1 : 0);
    const nextTotalMs = totalMs + elapsed;
    const nextIndex = index + 1;
    const nextMistakes = isRight
      ? mistakes
      : [...mistakes, `Target ${target} (${orientation === 'w' ? 'White' : 'Black'} view): tapped ${sq}`];

    if (settings.soundEffectsEnabled) {
      soundEngine.playChime(isRight ? 'correct' : 'wrong');
    }

    setCorrect(nextCorrect);
    setTotalMs(nextTotalMs);
    setMistakes(nextMistakes);
    setColorEcho({ sq: target, color: getSquareColor(target) });
    setFlash(
      isRight
        ? { [sq]: 'correct' }
        : { [sq]: 'wrong', [target]: 'correct' },
    );

    if (nextIndex >= TOTAL_PROMPTS) {
      const rec: SessionRecord = {
        id: crypto.randomUUID(),
        drillId: 'coordinates',
        stage: 1,
        tier,
        startedAt: startedAtRef.current,
        completedAt: Date.now(),
        durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
        attempts: TOTAL_PROMPTS,
        correct: nextCorrect,
        accuracy: nextCorrect / TOTAL_PROMPTS,
        avgResponseMs: Math.round(nextTotalMs / TOTAL_PROMPTS),
        mistakeNotes: nextMistakes,
      };
      setTimeout(() => {
        setSummary(rec);
        onComplete(rec);
      }, 320);
    } else {
      setIndex(nextIndex);
      setTimeout(() => {
        setFlash({});
        nextPrompt(target);
      }, isRight ? 360 : 750);
    }
  };

  return (
    <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
      <DrillHeader
        title="Square Addresses"
        subtitle={
          started && !summary
            ? `Tier ${tier} · ${index + 1} of ${TOTAL_PROMPTS} · ${orientation === 'w' ? 'White' : 'Black'} view`
            : 'Ring 1 · Step 1.1'
        }
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <SessionSummary
          drillId="coordinates"
          record={summary}
          onRepeat={startSession}
          onDone={onBack}
        />
      ) : !started ? (
        <div className="max-w-xl mx-auto w-full px-4 py-6 space-y-6">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold m-0 text-[var(--ink-primary)]">
                Tap 20 adaptive coordinates
              </h2>
              <p className="text-sm text-[var(--ink-secondary)] mt-1 m-0">
                Squares you hesitate on appear more often. Color Echo tags each tapped square to prime your color map.
              </p>
            </div>

            <TierSelector
              drillId="coordinates"
              selectedTier={tier}
              srs={srs}
              onSelectTier={handleSelectTier}
            />

            <div className="space-y-3">
              <div>
                <div className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Board perspective
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['w', 'White'],
                      ['b', 'Black'],
                      ['random', 'Mixed'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setPerspectiveMode(val)}
                      className={`py-2 rounded-lg text-sm font-medium border cursor-pointer ${
                        perspectiveMode === val
                          ? 'bg-[var(--accent-ring)] text-white border-[var(--accent-ring)]'
                          : 'bg-[var(--surface-panel)] text-[var(--ink-primary)] border-[var(--border-strong)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between py-2 border-t border-[var(--border-subtle)] cursor-pointer">
                <span className="text-sm text-[var(--ink-primary)]">Show edge labels (a–h, 1–8)</span>
                <input
                  type="checkbox"
                  checked={showCoords}
                  onChange={(e) => setShowCoords(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent-ring)]"
                />
              </label>

              <label className="flex items-center justify-between py-2 border-t border-[var(--border-subtle)] cursor-pointer">
                <span className="text-sm text-[var(--ink-primary)]">Audio-only prompt (hide square text)</span>
                <input
                  type="checkbox"
                  checked={audioOnlyPrompt}
                  onChange={(e) => setAudioOnlyPrompt(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent-ring)]"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={startSession}
              className="w-full py-3 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-sm cursor-pointer"
            >
              Start 20-square sprint
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 max-w-4xl mx-auto w-full px-4 py-4 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6">
          <div className="w-full max-w-[500px]">
            <ChessBoard
              orientation={orientation}
              showCoordinates={showCoords}
              highlightSquares={flash}
              onSquareClick={handleSquareClick}
            />
          </div>

          <div className="w-full max-w-[500px] lg:w-72 flex flex-col gap-4">
            <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 text-center">
              <div className="text-xs font-medium text-[var(--ink-muted)]">
                Find square ({orientation === 'w' ? 'White' : 'Black'} side)
              </div>
              {audioOnlyPrompt ? (
                <button
                  type="button"
                  onClick={() => void soundEngine.speakSquare(target, settings.speechRate)}
                  className="mt-3 mx-auto flex items-center gap-2 px-4 py-3 rounded-xl bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] font-semibold text-sm cursor-pointer"
                >
                  <Volume2 className="w-5 h-5" />
                  Replay square
                </button>
              ) : (
                <div className="font-notation text-5xl font-bold text-[var(--ink-primary)] mt-2 tracking-tight">
                  {target}
                </div>
              )}
              {!audioOnlyPrompt && settings.audioEnabled && (
                <button
                  type="button"
                  onClick={() => void soundEngine.speakSquare(target, settings.speechRate)}
                  className="mt-3 inline-flex items-center gap-1.5 text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Speak again
                </button>
              )}
              {colorEcho && (
                <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-center gap-2 text-xs text-[var(--ink-secondary)]">
                  <span
                    className="w-3.5 h-3.5 rounded-sm border border-black/20 inline-block"
                    style={{
                      backgroundColor:
                        colorEcho.color === 'light' ? 'var(--sq-light)' : 'var(--sq-dark)',
                    }}
                  />
                  <span>
                    Last: <strong className="font-notation text-[var(--ink-primary)]">{colorEcho.sq}</strong> is{' '}
                    <strong className="text-[var(--ink-primary)]">{colorEcho.color}</strong>
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-xl py-3">
                <div className="text-xs text-[var(--ink-muted)]">Score</div>
                <div className="text-lg font-bold text-[var(--ink-primary)]">
                  {correct}/{index}
                </div>
              </div>
              <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-xl py-3">
                <div className="text-xs text-[var(--ink-muted)]">Avg speed</div>
                <div className="text-lg font-bold text-[var(--ink-primary)]">
                  {index > 0 ? `${(totalMs / index / 1000).toFixed(2)}s` : '—'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
