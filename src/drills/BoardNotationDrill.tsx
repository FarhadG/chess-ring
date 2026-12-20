import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { RotateCcw } from 'lucide-react';
import type {
  DrillId,
  SessionRecord,
  SquareStat,
  UserSettings,
} from '../types/chess';
import { DRILLS } from '../data/curriculum';
import { ALL_SQUARES, getSquareQuadrant } from '../engine/chessHelpers';
import { pickAdaptiveSquare } from '../engine/drillGenerators';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { DrillStage } from '../components/DrillStage';
import { ProgressionControl } from '../components/ProgressionControl';
import { SessionSummary } from '../components/SessionSummary';

type NotationSubMode = 'progressive' | 'labels' | 'no-labels' | 'blank';

interface BoardNotationDrillProps {
  settings: UserSettings;
  squareStats: Record<string, SquareStat>;
  onRecordSquare: (sq: string, correct: boolean, ms: number) => void;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
  onNextStep?: (nextId: DrillId) => void;
}

const PROGRESSIVE_TOTAL = 18; // 6 labels on -> 6 no labels -> 6 almost-blank board
const SINGLE_TOTAL = 16;

export function BoardNotationDrill({
  settings,
  squareStats,
  onRecordSquare,
  onComplete,
  onBack,
  onToggleAudio,
  onNextStep,
}: BoardNotationDrillProps) {
  const def = DRILLS['board-notation'];
  const [subMode, setSubMode] = useState<NotationSubMode>('progressive');
  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [totalMs, setTotalMs] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [summary, setSummary] = useState<SessionRecord | null>(null);
  const [targetSq, setTargetSq] = useState<Square>(() =>
    pickAdaptiveSquare(squareStats, undefined, ALL_SQUARES),
  );
  const [flash, setFlash] = useState<Record<string, 'correct' | 'wrong'>>({});
  const [quadEcho, setQuadEcho] = useState<{ sq: Square; area: string } | null>(null);

  const startedAtRef = useRef(Date.now());
  const promptAtRef = useRef(Date.now());
  const statsRef = useRef(squareStats);
  statsRef.current = squareStats;

  const totalPrompts = subMode === 'progressive' ? PROGRESSIVE_TOTAL : SINGLE_TOTAL;

  const activeStage: 'labels' | 'no-labels' | 'blank' = useMemo(() => {
    if (subMode !== 'progressive') return subMode;
    if (index < 6) return 'labels';
    if (index < 12) return 'no-labels';
    return 'blank';
  }, [index, subMode]);

  const speakSq = useCallback(
    (sq: Square) => {
      if (settings.audioEnabled) {
        void soundEngine.speakSquare(sq, settings.speechRate);
      }
    },
    [settings.audioEnabled, settings.speechRate],
  );

  const pickNext = useCallback(
    (prevSq?: string) => {
      const sq = pickAdaptiveSquare(statsRef.current, prevSq, ALL_SQUARES);
      setTargetSq(sq);
      setFlash({});
      promptAtRef.current = Date.now();
      speakSq(sq);
    },
    [speakSq],
  );

  const resetSession = useCallback(
    (nextMode: NotationSubMode = subMode) => {
      void soundEngine.preload();
      setSubMode(nextMode);
      setSummary(null);
      setIndex(0);
      setCorrect(0);
      setTotalMs(0);
      setMistakes([]);
      setFlash({});
      setQuadEcho(null);
      startedAtRef.current = Date.now();
      promptAtRef.current = Date.now();
      pickNext(undefined);
    },
    [pickNext, subMode],
  );

  useEffect(() => {
    resetSession('progressive');
    return () => soundEngine.stopSpeech();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSquareClick = (sq: Square) => {
    if (summary || Object.keys(flash).length > 0) return;
    const elapsed = Date.now() - promptAtRef.current;
    const isRight = sq === targetSq;
    onRecordSquare(targetSq, isRight, elapsed);
    if (settings.soundEffectsEnabled) soundEngine.playChime(isRight ? 'correct' : 'wrong');

    const nextCorrect = correct + (isRight ? 1 : 0);
    const nextMs = totalMs + elapsed;
    const nextIdx = index + 1;
    const nextMistakes = isRight ? mistakes : [...mistakes, `Target ${targetSq}: tapped ${sq}`];
    const area = getSquareQuadrant(targetSq).label.split(' (')[0];

    setCorrect(nextCorrect);
    setTotalMs(nextMs);
    setMistakes(nextMistakes);
    setQuadEcho({ sq: targetSq, area });
    setFlash(isRight ? { [sq]: 'correct' } : { [sq]: 'wrong', [targetSq]: 'correct' });

    window.setTimeout(() => {
      if (nextIdx >= totalPrompts) {
        const rec: SessionRecord = {
          id: crypto.randomUUID(),
          drillId: 'board-notation',
          stage: 1,
          startedAt: startedAtRef.current,
          completedAt: Date.now(),
          durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
          attempts: totalPrompts,
          correct: nextCorrect,
          accuracy: nextCorrect / totalPrompts,
          avgResponseMs: Math.round(nextMs / totalPrompts),
          perspective: 'w',
          mistakeNotes: nextMistakes,
        };
        setSummary(rec);
        onComplete(rec);
      } else {
        setIndex(nextIdx);
        pickNext(targetSq);
      }
    }, isRight ? 380 : 760);
  };

  const blankRevealSquares = useMemo(() => {
    if (activeStage !== 'blank') return null;
    const keys = Object.keys(flash);
    return keys.length > 0 ? new Set<string>(keys) : new Set<string>();
  }, [activeStage, flash]);

  const stageLabel =
    activeStage === 'labels'
      ? 'Labels on'
      : activeStage === 'no-labels'
        ? 'No labels'
        : 'Almost-blank';

  const stageStepBadge =
    subMode === 'progressive'
      ? activeStage === 'labels'
        ? '1/3 · Labels on'
        : activeStage === 'no-labels'
          ? '2/3 · Labels hidden'
          : '3/3 · Blank grid'
      : stageLabel;

  const promptHint =
    activeStage === 'labels'
      ? 'Tap square (edge labels on)'
      : activeStage === 'no-labels'
        ? 'Tap square (labels hidden)'
        : 'Tap square on the blank grid';

  const stageOptions: Array<{
    id: 'labels' | 'no-labels' | 'blank';
    label: string;
    description: string;
  }> = [
    { id: 'labels', label: 'Labels', description: 'Full board with a–h, 1–8 edges' },
    { id: 'no-labels', label: 'No Labels', description: 'Full board without edge letters' },
    { id: 'blank', label: 'Blank Grid', description: 'Almost-blank 64-square grid' },
  ];

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-[var(--surface-canvas)]">
      <DrillHeader
        title={def.title}
        subtitle={!summary ? `Step ${def.stepCode} — ${stageStepBadge} · ${index + 1}/${totalPrompts}` : `Step ${def.stepCode}`}
        progress={!summary ? index / totalPrompts : undefined}
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <div className="flex-1 overflow-y-auto">
          <SessionSummary
            drillId="board-notation"
            record={summary}
            onRepeat={() => resetSession(subMode)}
            onDone={onBack}
            onNextStep={onNextStep}
          />
        </div>
      ) : (
        <DrillStage
          topBar={
            <ProgressionControl
              isAuto={subMode === 'progressive'}
              activeStageId={activeStage}
              stages={stageOptions}
              onSelectAuto={() => resetSession('progressive')}
              onSelectStage={(stageId) => resetSession(stageId)}
            />
          }
          board={
            <ChessBoard
              wireframe={activeStage === 'blank'}
              gridOpacity={activeStage === 'blank' ? 0.18 : 1}
              revealedColorSquares={blankRevealSquares}
              orientation="w"
              showCoordinates={activeStage === 'labels'}
              highlightSquares={flash}
              onSquareClick={handleSquareClick}
              interactive
            />
          }
          panel={
            <div className="surface-card rounded-2xl px-4 py-3 xl:p-5 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="font-notation text-3xl sm:text-4xl xl:text-5xl font-bold text-[var(--ink-primary)] leading-none">
                    {targetSq}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs sm:text-sm font-semibold text-[var(--ink-primary)]">
                        {promptHint}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          subMode === 'progressive'
                            ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                            : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'
                        }`}
                      >
                        {stageStepBadge}
                      </span>
                    </div>
                    <div className="h-4 flex items-center text-[11px] xl:text-xs text-[var(--ink-muted)] mt-0.5">
                      {quadEcho ? (
                        <span>
                          <strong className="font-notation text-[var(--ink-primary)]">{quadEcho.sq}</strong>{' '}
                          · {quadEcho.area} · Score {correct}/{index}
                        </span>
                      ) : (
                        <span>Score {correct}/{index}</span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => speakSq(targetSq)}
                  aria-label="Replay square audio"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--surface-well)] text-[var(--ink-primary)] text-xs font-semibold cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Replay</span>
                </button>
              </div>
            </div>
          }
        />
      )}
    </div>
  );
}
