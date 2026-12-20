import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookmarkPlus,
  ClipboardPaste,
  Copy,
  Download,
  History,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import type {
  DrillId,
  ExportBundle,
  ProgressCheckpoint,
  SessionRecord,
  SquareStat,
  StageId,
  UserSettings,
} from '../types/chess';
import {
  computeAllDrillSrs,
  computeRingMilestones,
  computeSideBalance,
  computeStreakDays,
  DRILL_ORDER,
  DRILLS,
  getDayNumber,
  getStageProgress,
  SRS_BOX_LABELS,
  STAGES,
} from '../data/curriculum';
import { SidePip } from '../components/SideSwitcher';
import { FILES, RANKS } from '../engine/chessHelpers';
import {
  clearAllData,
  decodeSyncCode,
  deleteCheckpoint,
  deleteSessionById,
  encodeSyncCode,
  exportAllData,
  getMirrorTimestamp,
  importAllData,
  loadCheckpoints,
  requestPersistentStorage,
  resetDrillProgress,
  resetSquareHeatmap,
  resetStageProgress,
  resetTodaySessions,
  restartDayOne,
  restoreCheckpoint,
  saveCheckpoint,
} from '../storage/db';

interface LogPageProps {
  sessions: SessionRecord[];
  squareStats: Record<string, SquareStat>;
  settings: UserSettings;
  onUpdateSettings: (partial: Partial<UserSettings>) => void;
  onDataChanged: () => void;
}

