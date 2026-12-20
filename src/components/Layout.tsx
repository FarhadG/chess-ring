import { BarChart3, Compass, Volume2, VolumeX } from 'lucide-react';
import type { NavTab, StageId } from '../types/chess';
import { SidePip } from './SideSwitcher';

interface LayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  activeStage: StageId;
  completedSteps: number;
  totalSteps: number;
  dayNumber: number;
  streakDays: number;
  sessionsCount: number;
  blackSharePct: number;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Compass }> = [
  { id: 'path', label: 'Path', icon: Compass },
  { id: 'log', label: 'Log', icon: BarChart3 },
];

const ICON_SRC = `${import.meta.env.BASE_URL}icon.svg`;

export function Layout({
  activeTab,
  onSelectTab,
  activeStage,
  completedSteps,
  totalSteps,
  dayNumber,
  streakDays,
  sessionsCount,
  blackSharePct,
  audioEnabled,
  onToggleAudio,
  children,
}: LayoutProps) {
  const pct = Math.round((completedSteps / Math.max(1, totalSteps)) * 100);

  return (
    <div className="min-h-full flex flex-col lg:flex-row bg-[var(--surface-canvas)]">
      {/* Desktop Left Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 xl:w-64 lg:shrink-0 bg-[var(--surface-panel)] border-r border-[var(--border-subtle)] px-4 py-6 sticky top-0 h-screen">
        <div className="flex items-center gap-3 px-2 mb-7">
          <img src={ICON_SRC} alt="" className="w-9 h-9 rounded-xl shadow-xs" />
          <div>
            <div className="font-extrabold text-base tracking-[-0.02em] text-[var(--ink-primary)] leading-none">
              ChessRing
            </div>
            <div className="text-xs text-[var(--ink-muted)] mt-1">
              90-day blindfold track
            </div>
          </div>
        </div>

        <nav className="flex flex-col gap-1" aria-label="Primary navigation">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto pt-5 border-t border-[var(--border-subtle)] space-y-3">
          <div className="rounded-2xl bg-[var(--surface-subtle)] p-3.5 space-y-2.5 text-xs">
            <div className="flex items-baseline justify-between">
              <span className="font-semibold text-[var(--ink-primary)]">
                Stage {activeStage} of 6
              </span>
              <span className="font-notation font-semibold text-[var(--accent-ring)]">
                {completedSteps}/{totalSteps}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[var(--surface-well)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--accent-ring)] transition-[width] duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[var(--ink-secondary)] pt-0.5">
              <span>Day {dayNumber} of 90</span>
              <span>{streakDays}d streak</span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-[var(--ink-secondary)] pt-1 border-t border-[var(--border-subtle)]">
              <span className="inline-flex items-center gap-1.5">
                <SidePip side="mixed" size={9} />
                Side balance
              </span>
              <span className="font-notation font-semibold text-[var(--ink-primary)]">
                {sessionsCount > 0 ? `${100 - blackSharePct}% W / ${blackSharePct}% B` : '—'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleAudio}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[var(--surface-subtle)] hover:bg-[var(--surface-well)] text-xs font-semibold text-[var(--ink-primary)] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              {audioEnabled ? (
                <Volume2 className="w-4 h-4 text-[var(--accent-ring)]" />
              ) : (
                <VolumeX className="w-4 h-4 text-[var(--ink-muted)]" />
              )}
              Voice audio
            </span>
            <span className="text-[11px] font-medium text-[var(--ink-muted)]">
              {audioEnabled ? 'On' : 'Muted'}
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Brand Bar */}
      <header className="lg:hidden flex items-center justify-between px-4 py-2.5 bg-[var(--surface-panel)]/92 backdrop-blur-md border-b border-[var(--border-subtle)] sticky top-0 z-20">
        <div className="flex items-center gap-2.5">
          <img src={ICON_SRC} alt="" className="w-7 h-7 rounded-lg shadow-xs" />
          <span className="font-extrabold text-base tracking-[-0.02em] text-[var(--ink-primary)]">
            ChessRing
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] text-[var(--ink-secondary)]">
            {completedSteps}/{totalSteps} steps · Day {dayNumber}
          </span>
          <button
            type="button"
            onClick={onToggleAudio}
            aria-label={audioEnabled ? 'Mute voice audio' : 'Unmute voice audio'}
            className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--surface-subtle)] text-[var(--ink-primary)] cursor-pointer"
          >
            {audioEnabled ? (
              <Volume2 className="w-4 h-4 text-[var(--accent-ring)]" />
            ) : (
              <VolumeX className="w-4 h-4 text-[var(--ink-muted)]" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[960px] xl:max-w-[1040px] mx-auto px-4 sm:px-6 lg:px-10 py-5 sm:py-6 pb-24 lg:pb-12">
        {children}
      </main>

      {/* Mobile Bottom Frosted Tab Dock */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 bg-[var(--surface-panel)]/94 backdrop-blur-md border-t border-[var(--border-subtle)] px-6 pt-1.5 pb-safe z-30"
      >
        <div className="grid grid-cols-2 gap-3 max-w-sm mx-auto">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                className={`flex flex-col items-center justify-center py-1.5 rounded-2xl gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-ring-soft)] text-[var(--accent-ring)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
