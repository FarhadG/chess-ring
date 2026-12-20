import { BarChart3, Compass, Volume2, VolumeX } from 'lucide-react';
import type { NavTab, StageId } from '../types/chess';

interface LayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  activeStage: StageId;
  completedSteps: number;
  totalSteps: number;
  dayNumber: number;
  streakDays: number;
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
  audioEnabled,
  onToggleAudio,
  children,
}: LayoutProps) {
  return (
    <div className="min-h-full flex flex-col lg:flex-row bg-[var(--surface-canvas)]">
      {/* Desktop Left Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 xl:w-64 lg:shrink-0 bg-[var(--surface-panel)] border-r border-[var(--border-subtle)] px-4 py-6 sticky top-0 h-screen">
        <div className="flex items-center gap-2.5 px-2 mb-8">
          <img src={ICON_SRC} alt="" className="w-8 h-8 rounded-lg" />
          <div>
            <div className="font-bold text-base tracking-tight text-[var(--ink-primary)] leading-none">
              ChessRing
            </div>
            <div className="text-xs text-[var(--ink-muted)] mt-1">
              Blindfold Track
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
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-left transition-colors cursor-pointer ${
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

        <div className="mt-auto pt-5 border-t border-[var(--border-subtle)] px-2 text-xs text-[var(--ink-secondary)] space-y-2">
          <div className="flex justify-between">
            <span className="text-[var(--ink-muted)]">Progress</span>
            <span className="font-medium text-[var(--ink-primary)]">
              {completedSteps} / {totalSteps} steps
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--ink-muted)]">Current stage</span>
            <span className="font-medium text-[var(--ink-primary)]">Stage {activeStage} of 6</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--ink-muted)]">Journey</span>
            <span className="font-medium text-[var(--ink-primary)]">
              Day {dayNumber} / 90 · {streakDays}d
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleAudio}
            className="w-full mt-2 flex items-center justify-between px-2.5 py-2 rounded-lg bg-[var(--surface-subtle)] hover:bg-[#DCE6DF] text-xs font-medium text-[var(--ink-primary)] cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              {audioEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-[var(--accent-ring)]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
              )}
              Voice audio
            </span>
            <span className="text-[11px] text-[var(--ink-muted)]">
              {audioEnabled ? 'On' : 'Muted'}
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Brand Bar */}
      <header className="lg:hidden flex items-center justify-between px-4 py-3 bg-[var(--surface-panel)] border-b border-[var(--border-subtle)] sticky top-0 z-20">
        <div className="flex items-center gap-2">
          <img src={ICON_SRC} alt="" className="w-7 h-7 rounded-md" />
          <span className="font-bold text-base tracking-tight text-[var(--ink-primary)]">
            ChessRing
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">
            {completedSteps}/{totalSteps} · Day {dayNumber}
          </span>
          <button
            type="button"
            onClick={onToggleAudio}
            aria-label={audioEnabled ? 'Mute voice audio' : 'Unmute voice audio'}
            className="p-1.5 rounded-lg bg-[var(--surface-subtle)] text-[var(--ink-primary)] cursor-pointer"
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
      <main className="flex-1 w-full max-w-[960px] xl:max-w-[1040px] mx-auto px-4 sm:px-6 lg:px-10 py-6 pb-24 lg:pb-12">
        {children}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 bg-[var(--surface-panel)] border-t border-[var(--border-subtle)] grid grid-cols-2 pt-1.5 pb-safe z-30"
      >
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              className={`flex flex-col items-center justify-center py-1.5 gap-1 text-xs font-medium cursor-pointer ${
                active ? 'text-[var(--accent-ring)]' : 'text-[var(--ink-muted)]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