export function LogPage({
  sessions,
  squareStats,
  settings,
  onUpdateSettings,
  onDataChanged,
}: LogPageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [checkpoints, setCheckpoints] = useState<ProgressCheckpoint[]>(() =>
    loadCheckpoints(),
  );
  const [checkpointName, setCheckpointName] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteValue, setPasteValue] = useState('');
  const [resetDrillTarget, setResetDrillTarget] = useState<DrillId>('board-notation');
  const [resetStageTarget, setResetStageTarget] = useState<StageId>(1);

  useEffect(() => {
    void requestPersistentStorage().then(setPersisted);
  }, []);

  const mirrorTs = getMirrorTimestamp();
  const dayNumber = getDayNumber(settings.startDateIso);
  const streak = computeStreakDays(sessions);
  const sideBalance = useMemo(() => computeSideBalance(sessions), [sessions]);
  const ringMilestones = useMemo(
    () => computeRingMilestones(sessions, settings.startDateIso),
    [sessions, settings.startDateIso],
  );
  const srsDeck = useMemo(() => {
    const map = computeAllDrillSrs(sessions);
    return DRILL_ORDER.map((id) => map[id]).filter((st) => st.sessionsCount > 0);
  }, [sessions]);

  const totalMinutes = Math.round(
    sessions.reduce((acc, s) => acc + s.durationSec, 0) / 60,
  );
  const maxBlindPlies = sessions.reduce(
    (max, s) => Math.max(max, s.maxBlindPlies ?? 0),
    0,
  );

  const coordSessions = sessions.filter(
    (s) =>
      s.drillId === 'board-notation' ||
      s.drillId === 'q1-board' ||
      s.drillId === 'q1-blind' ||
      s.drillId === 'q2-board' ||
      s.drillId === 'half-blind' ||
      s.drillId === 'q3-board' ||
      s.drillId === 'q3-blind' ||
      s.drillId === 'q4-board' ||
      s.drillId === 'upper-half-blind' ||
      s.drillId === 'full-board' ||
      s.drillId === 'full-blind' ||
      s.drillId === 'coords-guided' ||
      s.drillId === 'coordinates' ||
      s.drillId === 'square-colors',
  );
  const bestSpeedSec =
    coordSessions.length > 0
      ? (Math.min(...coordSessions.map((s) => s.avgResponseMs)) / 1000).toFixed(2)
      : '—';

  const slowestSquares = useMemo(() => {
    return Object.values(squareStats)
      .filter((st) => st.attempts > 0)
      .map((st) => ({
        ...st,
        avgMs: st.totalMs / st.attempts,
        acc: st.correct / st.attempts,
      }))
      .sort((a, b) => b.avgMs * (2 - b.acc) - a.avgMs * (2 - a.acc))
      .slice(0, 6);
  }, [squareStats]);

  const handleExportJson = async () => {
    const bundle = await exportAllData();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chessring-backup-day-${dayNumber}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice('Exported JSON backup. Import this file on another device to sync progress.');
  };

  const handleCopySyncCode = async () => {
    try {
      const bundle = await exportAllData();
      const code = encodeSyncCode(bundle);
      await navigator.clipboard.writeText(code);
      setNotice(
        'Copied sync code to clipboard. Paste it on your phone or desktop under "Paste sync code" to transfer progress.',
      );
    } catch {
      setNotice('Clipboard blocked — use Export JSON instead.');
    }
  };

  const handleApplyPasteSync = async () => {
    if (!pasteValue.trim()) return;
    try {
      const bundle = decodeSyncCode(pasteValue);
      await importAllData(bundle, false);
      onDataChanged();
      setPasteValue('');
      setPasteOpen(false);
      setNotice(`Synced ${bundle.sessions.length} sessions cleanly.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Invalid sync code.');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ExportBundle;
      await importAllData(parsed, false);
      onDataChanged();
      setNotice(`Imported ${parsed.sessions.length} sessions cleanly.`);
    } catch {
      setNotice('Could not import file — ensure it is a valid ChessRing JSON backup.');
    } finally {
      e.target.value = '';
    }
  };

  const handleCopyBlogReport = async () => {
    const stageLines = STAGES.map((st, i) => {
      const m = ringMilestones[i];
      const closedNote = m?.closed ? `Closed Day ${m.dayClosed}` : `${Math.round(getStageProgress(st.id, sessions) * 100)}%`;
      return `| ${st.title} | ${closedNote} |`;
    }).join('\n');

    const md = [
      `# ChessRing 90-Day Blindfold Log (Day ${dayNumber}/90)`,
      '',
      `- **Total training time:** ${totalMinutes} minutes across ${sessions.length} sessions`,
      `- **Current streak:** ${streak} days`,
      `- **Fastest coordinate/color reflex:** ${bestSpeedSec}s avg`,
      `- **Deepest blindfold streak:** ${maxBlindPlies} plies`,
      '',
      '| Stage | Progress |',
      '|---|---|',
      stageLines,
      '',
      slowestSquares.length > 0
        ? `**Slowest squares to drill:** ${slowestSquares
            .map((s) => `${s.square} (${(s.avgMs / 1000).toFixed(2)}s, ${Math.round(s.acc * 100)}%)`)
            .join(', ')}`
        : '',
    ].join('\n');

    try {
      await navigator.clipboard.writeText(md);
      setNotice('Copied Markdown progress report for your blog post.');
    } catch {
      setNotice('Clipboard blocked — use Export JSON instead.');
    }
  };

  const handleSaveCheckpoint = async () => {
    const label = checkpointName.trim() || `Day ${dayNumber} (${sessions.length} runs)`;
    await saveCheckpoint(label);
    setCheckpoints(loadCheckpoints());
    setCheckpointName('');
    setNotice(`Saved checkpoint "${label}". You can reset and restore it anytime.`);
  };

  const handleRestoreCheckpoint = async (cp: ProgressCheckpoint) => {
    if (!window.confirm(`Restore checkpoint "${cp.name}"? This replaces current progress with that snapshot.`)) {
      return;
    }
    await restoreCheckpoint(cp.id);
    onDataChanged();
    setNotice(`Restored checkpoint "${cp.name}".`);
  };

  const handleDeleteCheckpoint = (id: string) => {
    deleteCheckpoint(id);
    setCheckpoints(loadCheckpoints());
  };

  const handleDeleteSingleRun = async (s: SessionRecord) => {
    await deleteSessionById(s.id);
    onDataChanged();
    setNotice(`Removed run for ${DRILLS[s.drillId]?.shortTitle ?? s.drillId} and recalculated SRS.`);
  };

  const handleResetToday = async () => {
    if (!window.confirm('Clear only sessions completed today so you can redo today’s ring?')) return;
    const n = await resetTodaySessions();
    onDataChanged();
    setNotice(`Cleared ${n} session${n === 1 ? '' : 's'} from today.`);
  };

  const handleResetDrill = async () => {
    const label = DRILLS[resetDrillTarget].title;
    if (!window.confirm(`Clear all runs and spaced-repetition history for "${label}"?`)) return;
    const n = await resetDrillProgress(resetDrillTarget);
    onDataChanged();
    setNotice(`Reset ${label} (${n} run${n === 1 ? '' : 's'} cleared).`);
  };

  const handleResetStage = async () => {
    const st = STAGES.find((s) => s.id === resetStageTarget);
    if (!window.confirm(`Clear all runs and unlocks for Stage ${resetStageTarget} (${st?.title})?`)) {
      return;
    }
    const n = await resetStageProgress(resetStageTarget);
    onDataChanged();
    setNotice(`Reset Stage ${resetStageTarget} (${n} run${n === 1 ? '' : 's'} cleared).`);
  };

  const handleResetHeatmap = async () => {
    if (!window.confirm('Clear all 64-square speed/accuracy heatmap stats?')) return;
    await resetSquareHeatmap();
    onDataChanged();
    setNotice('Cleared 64-square latency heatmap.');
  };

  const handleRestartDayOne = async () => {
    if (!window.confirm('Reset your 90-day Day counter back to Day 1 (keeps your sessions)?')) return;
    await restartDayOne();
    onDataChanged();
    setNotice('Reset journey start date to Day 1.');
  };

  const handleFactoryReset = async () => {
    if (
      !window.confirm(
        'Reset ALL sessions, heatmap stats, and active games to a fresh Day 1 state? (A checkpoint backup will be saved automatically first.)',
      )
    ) {
      return;
    }
    if (sessions.length > 0) {
      await saveCheckpoint(`Auto-backup before reset (${sessions.length} runs)`);
      setCheckpoints(loadCheckpoints());
    }
    await clearAllData();
    onDataChanged();
    setNotice('Reset to fresh Day 1 state. Restore your auto-backup checkpoint below anytime.');
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] m-0">
            90-Day Training Log
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] m-0 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Day {dayNumber} of 90</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 text-[var(--accent-ring)] font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              {persisted
                ? 'Durable local storage active'
                : 'IndexedDB + localStorage mirror'}
            </span>
            {mirrorTs && (
              <span className="text-xs text-[var(--ink-muted)]">
                (saved {new Date(mirrorTs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCopySyncCode}
            className="px-3 py-2 rounded-lg bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy sync code
          </button>
          <button
            type="button"
            onClick={() => setPasteOpen((v) => !v)}
            className="px-3 py-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            Paste sync code
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="px-3 py-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import
          </button>
          <button
            type="button"
            onClick={handleCopyBlogReport}
            className="px-3 py-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            Blog report
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={handleImportFile}
          />
        </div>
      </header>

      {pasteOpen && (
        <div className="bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--ink-primary)]">
              Paste sync code (CR1:...) or JSON from another device
            </span>
            <button
              type="button"
              onClick={() => setPasteOpen(false)}
              className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer bg-transparent border-0"
              aria-label="Close paste panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <textarea
            rows={3}
            value={pasteValue}
            onChange={(e) => setPasteValue(e.target.value)}
            placeholder="Paste CR1:... sync code here"
            className="w-full font-notation text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-2.5 text-[var(--ink-primary)]"
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleApplyPasteSync}
              disabled={!pasteValue.trim()}
              className="px-4 py-2 rounded-lg bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
            >
              Merge progress
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div className="rounded-xl px-4 py-3 text-xs font-medium bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]">
          {notice}
        </div>
      )}

      {/* Key metrics strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          ['Total time', `${totalMinutes} min`, `${sessions.length} sessions`],
          ['Streak', `${streak}d`, `Day ${dayNumber} / 90`],
          ['Best reflex', bestSpeedSec === '—' ? '—' : `${bestSpeedSec}s`, 'Coords & colors'],
          ['Max blind depth', `${maxBlindPlies} plies`, 'Consecutive blind'],
        ].map(([label, value, sub]) => (
          <div
            key={label}
            className="surface-card rounded-2xl p-4"
          >
            <div className="text-xs font-medium text-[var(--ink-muted)]">{label}</div>
            <div className="text-2xl font-extrabold tracking-tight text-[var(--ink-primary)] mt-0.5">
              {value}
            </div>
            <div className="text-xs text-[var(--ink-secondary)] mt-0.5">{sub}</div>
          </div>
        ))}

        <div className="surface-card rounded-2xl p-4 col-span-2 sm:col-span-1">
          <div className="text-xs font-medium text-[var(--ink-muted)] flex items-center gap-1.5">
            <SidePip side="mixed" size={9} />
            Side balance
          </div>
          <div className="text-2xl font-extrabold tracking-tight text-[var(--ink-primary)] mt-0.5 font-notation">
            {sessions.length > 0 ? `${100 - sideBalance.blackSharePct}/${sideBalance.blackSharePct}` : '—'}
          </div>
          <div className="text-xs text-[var(--ink-secondary)] mt-0.5">
            {sideBalance.white}W · {sideBalance.black}B · {sideBalance.mixed} Mix
          </div>
        </div>
      </div>

      {/* Audio & Training Preferences */}
      <section className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-base font-bold text-[var(--ink-primary)]">
          <Volume2 className="w-4 h-4 text-[var(--accent-ring)]" />
          <span>Audio & training defaults</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <label className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)] cursor-pointer">
            <span className="text-[var(--ink-primary)]">Spoken notation audio</span>
            <input
              type="checkbox"
              checked={settings.audioEnabled}
              onChange={(e) => onUpdateSettings({ audioEnabled: e.target.checked })}
              className="w-4 h-4 accent-[var(--accent-ring)]"
            />
          </label>

          <label className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)] cursor-pointer">
            <span className="text-[var(--ink-primary)]">Chimes & move sounds</span>
            <input
              type="checkbox"
              checked={settings.soundEffectsEnabled}
              onChange={(e) => onUpdateSettings({ soundEffectsEnabled: e.target.checked })}
              className="w-4 h-4 accent-[var(--accent-ring)]"
            />
          </label>

          <label className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)] cursor-pointer">
            <span className="text-[var(--ink-primary)]">Show board edge coordinates</span>
            <input
              type="checkbox"
              checked={settings.showCoordinates}
              onChange={(e) => onUpdateSettings({ showCoordinates: e.target.checked })}
              className="w-4 h-4 accent-[var(--accent-ring)]"
            />
          </label>

          <div className="flex items-center justify-between gap-3 py-2 border-b border-[var(--border-subtle)]">
            <div>
              <div className="text-[var(--ink-primary)]">
                Audio volume ({Math.round((settings.audioVolume ?? 1.6) * 100)}%)
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                Boost up to 250% for mobile speakers
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0.2}
                max={2.5}
                step={0.1}
                value={settings.audioVolume ?? 1.6}
                onChange={(e) => onUpdateSettings({ audioVolume: Number(e.target.value) })}
                className="w-24 accent-[var(--accent-ring)]"
              />
              <button
                type="button"
                onClick={() => void soundEngine.speakSquare('e4', settings.speechRate)}
                className="px-2.5 py-1 rounded-md text-xs font-medium bg-[var(--surface-subtle)] hover:bg-[#DCE6DF] text-[var(--ink-primary)] cursor-pointer"
              >
                Test
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 py-2 border-b border-[var(--border-subtle)]">
            <div>
              <div className="text-[var(--ink-primary)]">
                Speech pace ({settings.speechRate.toFixed(2)}×)
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                {settings.speechRate <= 0.85
                  ? 'Slow'
                  : settings.speechRate >= 1.12
                    ? 'Brisk'
                    : 'Calm natural'}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0.75}
                max={1.2}
                step={0.05}
                value={settings.speechRate}
                onChange={(e) => onUpdateSettings({ speechRate: Number(e.target.value) })}
                className="w-24 accent-[var(--accent-ring)]"
              />
              <button
                type="button"
                onClick={() => void soundEngine.speakSan('Nxf7+', settings.speechRate)}
                className="px-2.5 py-1 rounded-md text-xs font-medium bg-[var(--surface-subtle)] hover:bg-[#DCE6DF] text-[var(--ink-primary)] cursor-pointer"
              >
                Test
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Stage Milestones Timeline */}
      <section className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-base font-bold text-[var(--ink-primary)]">
          <Award className="w-4 h-4 text-[var(--accent-ring)]" />
          <span>6-Stage milestones (for your 90-day blog log)</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {ringMilestones.map((m) => (
            <div
              key={m.stage}
              className={`rounded-xl p-3 border text-xs ${
                m.closed
                  ? 'bg-[var(--accent-ring-soft)] border-[var(--accent-ring)]'
                  : 'bg-[var(--surface-canvas)] border-[var(--border-subtle)]'
              }`}
            >
              <div className="font-semibold text-[var(--ink-primary)]">Stage {m.stage}</div>
              <div className="text-[var(--ink-secondary)] mt-0.5 truncate">{m.ringName}</div>
              <div className="mt-1.5 font-semibold text-[11px] text-[var(--accent-ring)]">
                {m.closed ? `Done Day ${m.dayClosed}` : 'In progress'}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 64-Square Adaptive Latency Heatmap */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-5 space-y-3">
          <div>
            <h2 className="text-base font-bold text-[var(--ink-primary)] m-0">
              64-Square Speed & Accuracy Heatmap
            </h2>
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5 m-0">
              Green = fast (&lt;1.3s &amp; 90%+). Amber = steady. Red = slow or error-prone (drilled more often).
            </p>
          </div>

          <div className="grid grid-cols-8 gap-1 max-w-[360px] mx-auto pt-1">
            {[...RANKS].reverse().map((r) =>
              FILES.map((f) => {
                const sq = `${f}${r}`;
                const st = squareStats[sq];
                let bg = '#E9EEE9';
                let color = '#6F8077';
                if (st && st.attempts > 0) {
                  const acc = st.correct / st.attempts;
                  const avg = st.totalMs / st.attempts;
                  if (acc >= 0.9 && avg <= 1350) {
                    bg = '#1F6F50';
                    color = '#FFFFFF';
                  } else if (acc >= 0.75 && avg <= 2200) {
                    bg = '#D99B38';
                    color = '#141C18';
                  } else {
                    bg = '#B83A2D';
                    color = '#FFFFFF';
                  }
                }
                return (
                  <div
                    key={sq}
                    title={
                      st && st.attempts > 0
                        ? `${sq}: ${(st.totalMs / st.attempts / 1000).toFixed(2)}s avg, ${Math.round((st.correct / st.attempts) * 100)}% (${st.attempts} tries)`
                        : `${sq}: not practiced yet`
                    }
                    className="aspect-square rounded-md flex items-center justify-center font-notation text-[11px] font-semibold"
                    style={{ backgroundColor: bg, color }}
                  >
                    {sq}
                  </div>
                );
              }),
            )}
          </div>
        </div>

        {/* Weakest squares & Recent sessions */}
        <div className="space-y-4">
          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-bold text-[var(--ink-primary)] m-0">
              Squares needing focus
            </h2>
            {slowestSquares.length === 0 ? (
              <p className="text-xs text-[var(--ink-secondary)] m-0">
                Complete a Coordinate Reflex or Square Colors drill to populate your adaptive weak-spot queue.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {slowestSquares.map((s) => (
                  <div
                    key={s.square}
                    className="rounded-lg bg-[var(--surface-subtle)] px-3 py-2 flex items-center justify-between"
                  >
                    <span className="font-notation font-bold text-sm text-[var(--ink-primary)]">
                      {s.square}
                    </span>
                    <span className="text-xs text-[var(--ink-secondary)]">
                      {(s.avgMs / 1000).toFixed(1)}s · {Math.round(s.acc * 100)}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-bold text-[var(--ink-primary)] m-0">
              Recent sessions
            </h2>
            {sessions.length === 0 ? (
              <p className="text-xs text-[var(--ink-secondary)] m-0">
                No sessions logged yet. Start Step 1 on the Path tab to record Day 1.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] max-h-72 overflow-y-auto">
                {sessions.slice(0, 15).map((s) => (
                  <div key={s.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--ink-primary)] truncate">
                        {DRILLS[s.drillId]?.title ?? s.drillId}
                      </div>
                      <div className="text-[var(--ink-muted)]">
                        {new Date(s.completedAt).toLocaleDateString()} · {s.durationSec}s
                        {s.peeksUsed !== undefined ? ` · ${s.peeksUsed} peeks` : ''}
                        {s.maxBlindPlies ? ` · ${s.maxBlindPlies}p blind` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="text-right">
                        <div className="font-semibold text-[var(--ink-primary)]">
                          {Math.round(s.accuracy * 100)}%
                        </div>
                        <div className="text-[var(--ink-muted)]">
                          {(s.avgResponseMs / 1000).toFixed(2)}s
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteSingleRun(s)}
                        title="Delete this run"
                        aria-label={`Delete ${DRILLS[s.drillId]?.shortTitle ?? s.drillId} run`}
                        className="p-1.5 rounded-md text-[var(--ink-muted)] hover:text-[var(--accent-coral)] hover:bg-[var(--accent-coral-soft)] cursor-pointer bg-transparent border-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Spaced Repetition Deck */}
      <section className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-5 space-y-3">
        <div>
          <h2 className="text-base font-bold text-[var(--ink-primary)] m-0">
            Spaced repetition retention deck
          </h2>
          <p className="text-xs text-[var(--ink-secondary)] mt-0.5 m-0">
            Mastered skills advance through 1d → 3d → 7d → 14d → 30d intervals; lapses shorten the interval automatically.
          </p>
        </div>

        {srsDeck.length === 0 ? (
          <p className="text-xs text-[var(--ink-secondary)] m-0">
            Finish Step 1 on the Path tab to start building your spaced-repetition deck.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {srsDeck.map((st) => (
              <div
                key={st.drillId}
                className="py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--ink-primary)]">
                    {DRILLS[st.drillId].title}
                  </div>
                  <div className="text-[var(--ink-muted)]">
                    {st.sessionsCount} {st.sessionsCount === 1 ? 'run' : 'runs'} · Best{' '}
                    {st.bestAccuracy !== null ? `${Math.round(st.bestAccuracy * 100)}%` : '—'}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span
                    className={`inline-block font-semibold px-2 py-0.5 rounded-full ${
                      st.dueNow
                        ? 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                        : st.box >= 1
                          ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                          : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    {SRS_BOX_LABELS[st.box]}
                  </span>
                  <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                    {st.box === 0
                      ? 'Building mastery'
                      : st.dueNow
                        ? 'Due now'
                        : `Next review in ${st.daysUntilDue}d`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Checkpoints & Granular Reset / Redo Controls */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Local Checkpoints */}
        <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-5 space-y-3.5">
          <div>
            <h2 className="text-base font-bold text-[var(--ink-primary)] m-0 flex items-center gap-2">
              <History className="w-4 h-4 text-[var(--accent-ring)]" />
              Local checkpoints
            </h2>
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5 m-0">
              Save a snapshot before testing or resetting so you can jump back to your real progress with one tap.
            </p>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={checkpointName}
              onChange={(e) => setCheckpointName(e.target.value)}
              placeholder={`Day ${dayNumber} snapshot`}
              className="flex-1 text-xs px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--ink-primary)]"
            />
            <button
              type="button"
              onClick={() => void handleSaveCheckpoint()}
              className="px-3.5 py-2 rounded-lg bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Save
            </button>
          </div>

          {checkpoints.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)] m-0">
              No checkpoints yet. Full resets also auto-save a checkpoint before clearing.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {checkpoints.map((cp) => (
                <div
                  key={cp.id}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--ink-primary)] truncate">
                      {cp.name}
                    </div>
                    <div className="text-[var(--ink-muted)]">
                      {new Date(cp.createdAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      · {cp.sessionsCount} runs
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleRestoreCheckpoint(cp)}
                      className="px-2.5 py-1 rounded-md bg-[var(--surface-subtle)] hover:bg-[var(--accent-ring)] hover:text-white text-[var(--ink-primary)] font-medium cursor-pointer"
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCheckpoint(cp.id)}
                      aria-label={`Delete checkpoint ${cp.name}`}
                      className="p-1 text-[var(--ink-muted)] hover:text-[var(--accent-coral)] cursor-pointer bg-transparent border-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Granular Reset & Redo */}
        <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-5 space-y-3.5">
          <div>
            <h2 className="text-base font-bold text-[var(--ink-primary)] m-0 flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-[var(--accent-amber)]" />
              Reset & redo controls
            </h2>
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5 m-0">
              Reset a single day, drill, or stage to redo it cleanly without wiping everything else.
            </p>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center gap-2">
              <select
                value={resetDrillTarget}
                onChange={(e) => setResetDrillTarget(e.target.value as DrillId)}
                className="flex-1 px-2.5 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--ink-primary)]"
              >
                {DRILL_ORDER.map((id) => (
                  <option key={id} value={id}>
                    {DRILLS[id].order}. {DRILLS[id].title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleResetDrill()}
                className="px-3 py-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] font-semibold text-[var(--ink-primary)] cursor-pointer shrink-0"
              >
                Reset drill
              </button>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={resetStageTarget}
                onChange={(e) => setResetStageTarget(Number(e.target.value) as StageId)}
                className="flex-1 px-2.5 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--ink-primary)]"
              >
                {STAGES.map((st) => (
                  <option key={st.id} value={st.id}>
                    Stage {st.id}: {st.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleResetStage()}
                className="px-3 py-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] font-semibold text-[var(--ink-primary)] cursor-pointer shrink-0"
              >
                Reset stage
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleResetToday()}
                className="py-2 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] font-medium text-[var(--ink-primary)] cursor-pointer"
              >
                Reset today
              </button>
              <button
                type="button"
                onClick={() => void handleResetHeatmap()}
                className="py-2 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] font-medium text-[var(--ink-primary)] cursor-pointer"
              >
                Reset heatmap
              </button>
              <button
                type="button"
                onClick={() => void handleRestartDayOne()}
                className="py-2 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] font-medium text-[var(--ink-primary)] cursor-pointer"
              >
                Restart Day 1
              </button>
            </div>

            <div className="pt-2 border-t border-[var(--border-subtle)] flex justify-end">
              <button
                type="button"
                onClick={() => void handleFactoryReset()}
                className="text-xs font-semibold text-[var(--accent-coral)] hover:underline inline-flex items-center gap-1.5 cursor-pointer bg-transparent border-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Full reset (auto-saves checkpoint first)
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
