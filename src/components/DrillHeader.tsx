import { ArrowLeft, Volume2, VolumeX, EyeOff, Eye } from 'lucide-react';

interface DrillHeaderProps {
  title: string;
  subtitle?: string;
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
  onBack,
  audioEnabled,
  onToggleAudio,
  eyesClosedMode,
  onToggleEyesClosed,
  rightSlot,
  darkSurface = false,
}: DrillHeaderProps) {
  return (
    <header
      className={`shrink-0 flex items-center justify-between gap-2 px-3 sm:px-4 py-1.5 border-b ${
        darkSurface
          ? 'bg-[#18221D] border-[#2B3B33] text-[#F1F5F2]'
          : 'bg-[var(--surface-panel)] border-[var(--border-subtle)] text-[var(--ink-primary)]'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className={`p-1.5 -ml-1 rounded-lg cursor-pointer ${
            darkSurface ? 'hover:bg-[#25362E]' : 'hover:bg-[var(--surface-subtle)]'
          }`}
        >
          <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-sm sm:text-base font-semibold truncate m-0 leading-tight">{title}</h1>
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

      <div className="flex items-center gap-1 shrink-0">
        {rightSlot}
        {onToggleEyesClosed && (
          <button
            type="button"
            onClick={onToggleEyesClosed}
            title={eyesClosedMode ? 'Exit eyes-closed mode' : 'Eyes-closed audio mode'}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium cursor-pointer border ${
              eyesClosedMode
                ? 'bg-[var(--accent-ring)] text-white border-[var(--accent-ring)]'
                : darkSurface
                  ? 'border-[#33483E] text-[#D7E2DC] hover:bg-[#25362E]'
                  : 'border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]'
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
          className={`p-1.5 rounded-lg cursor-pointer ${
            darkSurface ? 'hover:bg-[#25362E]' : 'hover:bg-[var(--surface-subtle)]'
          }`}
        >
          {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 opacity-50" />}
        </button>
      </div>
    </header>
  );
}
