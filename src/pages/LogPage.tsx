import { useMemo, useRef, useState } from 'react';
import { Copy, Download, Trash2, Upload } from 'lucide-react';
import type { ExportBundle, SessionRecord, SquareStat, UserSettings } from '../types/chess';
import {
  computeAllDrillSrs,
  computeStreakDays,
  DRILL_ORDER,
  DRILLS,
  getDayNumber,
  getStageProgress,
  SRS_BOX_LABELS,
  STAGES,
} from '../data/curriculum';
import { FILES, RANKS } from '../engine/chessHelpers';
import { clearAllData, exportAllData, importAllData } from '../storage/db';

interface LogPageProps {
  sessions: SessionRecord[];
  squareStats: Record<string, SquareStat>;
  settings: UserSettings;
  onDataChanged: () => void;
}

export function LogPage({
  sessions,
  squareStats,
  settings,
  onDataChanged,
}: LogPageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const dayNumber = getDayNumber(settings.startDateIso);
  const streak = computeStreakDays(sessions);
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
    (s) => s.drillId === 'coordinates' || s.drillId === 'square-colors',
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

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ExportBundle;
      await importAllData(parsed);
      onDataChanged();
      setNotice(`Imported ${parsed.sessions.length} sessions cleanly.`);
    } catch {
      setNotice('Could not import file — ensure it is a valid ChessRing JSON backup.');
    } finally {
      e.target.value = '';
    }
  };

  const handleCopyBlogReport = async () => {
    const stageLines = STAGES.map(
      (st) =>
        `| Stage ${st.id}: ${st.title} | ${Math.round(getStageProgress(st.id, sessions) * 100)}% |`,
    ).join('\n');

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

  const handleReset = async () => {
    if (!window.confirm('Clear all local ChessRing sessions and square stats?')) return;
    await clearAllData();
    onDataChanged();
    setNotice('Local training data cleared.');
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] m-0">
            90-Day Training Log
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] m-0">
            Day {dayNumber} of 90 · Stored locally in IndexedDB. Export anytime for cross-device sync or your blog post.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCopyBlogReport}
            className="px-3 py-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy blog report
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="px-3 py-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import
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

      {notice && (
        <div className="rounded-xl px-4 py-3 text-xs font-medium bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]">
          {notice}
        </div>
      )}

      {/* Key metrics strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ['Total time', `${totalMinutes} min`, `${sessions.length} sessions`],
          ['Streak', `${streak}d`, `Day ${dayNumber} / 90`],
          ['Best reflex', bestSpeedSec === '—' ? '—' : `${bestSpeedSec}s`, 'Coords & colors'],
          ['Max blind depth', `${maxBlindPlies} plies`, 'Consecutive blind'],
        ].map(([label, value, sub]) => (
          <div
            key={label}
            className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-xl p-4"
          >
            <div className="text-xs text-[var(--ink-muted)]">{label}</div>
            <div className="text-2xl font-bold text-[var(--ink-primary)] mt-0.5">{value}</div>
            <div className="text-xs text-[var(--ink-secondary)] mt-0.5">{sub}</div>
          </div>
        ))}
      </div>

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
                No sessions logged yet. Start Today’s progressive ring to record Day 1.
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
                    <div className="text-right shrink-0">
                      <div className="font-semibold text-[var(--ink-primary)]">
                        {Math.round(s.accuracy * 100)}%
                      </div>
                      <div className="text-[var(--ink-muted)]">
                        {(s.avgResponseMs / 1000).toFixed(2)}s
                      </div>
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
            Finish your first Coordinate Reflex run to start building your spaced-repetition deck.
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

      <div className="pt-4 border-t border-[var(--border-subtle)] flex justify-end">
        <button
          type="button"
          onClick={handleReset}
          className="text-xs text-[var(--ink-muted)] hover:text-[var(--accent-coral)] inline-flex items-center gap-1.5 cursor-pointer bg-transparent border-0"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Reset local progress
        </button>
      </div>
    </div>
  );
}
