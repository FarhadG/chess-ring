import { ArrowLeft, Volume2, VolumeX, EyeOff, Eye } from 'lucide-react';

interface DrillHeaderProps {
  title: string;
  subtitle?: string;
  /** Optional 0..1 drill completion ratio displayed as a hairline progress bar at the bottom edge. */
  progress?: number;
  onBack: () => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  eyesClosedMode?: boolean;
  onToggleEyesClosed?: () => void;
  rightSlot?: React.ReactNode;
  darkSurface?: boolean;
}

export function DrillHeader({
  title,
  subtitle,
  progress,
  onBack,
  audioEnabled,
  onToggleAudio,
  eyesClosedMode,
  onToggleEyesClosed,
  rightSlot,
  darkSurface = false,
}: DrillHeaderProps) {
  const clampedProgress =
    progress !== undefined ? Math.max(0, Math.min(1, progress)) : undefined;

  return (
    <header
      className={`relative shrink-0 flex items-center justify-between gap-2 px-3 sm:px-5 py-1.5 border-b ${
        darkSurface
          ? 'bg-[#18211C] border-[#293830] text-[#F2F5F2]'
          : 'bg-[var(--surface-panel)]/95 backdrop-blur-sm border-[var(--border-subtle)] text-[var(--ink-primary)]'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to path"
          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
            darkSurface
              ? 'bg-[#23322A] hover:bg-[#2C3F35] text-[#EFF4F1]'
              : 'bg-[var(--surface-subtle)] hover:bg-[var(--surface-well)] text-[var(--ink-primary)]'
          }`}
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="min-w-0">
          <h1 className="text-sm sm:text-[15px] font-bold tracking-[-0.015em] truncate m-0 leading-tight">
            {title}
          </h1>
          {subtitle && (
            <p
              className={`text-[11px] truncate m-0 leading-tight mt-0.5 ${
                darkSurface ? 'text-[#9EB0A5]' : 'text-[var(--ink-secondary)]'
              }`}
            >
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {rightSlot}
        {onToggleEyesClosed && (
          <button
            type="button"
            onClick={onToggleEyesClosed}
            title={eyesClosedMode ? 'Exit eyes-closed mode' : 'Eyes-closed audio mode'}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer border ${
              eyesClosedMode
                ? 'bg-[var(--accent-ring)] text-white border-[var(--accent-ring)]'
                : darkSurface
                  ? 'border-[#33483E] bg-[#22312A] text-[#D7E2DC] hover:bg-[#2B3E35]'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--ink-primary)] hover:bg-[var(--surface-well)]'
            }`}
          >
            {eyesClosedMode ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{eyesClosedMode ? 'Visual' : 'Eyes closed'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onToggleAudio}
          aria-label={audioEnabled ? 'Mute audio' : 'Enable audio'}
          className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            darkSurface
              ? 'bg-[#23322A] hover:bg-[#2C3F35]'
              : 'bg-[var(--surface-subtle)] hover:bg-[var(--surface-well)]'
          }`}
        >
          {audioEnabled ? (
            <Volume2 className="w-4 h-4 text-[var(--accent-ring)]" />
          ) : (
            <VolumeX className="w-4 h-4 opacity-50" />
          )}
        </button>
      </div>

      {/* Zero-shift hairline progress bar flush along header bottom edge */}
      {clampedProgress !== undefined && (
        <div
          aria-hidden="true"
          className="absolute bottom-0 inset-x-0 h-[2.5px] bg-transparent pointer-events-none"
        >
          <div
            className="h-full bg-[var(--accent-ring)] transition-[width] duration-300 ease-out"
            style={{ width: `${Math.round(clampedProgress * 100)}%` }}
          />
        </div>
      )}
    </header>
  );
}
