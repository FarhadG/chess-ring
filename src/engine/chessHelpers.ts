import { Chess, type Square } from 'chess.js';
import type { Color, PieceType } from '../types/chess';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

export const ALL_SQUARES: Square[] = [];
for (let r = 0; r < 8; r++) {
  for (let f = 0; f < 8; f++) {
    ALL_SQUARES.push(`${FILES[f]}${RANKS[r]}` as Square);
  }
}

export function squareToCoords(sq: string): { file: number; rank: number } {
  const file = sq.charCodeAt(0) - 97; // 'a' = 0
  const rank = sq.charCodeAt(1) - 49; // '1' = 0
  return { file, rank };
}

export function coordsToSquare(file: number, rank: number): Square | null {
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
  return `${FILES[file]}${RANKS[rank]}` as Square;
}

/** Returns 'light' or 'dark' for a standard chessboard (a1 is dark, h1 is light). */
export function getSquareColor(sq: string): 'light' | 'dark' {
  const { file, rank } = squareToCoords(sq);
  return (file + rank) % 2 === 0 ? 'dark' : 'light';
}

export function areSameColor(sq1: string, sq2: string): boolean {
  return getSquareColor(sq1) === getSquareColor(sq2);
}

export function areOnSameDiagonal(sq1: string, sq2: string): boolean {
  if (sq1 === sq2) return false;
  const a = squareToCoords(sq1);
  const b = squareToCoords(sq2);
  return Math.abs(a.file - b.file) === Math.abs(a.rank - b.rank);
}

/** NoirChess-style sister square: mirrored across both horizontal and vertical board center (a1 <-> h8, d4 <-> e5). */
export function getSisterSquare(sq: string): Square {
  const { file, rank } = squareToCoords(sq);
  return coordsToSquare(7 - file, 7 - rank)!;
}

export function getPieceName(type: PieceType): string {
  switch (type) {
    case 'k':
      return 'King';
    case 'q':
      return 'Queen';
    case 'r':
      return 'Rook';
    case 'b':
      return 'Bishop';
    case 'n':
      return 'Knight';
    case 'p':
      return 'Pawn';
  }
}

export function pieceReachableSquares(
  piece: PieceType,
  from: Square,
  blocked: Set<string> = new Set(),
  color: Color = 'w',
): Square[] {
  const { file, rank } = squareToCoords(from);
  const out: Square[] = [];

  const slide = (dirs: [number, number][]) => {
    for (const [df, dr] of dirs) {
      let f = file + df;
      let r = rank + dr;
      while (f >= 0 && f <= 7 && r >= 0 && r <= 7) {
        const sq = coordsToSquare(f, r)!;
        if (blocked.has(sq)) break;
        out.push(sq);
        f += df;
        r += dr;
      }
    }
  };

  if (piece === 'r') {
    slide([
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]);
  } else if (piece === 'b') {
    slide([
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]);
  } else if (piece === 'q') {
    slide([
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]);
  } else if (piece === 'n') {
    const jumps: [number, number][] = [
      [1, 2],
      [2, 1],
      [2, -1],
      [1, -2],
      [-1, -2],
      [-2, -1],
      [-2, 1],
      [-1, 2],
    ];
    for (const [df, dr] of jumps) {
      const sq = coordsToSquare(file + df, rank + dr);
      if (sq && !blocked.has(sq)) out.push(sq);
    }
  } else if (piece === 'k') {
    for (let df = -1; df <= 1; df++) {
      for (let dr = -1; dr <= 1; dr++) {
        if (df === 0 && dr === 0) continue;
        const sq = coordsToSquare(file + df, rank + dr);
        if (sq && !blocked.has(sq)) out.push(sq);
      }
    }
  } else if (piece === 'p') {
    const dir = color === 'w' ? 1 : -1;
    const step = coordsToSquare(file, rank + dir);
    if (step && !blocked.has(step)) out.push(step);
  }

  return out;
}

