import type { Square } from 'chess.js';
import type { PieceType, SquareStat } from '../types/chess';
import {
  ALL_SQUARES,
  areOnSameDiagonal,
  areSameColor,
  canKnightReachInTwoMoves,
  findShortestPath,
  getCollidingSquares,
  pieceAttackSquares,
  pieceReachableSquares,
} from './chessHelpers';

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** Weighted square picker that prioritizes slower or lower-accuracy squares for spaced repetition. */
export function pickAdaptiveSquare(
  squareStats: Record<string, SquareStat>,
  exclude?: string,
): Square {
  const pool = ALL_SQUARES.filter((s) => s !== exclude);
  const weights = pool.map((sq) => {
    const st = squareStats[sq];
    if (!st || st.attempts === 0) return 2.2; // prioritize unpracticed squares
    const acc = st.correct / st.attempts;
    const avgMs = st.totalMs / st.attempts;
    const errorBoost = (1 - acc) * 5;
    const speedBoost = Math.min(3, Math.max(0, (avgMs - 1000) / 1000));
    return 1 + errorBoost + speedBoost;
  });

  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

export interface BinaryGeometryQuestion {
  promptType: 'square-colors' | 'same-color' | 'same-diagonal' | 'two-knights';
  squares: [Square] | [Square, Square];
  expected: boolean; // for square-colors: true = light, false = dark
  explanation: string;
}

export function generateBinaryGeometryQuestion(
  type: BinaryGeometryQuestion['promptType'],
  squareStats: Record<string, SquareStat>,
): BinaryGeometryQuestion {
  if (type === 'square-colors') {
    const sq = pickAdaptiveSquare(squareStats);
    const isLight = areSameColor(sq, 'h1');
    return {
      promptType: type,
      squares: [sq],
      expected: isLight,
      explanation: `${sq} is a ${isLight ? 'light' : 'dark'} square.`,
    };
  }

  if (type === 'same-color') {
    const s1 = pickAdaptiveSquare(squareStats);
    const wantSame = Math.random() < 0.5;
    const candidates = ALL_SQUARES.filter(
      (s) => s !== s1 && areSameColor(s1, s) === wantSame,
    );
    const s2 = pickRandom(candidates);
    return {
      promptType: type,
      squares: [s1, s2],
      expected: wantSame,
      explanation: wantSame
        ? `${s1} and ${s2} are both ${areSameColor(s1, 'h1') ? 'light' : 'dark'} squares.`
        : `${s1} and ${s2} are opposite colors.`,
    };
  }

  if (type === 'same-diagonal') {
    const s1 = pickAdaptiveSquare(squareStats);
    const wantSame = Math.random() < 0.5;
    const candidates = ALL_SQUARES.filter(
      (s) => s !== s1 && areOnSameDiagonal(s1, s) === wantSame,
    );
    // Keep same-color distractors when false so players actually trace the diagonal
    const sameColorFalse = candidates.filter((s) => areSameColor(s1, s));
    const s2 =
      !wantSame && sameColorFalse.length > 0 && Math.random() < 0.75
        ? pickRandom(sameColorFalse)
        : pickRandom(candidates);
    return {
      promptType: type,
      squares: [s1, s2],
      expected: wantSame,
      explanation: wantSame
        ? `A bishop moves from ${s1} to ${s2} in one move.`
        : `${s1} and ${s2} do not lie on the same diagonal.`,
    };
  }

  // two-knights
  const s1 = pickAdaptiveSquare(squareStats);
  const wantReachable = Math.random() < 0.5;
  const candidates = ALL_SQUARES.filter(
    (s) => s !== s1 && canKnightReachInTwoMoves(s1, s) === wantReachable,
  );
  const s2 = pickRandom(candidates);
  return {
    promptType: type,
    squares: [s1, s2],
    expected: wantReachable,
    explanation: wantReachable
      ? `A knight reaches ${s2} from ${s1} in 2 moves.`
      : `A knight cannot reach ${s2} from ${s1} in exactly 2 moves.`,
  };
}

export interface PieceWalkTask {
  piece: PieceType;
  start: Square;
  steps: Square[]; // includes start at index 0
  moveDeltas: string[]; // human-readable instructions e.g. "f3", "e5"
}

export function generatePieceWalkTask(
  piece: PieceType,
  stepCount: number,
): PieceWalkTask {
  const start = pickRandom(ALL_SQUARES);
  const steps: Square[] = [start];

  for (let i = 0; i < stepCount; i++) {
    const curr = steps[steps.length - 1];
    const prev = steps.length > 1 ? steps[steps.length - 2] : null;
    const nexts = pieceReachableSquares(piece, curr).filter((s) => s !== prev);
    const next = nexts.length > 0 ? pickRandom(nexts) : pickRandom(pieceReachableSquares(piece, curr));
    steps.push(next);
  }

  return {
    piece,
    start,
    steps,
    moveDeltas: steps.slice(1),
  };
}

export interface PathfinderTask {
  mode: 'shortest-path' | 'safe-navigation';
  piece: PieceType;
  start: Square;
  target: Square;
  enemies: Array<{ type: PieceType; square: Square }>;
  attackedSquares: Set<string>;
  optimalPath: Square[];
  optimalMoves: number;
}

export function generatePathfinderTask(
  mode: 'shortest-path' | 'safe-navigation',
  piece: PieceType,
  enemyCount = 1,
): PathfinderTask {
  for (let attempt = 0; attempt < 250; attempt++) {
    const start = pickRandom(ALL_SQUARES);
    const target = pickRandom(ALL_SQUARES);
    if (start === target) continue;
    if (piece === 'b' && !areSameColor(start, target)) continue;

    const enemies: Array<{ type: PieceType; square: Square }> = [];
    const occupied = new Set<string>();
    const forbidden = new Set<string>();

    if (mode === 'safe-navigation') {
      const enemyTypes: PieceType[] = ['r', 'b', 'q', 'n'];
      for (let e = 0; e < enemyCount; e++) {
        const sq = pickRandom(ALL_SQUARES);
        if (sq === start || sq === target || occupied.has(sq)) continue;
        const type = pickRandom(enemyTypes);
        enemies.push({ type, square: sq });
        occupied.add(sq);
      }
      if (enemies.length < enemyCount) continue;

      for (const enemy of enemies) {
        forbidden.add(enemy.square);
        for (const att of pieceAttackSquares(enemy.type, enemy.square, occupied, 'b')) {
          forbidden.add(att);
        }
      }
      if (forbidden.has(start) || forbidden.has(target)) continue;
    }

    const path = findShortestPath(piece, start, target, forbidden, occupied);
    if (!path) continue;
    const moves = path.length - 1;

    // Ensure interesting non-trivial paths (2–4 moves for knights, 2–3 for others)
    const minMoves = piece === 'n' ? 2 : 2;
    const maxMoves = piece === 'n' ? 4 : 3;
    if (moves < minMoves || moves > maxMoves) continue;

    // For safe navigation, ensure enemies actually block the naive direct path or constrain the route
    if (mode === 'safe-navigation') {
      const naive = findShortestPath(piece, start, target);
      const naiveHitsDanger = naive?.some((sq) => forbidden.has(sq));
      if (!naiveHitsDanger && attempt < 180) continue;
    }

    return {
      mode,
      piece,
      start,
      target,
      enemies,
      attackedSquares: forbidden,
      optimalPath: path,
      optimalMoves: moves,
    };
  }

  // Deterministic fallback guaranteed valid
  return {
    mode,
    piece: 'n',
    start: 'b1',
    target: 'e4',
    enemies: mode === 'safe-navigation' ? [{ type: 'r', square: 'c8' }] : [],
    attackedSquares:
      mode === 'safe-navigation'
        ? new Set(['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'a8', 'b8', 'd8', 'e8', 'f8', 'g8', 'h8'])
        : new Set(),
    optimalPath: ['b1', 'd2', 'e4'],
    optimalMoves: 2,
  };
}

export interface CollidingPiecesTask {
  p1: { type: PieceType; square: Square };
  p2: { type: PieceType; square: Square };
  validSquares: Square[];
}

export function generateCollidingPiecesTask(): CollidingPiecesTask {
  const types: PieceType[] = ['n', 'b', 'r', 'q'];
  for (let attempt = 0; attempt < 200; attempt++) {
    const p1 = { type: pickRandom(types), square: pickRandom(ALL_SQUARES) };
    const p2 = { type: pickRandom(types), square: pickRandom(ALL_SQUARES) };
    if (p1.square === p2.square) continue;
    const valid = getCollidingSquares(p1, p2);
    if (valid.length >= 1 && valid.length <= 4) {
      return { p1, p2, validSquares: valid };
    }
  }
  return {
    p1: { type: 'n', square: 'b1' },
    p2: { type: 'b', square: 'e5' },
    validSquares: ['c3'],
  };
}
