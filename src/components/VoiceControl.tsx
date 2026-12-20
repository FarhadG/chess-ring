import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { isVoiceRecognitionSupported, VoiceRecognizer } from '../audio/speechRec';

interface VoiceControlProps {
  onTranscript: (text: string) => void;
  continuous?: boolean;
  hint?: string;
  compact?: boolean;
  darkSurface?: boolean;
}

export function VoiceControl({
  onTranscript,
  continuous = true,
  hint = 'Speak move (e.g. "Knight f3", "e4", "recap")',
  compact = false,
  darkSurface = false,
}: VoiceControlProps) {
  const supported = isVoiceRecognitionSupported();
  const recognizerRef = useRef<VoiceRecognizer | null>(null);
  const callbackRef = useRef(onTranscript);
  callbackRef.current = onTranscript;

  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    recognizerRef.current = new VoiceRecognizer();
    return () => {
      recognizerRef.current?.stop();
    };
  }, []);

  const toggle = () => {
    const rec = recognizerRef.current;
    if (!rec) return;
    setError(null);

    if (listening) {
      rec.stop();
      setListening(false);
      setInterim('');
      return;
    }

    rec.start(
      {
        onInterim: (t) => setInterim(t),
        onFinal: (t) => {
          setInterim('');
          callbackRef.current(t);
        },
        onStateChange: (active) => setListening(active),
        onError: (msg) => {
          setError(msg);
          setListening(false);
        },
      },
      continuous,
    );
  };

  if (!supported) {
    if (compact) return null;
    return (
      <div
        className={`text-[11px] px-2.5 py-1.5 rounded-lg border ${
          darkSurface
            ? 'border-[#2E3F36] text-[#9EB0A5]'
            : 'border-[var(--border-subtle)] text-[var(--ink-muted)]'
        }`}
      >
        Voice input requires Chrome, Safari, or Edge.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <div
        className={`flex items-center gap-2 rounded-full border pl-1 pr-3 py-0.5 transition-colors ${
          darkSurface
            ? 'bg-[#202F28] border-[#31463B]'
            : listening
              ? 'bg-[var(--accent-coral-soft)] border-[#E7B5AF]'
              : 'bg-[var(--surface-panel)] border-[var(--border-subtle)] shadow-[0_1px_2px_rgba(20,28,22,0.04)]'
        }`}
      >
        <button
          type="button"
          onClick={toggle}
          className={`flex items-center justify-center gap-1.5 rounded-full font-semibold transition-colors cursor-pointer shrink-0 ${
            compact ? 'px-2.5 py-1 text-[11px] sm:text-xs' : 'px-3 py-1.5 text-xs sm:text-sm'
          } ${
            listening
              ? 'bg-[var(--accent-coral)] text-white'
              : darkSurface
                ? 'bg-[#2C4137] hover:bg-[#364F43] text-[#F1F5F2]'
                : 'bg-[var(--surface-subtle)] hover:bg-[var(--surface-well)] text-[var(--ink-primary)]'
          }`}
          aria-pressed={listening}
        >
          {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-[var(--accent-ring)]" />}
          <span>{listening ? 'Stop' : 'Speak'}</span>
        </button>

        <div
          className={`flex-1 min-w-0 truncate text-[11px] sm:text-xs leading-snug ${
            darkSurface ? 'text-[#9EB0A5]' : 'text-[var(--ink-secondary)]'
          }`}
        >
          {listening ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--accent-coral)]">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-coral)] animate-pulse shrink-0" />
              <span className="truncate">
                {interim ? `"${interim}"` : continuous ? 'Voice active — listening...' : 'Listening...'}
              </span>
            </span>
          ) : (
            <span>{hint}</span>
          )}
        </div>
      </div>

      {error && (
        <p className="text-[11px] text-[var(--accent-coral)] m-0 px-2 truncate">{error}</p>
      )}
    </div>
  );
}
