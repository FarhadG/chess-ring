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
    return (
      <div
        className={`text-xs px-3 py-2 rounded-lg border ${
          darkSurface
            ? 'border-[#2E3F36] text-[#9EB0A5]'
            : 'border-[var(--border-subtle)] text-[var(--ink-muted)]'
        }`}
      >
        Voice input requires Chrome, Safari, or Edge speech recognition. Use keypad or board tap.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={toggle}
          className={`flex items-center justify-center gap-2 rounded-lg font-medium text-sm transition-colors cursor-pointer ${
            compact ? 'px-3 py-2' : 'px-4 py-2.5'
          } ${
            listening
              ? 'bg-[var(--accent-coral)] text-white'
              : darkSurface
                ? 'bg-[#263830] hover:bg-[#30473D] text-[#F1F5F2] border border-[#385145]'
                : 'bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] text-[var(--ink-primary)] border border-[var(--border-strong)]'
          }`}
          aria-pressed={listening}
        >
          {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          <span>{listening ? 'Stop mic' : 'Speak'}</span>
        </button>

        <div
          className={`flex-1 text-xs leading-snug ${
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
        <p className="text-xs text-[var(--accent-coral)] m-0">{error}</p>
      )}
    </div>
  );
}
