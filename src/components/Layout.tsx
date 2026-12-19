import { Compass, Layers, Swords, BarChart3 } from 'lucide-react';
import type { NavTab, StageId } from '../types/chess';

interface LayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  activeStage: StageId;
  dayNumber: number;
  streakDays: number;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Compass }> = [
  { id: 'today', label: 'Today', icon: Compass },
  { id: 'stages', label: 'Stages', icon: Layers },
  { id: 'play', label: 'Play', icon: Swords },
  { id: 'log', label: '90-Day Log', icon: BarChart3 },
];

const ICON_SRC = `${import.meta.env.BASE_URL}icon.svg`;

export function Layout({
  activeTab,
  onSelectTab,
  activeStage,
  dayNumber,
  streakDays,
  children,
}: LayoutProps) {
  return (
    <div className="min-h-full flex flex-col lg:flex-row bg-[var(--surface-canvas)]">
      {/* Desktop Left Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 bg-[var(--surface-panel)] border-r border-[var(--border-subtle)] px-4 py-6 sticky top-0 h-screen">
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

        <div className="mt-auto pt-6 border-t border-[var(--border-subtle)] px-2 text-xs text-[var(--ink-secondary)] space-y-1.5">
          <div className="flex justify-between">
            <span className="text-[var(--ink-muted)]">Progress</span>
            <span className="font-medium text-[var(--ink-primary)]">Day {dayNumber} / 90</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--ink-muted)]">Current stage</span>
            <span className="font-medium text-[var(--ink-primary)]">Stage {activeStage} of 6</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--ink-muted)]">Streak</span>
            <span className="font-medium text-[var(--ink-primary)]">{streakDays}d</span>
          </div>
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
        <span className="text-xs font-medium text-[var(--ink-secondary)]">
          Day {dayNumber} / 90
        </span>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1040px] mx-auto px-4 sm:px-6 lg:px-10 py-6 pb-24 lg:pb-12">
        {children}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 bg-[var(--surface-panel)] border-t border-[var(--border-subtle)] grid grid-cols-4 pt-1.5 pb-safe z-30"
      >
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              className={`flex flex-col items-center justify-center py-1.5 gap-1 text-[11px] font-medium cursor-pointer ${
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
