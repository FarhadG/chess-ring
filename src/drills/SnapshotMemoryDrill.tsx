import { useCallback, useEffect, useState, useRef } from 'react';
import { EyeOff } from 'lucide-react';
import type {
  Color,
  DrillId,
  PerspectiveMode,
  SessionRecord,
  UserSettings,
  VisibilityMode,
} from '../types/chess';
import { DRILLS } from '../data/curriculum';
import { boardMapFromFen, getPieceName } from '../engine/chessHelpers';
import {
  generateSnapshotMemoryTask,
  type SnapshotMemoryTask,
} from '../engine/drillGenerators';
import { parseSpokenBinary, parseSpokenSquare } from '../engine/voiceParser';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { DrillStage } from '../components/DrillStage';
import { SanKeypad } from '../components/SanKeypad';
import { SegmentedTabs } from '../components/SegmentedTabs';
import { SessionSummary } from '../components/SessionSummary';
import { OrientationChip, SideSwitcher } from '../components/SideSwitcher';
import { VoiceControl } from '../components/VoiceControl';

type SnapshotMode = 'tokens' | 'blank' | 'text';

interface SnapshotMemoryDrillProps {
  settings: UserSettings;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
  onNextStep?: (nextId: DrillId) => void;
}

const POSITIONS_PER_RUN = 3;
const PIECE_CHOICES = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'] as const;

