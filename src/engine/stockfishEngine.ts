import { Chess, type Move } from 'chess.js';

const PIECE_VALUES: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

function evaluatePosition(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isDraw()) return 0;

  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const cell = board[r][f];
      if (!cell) continue;
      const base = PIECE_VALUES[cell.type] ?? 0;
      // Mild center bonus for active pieces
      const centerDist = Math.abs(3.5 - f) + Math.abs(3.5 - r);
      const posBonus = cell.type === 'k' ? 0 : Math.round((7 - centerDist) * 4);
      const val = base + posBonus;
      score += cell.color === 'w' ? val : -val;
    }
  }
  return chess.turn() === 'w' ? score : -score;
}

function negamax(chess: Chess, depth: number, alpha: number, beta: number): number {
  if (depth === 0 || chess.isGameOver()) {
    return evaluatePosition(chess);
  }
  const moves = chess.moves({ verbose: true });
  // Order captures first for better alpha-beta pruning
  moves.sort((a, b) => (b.captured ? 1 : 0) - (a.captured ? 1 : 0));

  let best = -Infinity;
  for (const m of moves) {
    chess.move(m);
    const val = -negamax(chess, depth - 1, -beta, -alpha);
    chess.undo();
    if (val > best) best = val;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/** Fast deterministic local fallback engine (also used to blend human-like beginner play 400-1100 Elo). */
export function pickFallbackEngineMove(fen: string, elo: number): string | null {
  const chess = new Chess(fen);
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) return null;
  if (moves.length === 1) return moves[0].lan;

  const depth = elo >= 1100 ? 2 : 1;
  const scored: Array<{ move: Move; score: number }> = moves.map((m) => {
    chess.move(m);
    const score = -negamax(chess, depth, -100000, 100000);
    chess.undo();
    return { move: m, score };
  });

  scored.sort((a, b) => b.score - a.score);

  // Calibrate mistake spread by Elo
  if (elo <= 500) {
    // Beginner: picks among top 60% moves, occasionally random legal move, still sees mate-in-1 50% of time
    if (scored[0].score > 50000 && Math.random() < 0.5) return scored[0].move.lan;
    const poolSize = Math.max(2, Math.min(scored.length, Math.ceil(scored.length * 0.55)));
    return scored[Math.floor(Math.random() * poolSize)].move.lan;
  }
  if (elo <= 750) {
    if (scored[0].score > 50000 && Math.random() < 0.8) return scored[0].move.lan;
    const poolSize = Math.max(2, Math.min(scored.length, 6));
    const idx = Math.floor(Math.pow(Math.random(), 1.6) * poolSize);
    return scored[idx].move.lan;
  }
  if (elo <= 1050) {
    if (scored[0].score > 50000) return scored[0].move.lan;
    const poolSize = Math.max(1, Math.min(scored.length, 4));
    const idx = Math.floor(Math.pow(Math.random(), 2.2) * poolSize);
    return scored[idx].move.lan;
  }
  return scored[0].move.lan;
}

class StockfishService {
  private worker: Worker | null = null;
  private ready = false;
  private failed = false;
  private initPromise: Promise<boolean> | null = null;
  private listeners = new Set<(line: string) => void>();

  async init(): Promise<boolean> {
    if (this.ready) return true;
    if (this.failed || typeof Worker === 'undefined') return false;
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise<boolean>((resolve) => {
      try {
        const base = import.meta.env.BASE_URL || '/';
        const w = new Worker(`${base}engine/stockfish-19-lite-single.js`);
        this.worker = w;

        const timeout = window.setTimeout(() => {
          if (!this.ready) {
            this.failed = true;
            w.terminate();
            this.worker = null;
            resolve(false);
          }
        }, 8000);

        w.onmessage = (e: MessageEvent) => {
          const line = typeof e.data === 'string' ? e.data : String(e.data ?? '');
          if (line.includes('uciok')) {
            w.postMessage('isready');
          } else if (line.includes('readyok') && !this.ready) {
            this.ready = true;
            window.clearTimeout(timeout);
            resolve(true);
          }
          for (const cb of this.listeners) cb(line);
        };

        w.onerror = () => {
          this.failed = true;
          window.clearTimeout(timeout);
          this.worker = null;
          resolve(false);
        };

        w.postMessage('uci');
      } catch {
        this.failed = true;
        resolve(false);
      }
    });

    return this.initPromise;
  }

  isUsingStockfish(): boolean {
    return this.ready && !this.failed;
  }

  /**
   * Computes a UCI move (e.g. "e2e4", "e7e8q") calibrated from 400 to 2000 Elo.
   * Stockfish UCI_Elo bottoms out around 1320, so for 400-1250 we use MultiPV + human-like selection
   * (or instant fallback while WASM boots).
   */
  async getBestMove(fen: string, elo: number): Promise<string | null> {
    const ok = await this.init();
    if (!ok || !this.worker) {
      return pickFallbackEngineMove(fen, elo);
    }

    const w = this.worker;

    // Low Elo (400-1250): fetch MultiPV 5 at low depth and pick smoothly across ranked candidates
    if (elo < 1320) {
      const candidates = await this.getMultiPvMoves(w, fen, elo < 700 ? 3 : 5, 5);
      if (candidates.length === 0) return pickFallbackEngineMove(fen, elo);

      const t = Math.max(0, Math.min(1, (elo - 400) / 920)); // 0 at 400, 1 at 1320
      // Higher exponent concentrates picks near candidate[0]
      const exponent = 0.8 + t * 3.8;
      const idx = Math.min(
        candidates.length - 1,
        Math.floor(Math.pow(Math.random(), exponent) * candidates.length),
      );
      return candidates[idx];
    }

    // Standard Stockfish UCI_LimitStrength (1320 - 2000 Elo)
    return new Promise<string | null>((resolve) => {
      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.listeners.delete(onLine);
          resolve(pickFallbackEngineMove(fen, elo));
        }
      }, 4500);

      const onLine = (line: string) => {
        if (line.startsWith('bestmove ')) {
          settled = true;
          window.clearTimeout(timer);
          this.listeners.delete(onLine);
          const uci = line.split(/\s+/)[1];
          resolve(uci && uci !== '(none)' ? uci : null);
        }
      };

      this.listeners.add(onLine);
      const clampedElo = Math.max(1320, Math.min(2000, Math.round(elo)));
      w.postMessage('setoption name MultiPV value 1');
      w.postMessage('setoption name UCI_LimitStrength value true');
      w.postMessage(`setoption name UCI_Elo value ${clampedElo}`);
      w.postMessage(`position fen ${fen}`);
      w.postMessage('go movetime 320');
    });
  }

  private getMultiPvMoves(
    w: Worker,
    fen: string,
    depth: number,
    multiPv: number,
  ): Promise<string[]> {
    return new Promise<string[]>((resolve) => {
      const pvMap = new Map<number, string>();
      let settled = false;

      const finish = (bestFallback?: string) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        this.listeners.delete(onLine);
        const list: string[] = [];
        for (let i = 1; i <= multiPv; i++) {
          const mv = pvMap.get(i);
          if (mv) list.push(mv);
        }
        if (list.length === 0 && bestFallback && bestFallback !== '(none)') {
          list.push(bestFallback);
        }
        resolve(list);
      };

      const timer = window.setTimeout(() => finish(), 2500);

      const onLine = (line: string) => {
        if (line.startsWith('info ') && line.includes(' multipv ') && line.includes(' pv ')) {
          const mpvMatch = line.match(/\bmultipv\s+(\d+)/);
          const pvMatch = line.match(/\bpv\s+([a-h][1-8][a-h][1-8][qrbn]?)/);
          if (mpvMatch && pvMatch) {
            pvMap.set(Number(mpvMatch[1]), pvMatch[1]);
          }
        } else if (line.startsWith('bestmove ')) {
          const uci = line.split(/\s+/)[1];
          finish(uci);
        }
      };

      this.listeners.add(onLine);
      w.postMessage('setoption name UCI_LimitStrength value false');
      w.postMessage(`setoption name MultiPV value ${multiPv}`);
      w.postMessage(`position fen ${fen}`);
      w.postMessage(`go depth ${depth}`);
    });
  }
}

export const stockfishEngine = new StockfishService();
