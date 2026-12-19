import { useCallback, useEffect, useState, useRef } from 'react';
import { EyeOff } from 'lucide-react';
import type {
  DrillSrsState,
  SessionRecord,
  TierLevel,
  UserSettings,
  VisibilityMode,
} from '../types/chess';
import { boardMapFromFen, getPieceName } from '../engine/chessHelpers';
import {
  generateSnapshotMemoryTask,
  type SnapshotMemoryTask,
} from '../engine/drillGenerators';
import { parseSpokenBinary, parseSpokenSquare } from '../engine/voiceParser';
import { soundEngine } from '../audio/soundEngine';
import { ChessBoard } from '../components/ChessBoard';
import { DrillHeader } from '../components/DrillHeader';
import { SanKeypad } from '../components/SanKeypad';
import { SessionSummary } from '../components/SessionSummary';
import { TierSelector } from '../components/TierSelector';
import { VoiceControl } from '../components/VoiceControl';

interface SnapshotMemoryDrillProps {
  settings: UserSettings;
  srs?: DrillSrsState;
  initialTier?: TierLevel;
  onComplete: (record: SessionRecord) => void;
  onBack: () => void;
  onToggleAudio: () => void;
}

const POSITIONS_PER_RUN = 3; // 3 positions x 3 probes = 9 probes per ~3-min run
const PIECE_CHOICES = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'] as const;

