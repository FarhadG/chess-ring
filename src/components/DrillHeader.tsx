import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Volume2, VolumeX, EyeOff, Eye } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';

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

  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  const [volume, setVolume] = useState(() => soundEngine.getVolume());
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => soundEngine.subscribeVolume(setVolume), []);

  useEffect(() => {
    if (!audioMenuOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setAudioMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAudioMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [audioMenuOpen]);

  return (
    <header
      className={`relative z-30 shrink-0 flex items-center justify-between gap-2 px-3 sm:px-5 py-1.5 border-b ${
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

        <div className="relative" ref={popoverRef}>
          <button
            type="button"
            onClick={() => setAudioMenuOpen((v) => !v)}
            aria-label="Audio volume & mute"
            aria-expanded={audioMenuOpen}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              audioMenuOpen
                ? 'bg-[var(--accent-ring-soft)] ring-2 ring-[var(--accent-ring)]/30'
                : darkSurface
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

          {audioMenuOpen && (
            <div
              className={`absolute right-0 top-10 w-60 rounded-2xl border p-3.5 shadow-lg space-y-3 z-50 ${
                darkSurface
                  ? 'bg-[#1D2A23] border-[#31463B] text-[#F2F5F2]'
                  : 'bg-[var(--surface-panel)] border-[var(--border-strong)] text-[var(--ink-primary)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold">Spoken audio</span>
                <button
                  type="button"
                  onClick={onToggleAudio}
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-full cursor-pointer border transition-colors ${
                    audioEnabled
                      ? 'bg-[var(--accent-ring)] text-white border-[var(--accent-ring)]'
                      : darkSurface
                        ? 'bg-[#2A3B32] text-[#9EB0A5] border-[#3B5146]'
                        : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)] border-[var(--border-subtle)]'
                  }`}
                >
                  {audioEnabled ? 'On' : 'Muted'}
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className={darkSurface ? 'text-[#9EB0A5]' : 'text-[var(--ink-secondary)]'}>
                    Volume boost
                  </span>
                  <span className="font-notation font-bold">
                    {Math.round(volume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={2.5}
                  step={0.1}
                  value={volume}
                  aria-label="Audio volume"
                  onChange={(e) => soundEngine.setVolume(Number(e.target.value))}
                  className="w-full accent-[var(--accent-ring)] cursor-pointer"
                />
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className={`text-[10px] ${darkSurface ? 'text-[#809489]' : 'text-[var(--ink-muted)]'}`}>
                    20% – 250% (soft-limited)
                  </span>
                  <button
                    type="button"
                    onClick={() => void soundEngine.speakSquare('e4', 1.0)}
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg cursor-pointer ${
                      darkSurface
                        ? 'bg-[#2A3B32] text-[#E6EFEA]'
                        : 'bg-[var(--surface-subtle)] hover:bg-[var(--surface-well)] text-[var(--ink-primary)]'
                    }`}
                  >
                    Test
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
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