export function SnapshotMemoryDrill({
  settings,
  onComplete,
  onBack,
  onToggleAudio,
  onNextStep,
}: SnapshotMemoryDrillProps) {
  const [mode, setMode] = useState<SnapshotMode>('tokens');
  const [perspective, setPerspective] = useState<PerspectiveMode>('random');
  const [posOrient, setPosOrient] = useState<Color>('w');
  const pieceCount = mode === 'tokens' ? 5 : 6;
  const probeVis: VisibilityMode = mode === 'tokens' ? 'colored-tokens' : 'blank';

  const resolveOrient = useCallback((idx: number, p: PerspectiveMode): Color => {
    if (p === 'w' || p === 'b') return p;
    if (idx === 0) return 'w';
    if (idx === 1) return 'b';
    return Math.random() < 0.5 ? 'w' : 'b';
  }, []);

  const [task, setTask] = useState<SnapshotMemoryTask>(() => generateSnapshotMemoryTask(5));
  const [posIndex, setPosIndex] = useState(0);
  const [probeIndex, setProbeIndex] = useState(0);
  const [phase, setPhase] = useState<'study' | 'probe' | 'reveal'>('study');
  const [studySecondsLeft, setStudySecondsLeft] = useState(8);

  const [totalProbes, setTotalProbes] = useState(0);
  const [correctProbes, setCorrectProbes] = useState(0);
  const [totalMs, setTotalMs] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [summary, setSummary] = useState<SessionRecord | null>(null);

  const startedAtRef = useRef(Date.now());
  const probeAtRef = useRef(Date.now());

  useEffect(() => {
    if (phase !== 'study' || mode === 'text' || summary) return;
    if (studySecondsLeft <= 0) {
      setPhase('probe');
      probeAtRef.current = Date.now();
      return;
    }
    const id = window.setTimeout(() => setStudySecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [mode, phase, studySecondsLeft, summary]);

  useEffect(() => {
    void soundEngine.preload();
    return () => soundEngine.stopSpeech();
  }, []);

  const resetSession = (nextMode = mode, nextPersp = perspective) => {
    setMode(nextMode);
    setPerspective(nextPersp);
    setPosOrient(resolveOrient(0, nextPersp));
    const count = nextMode === 'tokens' ? 5 : 6;
    setTask(generateSnapshotMemoryTask(count));
    setPosIndex(0);
    setProbeIndex(0);
    setPhase('study');
    setStudySecondsLeft(8);
    setTotalProbes(0);
    setCorrectProbes(0);
    setTotalMs(0);
    setMistakes([]);
    setFeedback(null);
    setSummary(null);
    startedAtRef.current = Date.now();
  };

  const currentProbe = task.probes[probeIndex];

  const submitAnswer = useCallback(
    (raw: string) => {
      if (phase !== 'probe' || !currentProbe || feedback) return;
      const elapsed = Date.now() - probeAtRef.current;
      const ok = raw.trim().toLowerCase() === currentProbe.expected.toLowerCase();

      if (settings.soundEffectsEnabled) soundEngine.playChime(ok ? 'correct' : 'wrong');

      const nextTotal = totalProbes + 1;
      const nextCorrect = correctProbes + (ok ? 1 : 0);
      const nextMs = totalMs + elapsed;
      const nextMistakes = ok ? mistakes : [...mistakes, currentProbe.explanation];

      setTotalProbes(nextTotal);
      setCorrectProbes(nextCorrect);
      setTotalMs(nextMs);
      setMistakes(nextMistakes);
      setFeedback({ ok, msg: currentProbe.explanation });

      window.setTimeout(() => {
        setFeedback(null);
        if (probeIndex + 1 < task.probes.length) {
          setProbeIndex(probeIndex + 1);
          probeAtRef.current = Date.now();
        } else {
          setPhase('reveal');
        }
      }, ok ? 850 : 1450);
    },
    [
      correctProbes,
      currentProbe,
      feedback,
      mistakes,
      phase,
      probeIndex,
      settings.soundEffectsEnabled,
      task.probes.length,
      totalMs,
      totalProbes,
    ],
  );

  const handleVoice = useCallback(
    (raw: string) => {
      if (!currentProbe || phase !== 'probe') return;
      if (currentProbe.answerType === 'square') {
        const sq = parseSpokenSquare(raw);
        if (sq) submitAnswer(sq);
      } else if (currentProbe.answerType === 'yesno') {
        const b = parseSpokenBinary(raw, 'yesno');
        if (b !== null) submitAnswer(b ? 'yes' : 'no');
      } else {
        const low = raw.toLowerCase();
        const found = PIECE_CHOICES.find((p) => low.includes(p));
        if (found) submitAnswer(found);
      }
    },
    [currentProbe, phase, submitAnswer],
  );

  const advancePosition = () => {
    if (posIndex + 1 >= POSITIONS_PER_RUN) {
      const rec: SessionRecord = {
        id: crypto.randomUUID(),
        drillId: 'snapshot-memory',
        stage: 3,
        startedAt: startedAtRef.current,
        completedAt: Date.now(),
        durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
        attempts: Math.max(1, totalProbes),
        correct: correctProbes,
        accuracy: correctProbes / Math.max(1, totalProbes),
        avgResponseMs: Math.round(totalMs / Math.max(1, totalProbes)),
        visibilityMode: probeVis,
        perspective: perspective === 'random' ? 'mixed' : perspective,
        mistakeNotes: mistakes,
      };
      setSummary(rec);
      onComplete(rec);
    } else {
      const nextIdx = posIndex + 1;
      setPosOrient(resolveOrient(nextIdx, perspective));
      setTask(generateSnapshotMemoryTask(pieceCount));
      setPosIndex(nextIdx);
      setProbeIndex(0);
      setPhase('study');
      setStudySecondsLeft(8);
    }
  };

  const whiteList = task.pieces
    .filter((p) => p.color === 'w')
    .map((p) => `${getPieceName(p.type)} ${p.square}`);
  const blackList = task.pieces
    .filter((p) => p.color === 'b')
    .map((p) => `${getPieceName(p.type)} ${p.square}`);

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-[var(--surface-canvas)]">
      <DrillHeader
        title={DRILLS['snapshot-memory'].title}
        subtitle={
          !summary
            ? `Step ${DRILLS['snapshot-memory'].stepCode} — Position ${posIndex + 1} of ${POSITIONS_PER_RUN}`
            : `Step ${DRILLS['snapshot-memory'].stepCode}`
        }
        progress={!summary ? posIndex / POSITIONS_PER_RUN : undefined}
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <div className="flex-1 overflow-y-auto">
          <SessionSummary
            drillId="snapshot-memory"
            record={summary}
            onRepeat={() => resetSession()}
            onDone={onBack}
            onNextStep={onNextStep}
          />
        </div>
      ) : (
        <DrillStage
          topBar={
            <>
              <SegmentedTabs
                options={[
                  { id: 'tokens', label: 'Tokens (5p)' },
                  { id: 'blank', label: 'Blank (6p)' },
                  { id: 'text', label: 'Text (6p)' },
                ]}
                value={mode}
                onChange={(m) => resetSession(m, perspective)}
              />
              <SideSwitcher
                value={perspective}
                onChange={(p) => resetSession(mode, p)}
              />
            </>
          }
          board={
            phase === 'study' && mode === 'text' ? (
              <div className="w-full h-full bg-[#262421] text-[#EFF4F1] rounded-[4px] p-4 sm:p-6 lg:p-8 flex flex-col justify-center gap-3 lg:gap-4 overflow-hidden">
                <div className="text-xs sm:text-sm lg:text-base font-semibold text-[#C9C6BF]">
                  Build this position in your head
                </div>
                <div className="p-2.5 sm:p-3.5 lg:p-4 rounded-lg bg-[#34312D]">
                  <div className="text-[11px] sm:text-xs font-semibold text-[#A8A49D] mb-1">White</div>
                  <div className="font-notation text-xs sm:text-sm lg:text-base text-white leading-relaxed">
                    {whiteList.join(', ')}
                  </div>
                </div>
                <div className="p-2.5 sm:p-3.5 lg:p-4 rounded-lg bg-[#1D1B18]">
                  <div className="text-[11px] sm:text-xs font-semibold text-[#A8A49D] mb-1">Black</div>
                  <div className="font-notation text-xs sm:text-sm lg:text-base text-[#E4E1DA] leading-relaxed">
                    {blackList.join(', ')}
                  </div>
                </div>
              </div>
            ) : (
              <ChessBoard
                orientation={posOrient}
                pieces={boardMapFromFen(task.fen)}
                visibility={phase === 'study' || phase === 'reveal' ? 'normal' : probeVis}
                showCoordinates={settings.showCoordinates}
                onSquareClick={(sq) => {
                  if (phase === 'probe' && currentProbe?.answerType === 'square') {
                    submitAnswer(sq);
                  }
                }}
                interactive={phase === 'probe' && currentProbe?.answerType === 'square'}
              />
            )
          }
          panel={
            <>
              <div className="surface-card rounded-2xl p-3 xl:p-4 space-y-2">
                {phase === 'study' && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <span className="text-xs sm:text-sm font-bold text-[var(--ink-primary)]">
                          {mode === 'text' ? 'Anchor the pieces mentally' : `Memorize (${studySecondsLeft}s)`}
                        </span>
                        <OrientationChip orientation={posOrient} compact />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPhase('probe');
                          probeAtRef.current = Date.now();
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-[0_1px_0_rgba(0,0,0,0.18)] cursor-pointer shrink-0"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        Hide & test
                      </button>
                    </div>
                    <p className="text-[11px] text-[var(--ink-secondary)] m-0">
                      Chunk by kings, file/diagonal alignments, and hanging pieces.
                    </p>
                  </>
                )}

                {phase === 'probe' && currentProbe && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[11px] font-medium text-[var(--ink-muted)]">
                        Probe {probeIndex + 1} of {task.probes.length}
                      </div>
                      <OrientationChip orientation={posOrient} compact />
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-[var(--ink-primary)] m-0">
                      {currentProbe.question}
                    </p>
                    <div className="h-8 flex items-center">
                      {feedback ? (
                        <div
                          className={`w-full rounded-lg px-2.5 py-1 text-[11px] font-medium truncate ${
                            feedback.ok
                              ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                              : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                          }`}
                        >
                          {feedback.ok ? 'Correct — ' : 'Missed — '}
                          {feedback.msg}
                        </div>
                      ) : (
                        <span className="text-[11px] text-[var(--ink-muted)]">
                          Answer from memory without peeking.
                        </span>
                      )}
                    </div>
                  </>
                )}

                {phase === 'reveal' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-bold text-[var(--ink-primary)]">
                      Position verified
                    </span>
                    <button
                      type="button"
                      onClick={advancePosition}
                      className="px-4 py-2 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white text-xs font-semibold cursor-pointer"
                    >
                      {posIndex + 1 >= POSITIONS_PER_RUN ? 'View summary' : 'Next snapshot'}
                    </button>
                  </div>
                )}
              </div>

              {phase === 'probe' && currentProbe && (
                <>
                  {currentProbe.answerType === 'square' && (
                    <SanKeypad
                      mode="square"
                      disabled={Boolean(feedback)}
                      onSubmit={submitAnswer}
                      placeholder="Tap square or board"
                    />
                  )}
                  {currentProbe.answerType === 'piece' && (
                    <div className="grid grid-cols-3 gap-1.5">
                      {PIECE_CHOICES.map((p) => (
                        <button
                          key={p}
                          type="button"
                          disabled={Boolean(feedback)}
                          onClick={() => submitAnswer(p)}
                          className="py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--accent-ring-soft)] text-xs sm:text-sm font-semibold text-[var(--ink-primary)] capitalize cursor-pointer"
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  )}
                  {currentProbe.answerType === 'yesno' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={Boolean(feedback)}
                        onClick={() => submitAnswer('no')}
                        className="py-3 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel)] text-sm font-semibold text-[var(--ink-primary)] cursor-pointer"
                      >
                        No
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(feedback)}
                        onClick={() => submitAnswer('yes')}
                        className="py-3 rounded-xl bg-[var(--accent-ring)] text-white text-sm font-semibold cursor-pointer"
                      >
                        Yes
                      </button>
                    </div>
                  )}
                  <VoiceControl
                    compact
                    onTranscript={handleVoice}
                    hint={
                      currentProbe.answerType === 'square'
                        ? 'Speak square'
                        : currentProbe.answerType === 'piece'
                          ? 'Say piece name'
                          : 'Say "Yes" or "No"'
                    }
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