export function SnapshotMemoryDrill({
  settings,
  srs,
  initialTier,
  onComplete,
  onBack,
  onToggleAudio,
}: SnapshotMemoryDrillProps) {
  const [tier, setTier] = useState<TierLevel>(
    initialTier ?? srs?.recommendedTier ?? 1,
  );
  const [started, setStarted] = useState(false);

  const [task, setTask] = useState<SnapshotMemoryTask>(() =>
    generateSnapshotMemoryTask(5),
  );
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

  const pieceCount = tier === 1 ? 5 : 6;
  const probeVis: VisibilityMode = tier === 1 ? 'colored-tokens' : 'blank';

  useEffect(() => {
    if (!started || phase !== 'study' || tier === 3) return;
    if (studySecondsLeft <= 0) {
      setPhase('probe');
      probeAtRef.current = Date.now();
      return;
    }
    const id = window.setTimeout(() => setStudySecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [phase, started, studySecondsLeft, tier]);

  useEffect(() => {
    return () => soundEngine.stopSpeech();
  }, []);

  const startSession = () => {
    void soundEngine.preload();
    const first = generateSnapshotMemoryTask(pieceCount);
    setTask(first);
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
    setStarted(true);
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
        tier,
        startedAt: startedAtRef.current,
        completedAt: Date.now(),
        durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
        attempts: Math.max(1, totalProbes),
        correct: correctProbes,
        accuracy: correctProbes / Math.max(1, totalProbes),
        avgResponseMs: Math.round(totalMs / Math.max(1, totalProbes)),
        visibilityMode: probeVis,
        mistakeNotes: mistakes,
      };
      setSummary(rec);
      onComplete(rec);
    } else {
      const next = generateSnapshotMemoryTask(pieceCount);
      setTask(next);
      setPosIndex(posIndex + 1);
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
    <div className="min-h-full flex flex-col bg-[var(--surface-canvas)]">
      <DrillHeader
        title="Snapshot Memory"
        subtitle={
          started && !summary
            ? `Tier ${tier} · Position ${posIndex + 1} of ${POSITIONS_PER_RUN}`
            : 'Ring 3 · Step 3.1'
        }
        onBack={onBack}
        audioEnabled={settings.audioEnabled}
        onToggleAudio={onToggleAudio}
      />

      {summary ? (
        <SessionSummary
          drillId="snapshot-memory"
          record={summary}
          onRepeat={startSession}
          onDone={onBack}
        />
      ) : !started ? (
        <div className="max-w-xl mx-auto w-full px-4 py-6">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold m-0 text-[var(--ink-primary)]">
                Hold a frozen 4–6 piece board in memory
              </h2>
              <p className="text-sm text-[var(--ink-secondary)] mt-1 m-0">
                Practice chunking a small position (kings, pieces, attacks) before adding the cognitive load of live moving games.
              </p>
            </div>
            <TierSelector
              drillId="snapshot-memory"
              selectedTier={tier}
              srs={srs}
              onSelectTier={setTier}
            />
            <button
              type="button"
              onClick={startSession}
              className="w-full py-3 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white font-semibold text-sm cursor-pointer"
            >
              Start Tier {tier} ({POSITIONS_PER_RUN} snapshots)
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 max-w-4xl mx-auto w-full px-4 py-4 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6">
          <div className="w-full max-w-[460px]">
            {phase === 'study' && tier === 3 ? (
              <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-4">
                <div className="text-sm font-semibold text-[var(--ink-primary)]">
                  Build this position in your head (no diagram)
                </div>
                <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)]">
                  <div className="text-xs font-semibold text-[var(--ink-muted)] mb-1">White</div>
                  <div className="font-notation text-sm text-[var(--ink-primary)]">
                    {whiteList.join(', ')}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#1F2C25] text-[#EFF4F1]">
                  <div className="text-xs font-semibold text-[#9EB0A5] mb-1">Black</div>
                  <div className="font-notation text-sm">{blackList.join(', ')}</div>
                </div>
              </div>
            ) : (
              <ChessBoard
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
            )}
          </div>

          <div className="w-full max-w-[460px] lg:w-84 flex flex-col gap-3">
            <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-5 space-y-3">
              {phase === 'study' && (
                <>
                  <div className="text-sm font-bold text-[var(--ink-primary)]">
                    {tier === 3
                      ? 'Anchor the piece list mentally'
                      : `Memorize position (${studySecondsLeft}s)`}
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] m-0 leading-relaxed">
                    Chunk by relationships: note both kings, which pieces line up on files or diagonals, and any piece under attack.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setPhase('probe');
                      probeAtRef.current = Date.now();
                    }}
                    className="w-full py-2.5 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <EyeOff className="w-4 h-4" />
                    Hide & test now
                  </button>
                </>
              )}

              {phase === 'probe' && currentProbe && (
                <>
                  <div className="text-xs font-medium text-[var(--ink-muted)]">
                    Probe {probeIndex + 1} of {task.probes.length}
                  </div>
                  <p className="text-sm font-semibold text-[var(--ink-primary)] m-0">
                    {currentProbe.question}
                  </p>
                  {feedback && (
                    <div
                      className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                        feedback.ok
                          ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                          : 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                      }`}
                    >
                      {feedback.ok ? 'Correct — ' : 'Missed — '}
                      {feedback.msg}
                    </div>
                  )}
                </>
              )}

              {phase === 'reveal' && (
                <>
                  <div className="text-sm font-bold text-[var(--ink-primary)]">
                    Position verified
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] m-0">
                    Compare your mental image against the revealed board before moving to the next snapshot.
                  </p>
                  <button
                    type="button"
                    onClick={advancePosition}
                    className="w-full py-2.5 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white text-sm font-semibold cursor-pointer"
                  >
                    {posIndex + 1 >= POSITIONS_PER_RUN ? 'View summary' : 'Next snapshot'}
                  </button>
                </>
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
                  <div className="grid grid-cols-3 gap-2">
                    {PIECE_CHOICES.map((p) => (
                      <button
                        key={p}
                        type="button"
                        disabled={Boolean(feedback)}
                        onClick={() => submitAnswer(p)}
                        className="py-3 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--accent-ring-soft)] text-sm font-semibold text-[var(--ink-primary)] capitalize cursor-pointer"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                )}
                {currentProbe.answerType === 'yesno' && (
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={Boolean(feedback)}
                      onClick={() => submitAnswer('no')}
                      className="py-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel)] text-sm font-semibold text-[var(--ink-primary)] cursor-pointer"
                    >
                      No
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(feedback)}
                      onClick={() => submitAnswer('yes')}
                      className="py-3.5 rounded-xl bg-[var(--accent-ring)] text-white text-sm font-semibold cursor-pointer"
                    >
                      Yes
                    </button>
                  </div>
                )}
                <VoiceControl
                  onTranscript={handleVoice}
                  hint={
                    currentProbe.answerType === 'square'
                      ? 'Speak square (e.g. "d6")'
                      : currentProbe.answerType === 'piece'
                        ? 'Say piece name (e.g. "Rook")'
                        : 'Say "Yes" or "No"'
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
