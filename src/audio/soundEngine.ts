interface SpriteManifest {
  voice: string;
  rate?: string;
  clips: Record<string, [number, number]>; // [startSec, durSec]
}

const BREATH_BEFORE = new Set([
  'check',
  'checkmate',
  'and',
  'promotes_to',
  'promotes_to_queen',
  'promotes_to_rook',
  'promotes_to_bishop',
  'promotes_to_knight',
]);

const VOLUME_STORAGE_KEY = 'chessring:audio-volume:v1';
const DEFAULT_VOLUME = 1.6;
const MIN_VOLUME = 0.2;
const MAX_VOLUME = 2.5;

function loadStoredVolume(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_VOLUME;
    const raw = window.localStorage.getItem(VOLUME_STORAGE_KEY);
    if (!raw) return DEFAULT_VOLUME;
    const n = Number(raw);
    if (!Number.isFinite(n)) return DEFAULT_VOLUME;
    return Math.max(MIN_VOLUME, Math.min(MAX_VOLUME, n));
  } catch {
    return DEFAULT_VOLUME;
  }
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private volume = loadStoredVolume();
  private volumeListeners = new Set<(v: number) => void>();
  private spriteBuffer: AudioBuffer | null = null;
  private manifest: SpriteManifest | null = null;
  private loadingPromise: Promise<boolean> | null = null;
  private activeSources: AudioBufferSourceNode[] = [];
  private activeTimers: number[] = [];
  private seqToken = 0;

  getVolume(): number {
    return this.volume;
  }

  setVolume(next: number): void {
    const clamped = Math.max(MIN_VOLUME, Math.min(MAX_VOLUME, Math.round(next * 20) / 20));
    this.volume = clamped;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.015);
    }
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
      }
    } catch {
      // ignore
    }
    for (const fn of this.volumeListeners) fn(clamped);
  }

  subscribeVolume(listener: (v: number) => void): () => void {
    this.volumeListeners.add(listener);
    return () => {
      this.volumeListeners.delete(listener);
    };
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      const gain = this.ctx.createGain();
      gain.gain.value = this.volume;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -6;
      comp.knee.value = 12;
      comp.ratio.value = 8;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      gain.connect(comp);
      comp.connect(this.ctx.destination);
      this.masterGain = gain;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getOutputNode(ctx: AudioContext): AudioNode {
    if (this.masterGain) return this.masterGain;
    return ctx.destination;
  }

  /** Preload the offline notation sprite once on first interaction. */
  async preload(): Promise<boolean> {
    if (this.spriteBuffer && this.manifest) return true;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      try {
        const ctx = this.ensureContext();
        if (!ctx) return false;
        const base = import.meta.env.BASE_URL || '/';
        const [manifestRes, audioRes] = await Promise.all([
          fetch(`${base}audio/notation-sprite.json`),
          fetch(`${base}audio/notation-sprite.mp3`),
        ]);
        if (!manifestRes.ok || !audioRes.ok) return false;
        this.manifest = (await manifestRes.json()) as SpriteManifest;
        const arr = await audioRes.arrayBuffer();
        this.spriteBuffer = await ctx.decodeAudioData(arr);
        return true;
      } catch {
        return false;
      }
    })();

    return this.loadingPromise;
  }

  stopSpeech(): void {
    this.seqToken++;
    this.stopCurrentSourcesOnly();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  /**
   * Play a sequence of pre-recorded natural sprite clips with human-like pacing.
   * Resolves once the full phrase finishes playing (or immediately if interrupted).
   */
  async playClips(keys: string[], rate = 1.0): Promise<void> {
    const token = ++this.seqToken;
    this.stopCurrentSourcesOnly();

    const loaded = await this.preload();
    const ctx = this.ensureContext();
    if (!loaded || !ctx || !this.spriteBuffer || !this.manifest) {
      this.speakFreeText(
        keys
          .map((k) => k.replace(/_/g, ' ').replace(/^file_|^rank_/, ''))
          .join(' '),
        rate,
      );
      return;
    }
    if (token !== this.seqToken) return;

    const clampedRate = Math.max(0.7, Math.min(1.3, rate));
    const startWhen = ctx.currentTime + 0.03;
    let when = startWhen;

    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const entry = this.manifest.clips[key];
      if (!entry) continue;

      if (i > 0) {
        const prev = keys[i - 1];
        const gap = BREATH_BEFORE.has(key)
          ? 0.21
          : prev === 'and'
            ? 0.13
            : 0.095;
        when += gap / clampedRate;
      }

      const [start, dur] = entry;
      const src = ctx.createBufferSource();
      src.buffer = this.spriteBuffer;
      src.playbackRate.value = clampedRate;
      src.connect(this.getOutputNode(ctx));
      src.start(when, start, dur);
      this.activeSources.push(src);
      when += dur / clampedRate;
    }

    const totalMs = Math.max(0, Math.round((when - startWhen) * 1000));
    if (totalMs > 0) {
      await new Promise<void>((resolve) => {
        window.setTimeout(() => resolve(), totalMs);
      });
    }
  }

  private stopCurrentSourcesOnly(): void {
    for (const id of this.activeTimers) {
      window.clearTimeout(id);
    }
    this.activeTimers = [];
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    this.activeSources = [];
  }

  /** Convert algebraic SAN (e.g. "Nxf7+", "O-O", "e8=Q#") into natural phrase clips and play. */
  async speakSan(san: string, rate = 1.0): Promise<void> {
    const keys = sanToClipKeys(san);
    if (keys.length > 0) {
      await this.playClips(keys, rate);
    }
  }

  async speakSquare(square: string, rate = 1.0): Promise<void> {
    const key = square.toLowerCase();
    await this.playClips([key], rate);
  }

  async speakTwoSquares(s1: string, s2: string, rate = 1.0): Promise<void> {
    await this.playClips([s1.toLowerCase(), 'and', s2.toLowerCase()], rate);
  }

  /**
   * Speak a connected sequence of squares (e.g. a1 -> b1 -> b2 -> c3) with calm
   * visualization pauses between each step and synchronized onStep callbacks.
   */
  async speakSquareSequence(
    squares: string[],
    rate = 1.0,
    onStep?: (index: number) => void,
  ): Promise<void> {
    const token = ++this.seqToken;
    this.stopCurrentSourcesOnly();
    if (squares.length === 0) return;

    const loaded = await this.preload();
    const ctx = this.ensureContext();
    const clampedRate = Math.max(0.7, Math.min(1.3, rate));

    if (!loaded || !ctx || !this.spriteBuffer || !this.manifest || ctx.state !== 'running') {
      // Fallback visual cadence when audio sprite isn't decoded or browser suspended AudioContext
      if (loaded && ctx && ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      for (let i = 0; i < squares.length; i++) {
        if (token !== this.seqToken) return;
        onStep?.(i);
        if (i < squares.length - 1) {
          await new Promise<void>((resolve) => {
            const id = window.setTimeout(resolve, Math.round(420 / clampedRate));
            this.activeTimers.push(id);
          });
        }
      }
      return;
    }
    if (token !== this.seqToken) return;

    const startWhen = ctx.currentTime + 0.04;
    let when = startWhen;
    const stepGapSec = 0.44 / clampedRate;

    for (let i = 0; i < squares.length; i++) {
      const key = squares[i].toLowerCase();
      const entry = this.manifest.clips[key];
      if (!entry) continue;

      if (i > 0) {
        when += stepGapSec;
      }

      const offsetMs = Math.max(0, Math.round((when - startWhen) * 1000));
      const stepIdx = i;
      const timerId = window.setTimeout(() => {
        if (token === this.seqToken) onStep?.(stepIdx);
      }, offsetMs);
      this.activeTimers.push(timerId);

      const [start, dur] = entry;
      const src = ctx.createBufferSource();
      src.buffer = this.spriteBuffer;
      src.playbackRate.value = clampedRate;
      src.connect(this.getOutputNode(ctx));
      src.start(when, start, dur);
      this.activeSources.push(src);
      when += dur / clampedRate;
    }

    const totalMs = Math.max(0, Math.round((when - startWhen) * 1000));
    if (totalMs > 0) {
      await new Promise<void>((resolve) => {
        const doneId = window.setTimeout(resolve, totalMs);
        this.activeTimers.push(doneId);
      });
    }
  }

  /** Use Web Speech API at a calm pace for longer structured verbal anchors and queries. */
  speakFreeText(text: string, rate = 1.0): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      // Browser TTS tends to sound rushed at 1.0; calm it slightly for visualization
      utter.rate = Math.max(0.7, Math.min(1.15, rate * 0.88));
      utter.volume = Math.max(0.15, Math.min(1, this.volume));
      utter.lang = 'en-US';
      const voices = window.speechSynthesis.getVoices();
      const preferred = voices.find((v) =>
        /Andrew|Ava|Samantha|Daniel|Karen|Google US English/i.test(v.name),
      );
      if (preferred) utter.voice = preferred;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore unsupported environments
    }
  }

  /** Tactile synthesized Web Audio chimes for instant feedback without external sound files. */
  playChime(kind: 'move' | 'capture' | 'check' | 'correct' | 'wrong'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const tone = (
      freq: number,
      startOffset: number,
      dur: number,
      type: OscillatorType = 'sine',
      gainVal = 0.08,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(this.getOutputNode(ctx));
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.02);
    };

    if (kind === 'move') {
      tone(210, 0, 0.07, 'triangle', 0.09);
    } else if (kind === 'capture') {
      tone(160, 0, 0.09, 'sawtooth', 0.06);
      tone(110, 0.04, 0.08, 'triangle', 0.07);
    } else if (kind === 'check') {
      tone(587, 0, 0.11, 'sine', 0.08);
      tone(784, 0.09, 0.14, 'sine', 0.08);
    } else if (kind === 'correct') {
      tone(523.25, 0, 0.1, 'sine', 0.07);
      tone(659.25, 0.07, 0.14, 'sine', 0.07);
    } else if (kind === 'wrong') {
      tone(220, 0, 0.12, 'triangle', 0.09);
      tone(175, 0.1, 0.18, 'triangle', 0.08);
    }
  }
}

