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
  private callbacks: VoiceCallbacks | null = null;
  private restartTimer: number | null = null;
  private sessionToken = 0;
  private consecutiveErrors = 0;

  start(callbacks: VoiceCallbacks, continuous = true): boolean {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      callbacks.onError?.('Voice input is not supported in this browser. Use Chrome, Edge, or Safari.');
      return false;
    }

    this.stop();
    this.callbacks = callbacks;
    this.keepAlive = continuous;
    this.consecutiveErrors = 0;
    const token = ++this.sessionToken;

    return this.spawnInstance(Ctor, token, continuous);
  }

  private spawnInstance(
    Ctor: SpeechRecognitionCtor,
    token: number,
    continuous: boolean,
  ): boolean {
    if (token !== this.sessionToken) return false;

    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.continuous = continuous;
    rec.interimResults = true;
    rec.maxAlternatives = 3;

    rec.onstart = () => {
      if (token !== this.sessionToken) return;
      this.listening = true;
      this.consecutiveErrors = 0;
      this.callbacks?.onStateChange?.(true);
    };

    rec.onend = () => {
      if (token !== this.sessionToken) return;
      this.rec = null;

      if (this.keepAlive) {
        // Keep UI locked in listening state while silently renewing the mobile/desktop session
        this.clearRestartTimer();
        this.restartTimer = window.setTimeout(() => {
          if (!this.keepAlive || token !== this.sessionToken) return;
          const ok = this.spawnInstance(Ctor, token, continuous);
          if (!ok) {
            this.keepAlive = false;
            this.listening = false;
            this.callbacks?.onStateChange?.(false);
          }
        }, 200);
        return;
      }

      this.listening = false;
      this.callbacks?.onStateChange?.(false);
    };

    rec.onerror = (ev) => {
      if (token !== this.sessionToken) return;
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        this.keepAlive = false;
        this.listening = false;
        this.callbacks?.onStateChange?.(false);
        this.callbacks?.onError?.('Microphone permission denied. Allow microphone access in browser settings.');
        return;
      }
      if (ev.error === 'audio-capture') {
        this.keepAlive = false;
        this.listening = false;
        this.callbacks?.onStateChange?.(false);
        this.callbacks?.onError?.('No microphone found for speech input.');
        return;
      }
      // Normal silence / session handoff events stay alive in continuous mode
      if (ev.error === 'no-speech' || ev.error === 'aborted') {
        return;
      }

      this.consecutiveErrors++;
      if (this.consecutiveErrors >= 3) {
        this.keepAlive = false;
        this.listening = false;
        this.callbacks?.onStateChange?.(false);
        this.callbacks?.onError?.(`Voice input stopped (${ev.error}). Tap Speak to resume.`);
      }
    };

    rec.onresult = (ev) => {
      if (token !== this.sessionToken) return;
      this.consecutiveErrors = 0;
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const transcript = res[0]?.transcript?.trim() ?? '';
        if (!transcript) continue;
        if (res.isFinal) {
          this.callbacks?.onFinal(transcript);
        } else {
          interim += (interim ? ' ' : '') + transcript;
        }
      }
      if (interim) this.callbacks?.onInterim?.(interim);
    };

    this.rec = rec;
    try {
      rec.start();
      this.listening = true;
      this.callbacks?.onStateChange?.(true);
      return true;
    } catch {
      return false;
    }
  }

  private clearRestartTimer(): void {
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }

  stop(): void {
    this.sessionToken++;
    this.keepAlive = false;
    this.clearRestartTimer();
    if (this.rec) {
      try {
        this.rec.onend = null;
        this.rec.onerror = null;
        this.rec.onresult = null;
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
