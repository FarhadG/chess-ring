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
  continuous = false,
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
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggle}
          className={`flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors cursor-pointer shrink-0 ${
            compact ? 'px-2.5 py-1 sm:py-1.5 text-xs' : 'px-3 py-2 text-xs sm:text-sm'
          } ${
            listening
              ? 'bg-[var(--accent-coral)] text-white'
              : darkSurface
                ? 'bg-[#263830] hover:bg-[#30473D] text-[#F1F5F2] border border-[#385145]'
                : 'bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] text-[var(--ink-primary)] border border-[var(--border-strong)]'
          }`}
          aria-pressed={listening}
        >
          {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          <span>{listening ? 'Stop' : 'Speak'}</span>
        </button>

        <div
          className={`flex-1 min-w-0 truncate text-[11px] sm:text-xs leading-snug ${
            darkSurface ? 'text-[#9EB0A5]' : 'text-[var(--ink-secondary)]'
          }`}
        >
          {listening ? (
            <span className="font-medium text-[var(--accent-ring)]">
              {interim ? `"${interim}"` : 'Listening...'}
            </span>
          ) : (
            <span>{hint}</span>
          )}
        </div>
      </div>

      {error && (
        <p className="text-[11px] text-[var(--accent-coral)] m-0 truncate">{error}</p>
      )}
    </div>
  );
}