/**
 * Convert algebraic SAN into natural whole-phrase clip keys:
 * - Nf3      -> ["knight_to", "f3"]              ("Knight to F3")
 * - Bxf7+    -> ["bishop_takes", "f7", "check"]  ("Bishop takes F7 ... check")
 * - exd5     -> ["file_e_takes", "d5"]           ("E takes D5")
 * - Nbd2     -> ["knight", "file_b", "to", "d2"] ("Knight from B to D2")
 * - e8=Q#    -> ["e8", "promotes_to_queen", "checkmate"]
 */
export function sanToClipKeys(san: string): string[] {
  const clean = san.trim();
  const keys: string[] = [];

  if (clean.startsWith('O-O-O')) {
    keys.push('castles_queenside');
  } else if (clean.startsWith('O-O')) {
    keys.push('castles_kingside');
  } else {
    const pieceMap: Record<string, string> = {
      K: 'king',
      Q: 'queen',
      R: 'rook',
      B: 'bishop',
      N: 'knight',
    };
    const body = clean.replace(/[+#!?]/g, '');
    const [movePart, promoPart] = body.split('=');

    const m = movePart.match(/^([KQRBN])?([a-h])?([1-8])?(x)?([a-h][1-8])$/);
    if (m) {
      const [, piece, disFile, disRank, capture, dest] = m;
      const pieceKey = piece ? pieceMap[piece] : null;

      if (pieceKey && !disFile && !disRank) {
        // Most common case: natural 2-chunk phrase ("Knight to F3" or "Bishop takes F7")
        keys.push(capture ? `${pieceKey}_takes` : `${pieceKey}_to`);
        keys.push(dest);
      } else if (!pieceKey && disFile && capture && !disRank) {
        // Pawn capture: "E takes D5"
        keys.push(`file_${disFile}_takes`, dest);
      } else {
        // Disambiguated piece move or plain pawn move
        if (pieceKey) keys.push(pieceKey);
        if (disFile) keys.push(`file_${disFile}`);
        if (disRank) keys.push(`rank_${disRank}`);
        if (capture) keys.push('takes');
        else if (pieceKey) keys.push('to');
        keys.push(dest);
      }
    }

    if (promoPart && pieceMap[promoPart[0]]) {
      keys.push(`promotes_to_${pieceMap[promoPart[0]]}`);
    }
  }

  if (clean.includes('#')) keys.push('checkmate');
  else if (clean.includes('+')) keys.push('check');
  return keys;
}

export const soundEngine = new SoundEngine();