/** Squares attacked by a piece (including pawn diagonals, stopping at occupied squares). */
export function pieceAttackSquares(
  piece: PieceType,
  from: Square,
  occupied: Set<string> = new Set(),
  color: Color = 'b',
): Square[] {
  const { file, rank } = squareToCoords(from);
  const out: Square[] = [];

  if (piece === 'p') {
    const dir = color === 'w' ? 1 : -1;
    for (const df of [-1, 1]) {
      const sq = coordsToSquare(file + df, rank + dir);
      if (sq) out.push(sq);
    }
    return out;
  }

  const slide = (dirs: [number, number][]) => {
    for (const [df, dr] of dirs) {
      let f = file + df;
      let r = rank + dr;
      while (f >= 0 && f <= 7 && r >= 0 && r <= 7) {
        const sq = coordsToSquare(f, r)!;
        out.push(sq);
        if (occupied.has(sq)) break;
        f += df;
        r += dr;
      }
    }
  };

  if (piece === 'r') {
    slide([
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]);
  } else if (piece === 'b') {
    slide([
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]);
  } else if (piece === 'q') {
    slide([
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]);
  } else if (piece === 'n') {
    const jumps: [number, number][] = [
      [1, 2],
      [2, 1],
      [2, -1],
      [1, -2],
      [-1, -2],
      [-2, -1],
      [-2, 1],
      [-1, 2],
    ];
    for (const [df, dr] of jumps) {
      const sq = coordsToSquare(file + df, rank + dr);
      if (sq) out.push(sq);
    }
  } else if (piece === 'k') {
    for (let df = -1; df <= 1; df++) {
      for (let dr = -1; dr <= 1; dr++) {
        if (df === 0 && dr === 0) continue;
        const sq = coordsToSquare(file + df, rank + dr);
        if (sq) out.push(sq);
      }
    }
  }

  return out;
}

/** BFS shortest path for a single piece from start to target, avoiding forbidden squares. */
export function findShortestPath(
  piece: PieceType,
  start: Square,
  target: Square,
  forbidden: Set<string> = new Set(),
  occupiedBlockers: Set<string> = new Set(),
): Square[] | null {
  if (start === target) return [start];
  if (forbidden.has(target)) return null;

  const visited = new Set<string>([start]);
  const queue: Square[][] = [[start]];

  while (queue.length > 0) {
    const path = queue.shift()!;
    const current = path[path.length - 1];
    const nexts = pieceReachableSquares(piece, current, occupiedBlockers);

    for (const next of nexts) {
      if (forbidden.has(next) || visited.has(next)) continue;
      const newPath = [...path, next];
      if (next === target) return newPath;
      visited.add(next);
      queue.push(newPath);
    }
  }

  return null;
}

/** Returns true if a knight can reach target from start in exactly 2 moves (or <=2, NoirChess checks 2 moves). */
export function canKnightReachInTwoMoves(start: Square, target: Square): boolean {
  if (start === target) return false;
  const firstStep = pieceReachableSquares('n', start);
  for (const mid of firstStep) {
    if (pieceReachableSquares('n', mid).includes(target)) {
      return true;
    }
  }
  return false;
}

/** Returns all squares reachable in 1 move by BOTH pieces. */
export function getCollidingSquares(
  p1: { type: PieceType; square: Square },
  p2: { type: PieceType; square: Square },
): Square[] {
  const occupied = new Set<string>([p1.square, p2.square]);
  const s1 = new Set(pieceReachableSquares(p1.type, p1.square, occupied));
  const s2 = pieceReachableSquares(p2.type, p2.square, occupied);
  return s2.filter((sq) => s1.has(sq));
}

/** Build a minimal FEN for visualization drills (displays pieces without requiring kings). */
export function buildBoardMapFromPieces(
  pieces: Array<{ square: Square; type: PieceType; color: Color }>,
): Record<string, { type: PieceType; color: Color }> {
  const map: Record<string, { type: PieceType; color: Color }> = {};
  for (const p of pieces) {
    map[p.square] = { type: p.type, color: p.color };
  }
  return map;
}

export function boardMapFromFen(
  fen: string,
): Record<string, { type: PieceType; color: Color }> {
  const chess = new Chess(fen);
  const map: Record<string, { type: PieceType; color: Color }> = {};
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell) {
        map[cell.square] = { type: cell.type, color: cell.color };
      }
    }
  }
  return map;
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}
