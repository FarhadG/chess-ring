interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string; confidence: number };
  }>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isVoiceRecognitionSupported(): boolean {
  return getRecognitionCtor() !== null;
}

export interface VoiceCallbacks {
  onInterim?: (text: string) => void;
  onFinal: (text: string) => void;
  onStateChange?: (listening: boolean) => void;
  onError?: (message: string) => void;
}

export class VoiceRecognizer {
  private rec: SpeechRecognitionLike | null = null;
  private listening = false;
  private keepAlive = false;

  start(callbacks: VoiceCallbacks, continuous = false): boolean {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      callbacks.onError?.('Voice input is not supported in this browser. Use Chrome, Edge, or Safari.');
      return false;
    }

    this.stop();
    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.continuous = continuous;
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    this.keepAlive = continuous;

    rec.onstart = () => {
      this.listening = true;
      callbacks.onStateChange?.(true);
    };

    rec.onend = () => {
      this.listening = false;
      callbacks.onStateChange?.(false);
      if (this.keepAlive) {
        try {
          rec.start();
        } catch {
          this.keepAlive = false;
        }
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        this.keepAlive = false;
        callbacks.onError?.('Microphone permission denied. Allow microphone access in browser settings.');
      } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
        callbacks.onError?.(`Voice input error: ${ev.error}`);
      }
    };

    rec.onresult = (ev) => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const transcript = res[0]?.transcript?.trim() ?? '';
        if (!transcript) continue;
        if (res.isFinal) {
          callbacks.onFinal(transcript);
        } else {
          interim += (interim ? ' ' : '') + transcript;
        }
      }
      if (interim) callbacks.onInterim?.(interim);
    };

    this.rec = rec;
    try {
      rec.start();
      return true;
    } catch {
      callbacks.onError?.('Could not start microphone.');
      return false;
    }
  }

  stop(): void {
    this.keepAlive = false;
    if (this.rec) {
      try {
        this.rec.stop();
      } catch {
        // ignore
      }
      this.rec = null;
    }
    this.listening = false;
  }

  isListening(): boolean {
    return this.listening;
  }
}
