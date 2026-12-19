import { useCallback, useEffect, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { Volume2 } from 'lucide-react';
import type {
  Color,
  DrillId,
  SessionRecord,
  SquareStat,
  UserSettings,
} from '../types/chess';
import { DRILLS } from '../data/curriculum';
import { getSquareColor } from '../engine/chessHelpers';
import { pickAdaptiveSquare } from '../engine/drillGenerators';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { SessionSummary } from '../components/SessionSummary';

interface CoordinatesDrillProps {
  drillId: 'coords-guided' | 'coordinates';
  settings: UserSettings;
  squareStats: Record<string, SquareStat>;
  onRecordSquare: (sq: string, correct: boolean, ms: number) => void;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
  onNextStep?: (nextId: DrillId) => void;
}

const TOTAL_PROMPTS = 20;

export function CoordinatesDrill({
  drillId,
  settings,
  squareStats,
  onRecordSquare,
  onComplete,
  onBack,
  onToggleAudio,
  onNextStep,
}: CoordinatesDrillProps) {
  const def = DRILLS[drillId];
  const showCoords = drillId === 'coords-guided';

  const [perspectiveMode, setPerspectiveMode] = useState<'w' | 'b' | 'random'>('w');
  const [audioOnlyPrompt, setAudioOnlyPrompt] = useState(false);
  const [orientation, setOrientation] = useState<Color>('w');
  const [target, setTarget] = useState<Square>(() => pickAdaptiveSquare(squareStats));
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
    (prevSq?: string, modeOverride?: 'w' | 'b' | 'random') => {
      const mode = modeOverride ?? perspectiveMode;
      const sq = pickAdaptiveSquare(statsRef.current, prevSq);
      const nextOrient: Color =
        mode === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : mode;
      setOrientation(nextOrient);
      setTarget(sq);
      promptAtRef.current = Date.now();
      if (settings.audioEnabled) {
        void soundEngine.speakSquare(sq, settings.speechRate);
      }
    },
    [perspectiveMode, settings.audioEnabled, settings.speechRate],
  );

  const startSession = useCallback(
    (modeOverride?: 'w' | 'b' | 'random') => {
      void soundEngine.preload();
      setSummary(null);
      setIndex(0);
      setCorrect(0);
      setTotalMs(0);
      setMistakes([]);
      setFlash({});
      setColorEcho(null);
      startedAtRef.current = Date.now();
      nextPrompt(undefined, modeOverride);
    },
    [nextPrompt],
  );

  // Auto-start immediately when mounted or when switching between Step 1 and Step 2
  useEffect(() => {
    void soundEngine.preload().then(() => {
      startedAtRef.current = Date.now();
      promptAtRef.current = Date.now();
      if (settings.audioEnabled) {
        void soundEngine.speakSquare(target, settings.speechRate);
      }
    });
    return () => soundEngine.stopSpeech();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillId]);

  const handleChangePerspective = (mode: 'w' | 'b' | 'random') => {
    setPerspectiveMode(mode);
    const nextOrient: Color = mode === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : mode;
    setOrientation(nextOrient);
  };

  const handleSquareClick = (sq: Square) => {
    if (summary || Object.keys(flash).length > 0) return;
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
        drillId,
        stage: 1,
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
        title={def.title}
        subtitle={
          !summary
            ? `Step ${def.stepCode} · ${index + 1} of ${TOTAL_PROMPTS} · ${orientation === 'w' ? 'White' : 'Black'} view`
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
          onRepeat={() => startSession()}
          onDone={onBack}
          onNextStep={onNextStep}
        />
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

          <div className="w-full max-w-[500px] lg:w-72 flex flex-col gap-3">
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

            {/* Compact inline view switcher */}
            <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-xl p-3 space-y-2.5">
              <div className="grid grid-cols-3 gap-1">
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
                    onClick={() => handleChangePerspective(val)}
                    className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                      perspectiveMode === val
                        ? 'bg-[var(--accent-ring)] text-white'
                        : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="flex items-center justify-between text-xs text-[var(--ink-secondary)] cursor-pointer pt-1">
                <span>Audio-only prompt (hide text)</span>
                <input
                  type="checkbox"
                  checked={audioOnlyPrompt}
                  onChange={(e) => setAudioOnlyPrompt(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[var(--accent-ring)]"
                />
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
