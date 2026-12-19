import { BookOpen, EyeOff, Grid2X2, Swords, Volume2 } from 'lucide-react';
import type { ActiveGameSnapshot, DrillId, UserSettings } from '../types/chess';
import { DRILLS } from '../data/curriculum';
import { soundEngine } from '../audio/soundEngine';

interface PlayPageProps {
  settings: UserSettings;
  activeGame: ActiveGameSnapshot | null;
  onResumeGame: () => void;
  onDiscardGame: () => void;
  onUpdateSettings: (partial: Partial<UserSettings>) => void;
  onStartDrill: (drillId: DrillId) => void;
}

export function PlayPage({
  settings,
  activeGame,
  onResumeGame,
  onDiscardGame,
  onUpdateSettings,
  onStartDrill,
}: PlayPageProps) {
  const modes: Array<{
    id: DrillId;
    title: string;
    subtitle: string;
    icon: typeof Swords;
    cta: string;
  }> = [
    {
      id: 'blindfold-game',
      title: 'Rung 4: Pure Blindfold Game (0 Peeks)',
      subtitle:
        'Full game vs offline Stockfish (700–1800 Elo), Blank board, keypad or voice, plus Post-Game Drift Report.',
      icon: EyeOff,
      cta: 'Play pure blind',
    },
    {
      id: 'blindfold-rung-1',
      title: 'Rung 1: Auto-Reveal Training Wheels',
      subtitle:
        'Blank board vs 500 Elo Stockfish that flashes automatically every 4 moves so your mental model never collapses.',
      icon: EyeOff,
      cta: 'Start Rung 1',
    },
    {
      id: 'opening-sprint',
      title: 'Ring 3: Opening Sprints (6 / 8 / 10 Moves)',
      subtitle:
        'Play only the opening moves from startpos in Colored Tokens, Fade-Out, or Blank board before verifying.',
      icon: Grid2X2,
      cta: 'Start sprint',
    },
    {
      id: 'mini-game',
      title: 'Ring 3: Reduced-Piece Mini-Endgames',
      subtitle:
        'Practice 3 to 10 piece endgames (K+R, K+Q, rook endgames, minor skirmishes) stepping from tokens to blank.',
      icon: Swords,
      cta: 'Start mini-game',
    },
    {
      id: 'master-miniatures',
      title: 'Ring 5: Classical Miniatures & Audio Replay',
      subtitle:
        'Follow famous forcing games with fading move sheets (Full → Last 2 → Audio-only) and active checks.',
      icon: BookOpen,
      cta: 'Follow a game',
    },
  ];

  return (
    <div className="space-y-8">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] m-0">
          Play & Game Simulation
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] m-0 max-w-2xl">
          Every play mode runs locally in your browser with Stockfish WASM and pre-recorded notation audio, so you can play offline on commutes.
        </p>
      </header>

      {activeGame && (
        <div className="bg-[var(--accent-amber-soft)] border border-[#E5CFA6] rounded-2xl px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-[var(--ink-primary)]">
              Unfinished {DRILLS[activeGame.mode].shortTitle} saved
            </div>
            <div className="text-xs text-[var(--ink-secondary)] mt-0.5">
              {activeGame.history.length} plies played · {activeGame.visibility} · {activeGame.botElo} Elo
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDiscardGame}
              className="px-3 py-1.5 rounded-lg border border-[#D4BC91] text-xs font-medium text-[var(--ink-secondary)] cursor-pointer bg-transparent"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={onResumeGame}
              className="px-3.5 py-1.5 rounded-lg bg-[var(--accent-amber)] text-white text-xs font-semibold cursor-pointer"
            >
              Resume
            </button>
          </div>
        </div>
      )}

      <div className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
        {modes.map(({ id, title, subtitle, icon: Icon, cta }) => (
          <div
            key={id}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5"
          >
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="p-2.5 rounded-xl bg-[var(--accent-ring-soft)] text-[var(--accent-ring)] shrink-0">
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[var(--ink-primary)] m-0">
                  {title}
                </h2>
                <p className="text-xs text-[var(--ink-secondary)] mt-1 m-0 leading-relaxed max-w-xl">
                  {subtitle}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onStartDrill(id)}
              className="shrink-0 self-start sm:self-center px-4 py-2.5 rounded-xl bg-[var(--accent-ring)] hover:bg-[var(--accent-ring-hover)] text-white text-xs font-semibold cursor-pointer"
            >
              {cta}
            </button>
          </div>
        ))}
      </div>

      {/* Quick Audio & Preferences */}
      <section className="bg-[var(--surface-panel)] border border-[var(--border-subtle)] rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]">
          <Volume2 className="w-4 h-4 text-[var(--accent-ring)]" />
          Training defaults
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
    </div>
  );
}
