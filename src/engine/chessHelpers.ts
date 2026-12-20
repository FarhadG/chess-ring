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

/**
 * Mirrors a FEN vertically (ranks 1 <-> 8) and swaps piece colors + side to move,
 * allowing reduced-piece endgames to be played natively from Black's seat.
 */
export function flipFenSide(fen: string): string {
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 2) return fen;
  const mirroredRows = parts[0]
    .split('/')
    .reverse()
    .map((row) =>
      row.replace(/[a-zA-Z]/g, (ch) =>
        ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase(),
      ),
    )
    .join('/');
  const nextTurn = parts[1] === 'w' ? 'b' : 'w';
  const rest = parts.slice(2);
  if (rest.length > 0 && rest[0] !== '-') {
    rest[0] = rest[0].replace(/[a-zA-Z]/g, (ch) =>
      ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase(),
    );
  }
  return [mirroredRows, nextTurn, ...rest].join(' ');
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export type QuadrantId = 'a1-d4' | 'e1-h4' | 'a5-d8' | 'e5-h8';

export const QUADRANTS: Array<{
  id: QuadrantId;
  label: string;
  cornerDark: Square;
  cornerLight: Square;
  files: number[];
  ranks: number[];
}> = [
  { id: 'a1-d4', label: 'Bottom-left (a1–d4)', cornerDark: 'a1', cornerLight: 'd1', files: [0, 1, 2, 3], ranks: [0, 1, 2, 3] },
  { id: 'e1-h4', label: 'Bottom-right (e1–h4)', cornerDark: 'e1', cornerLight: 'h1', files: [4, 5, 6, 7], ranks: [0, 1, 2, 3] },
  { id: 'a5-d8', label: 'Top-left (a5–d8)', cornerDark: 'a5', cornerLight: 'd5', files: [0, 1, 2, 3], ranks: [4, 5, 6, 7] },
  { id: 'e5-h8', label: 'Top-right (e5–h8)', cornerDark: 'e5', cornerLight: 'h5', files: [4, 5, 6, 7], ranks: [4, 5, 6, 7] },
];

export type BoardRegionId =
  | 'q1'
  | 'q2'
  | 'lower-half'
  | 'q3'
  | 'q4'
  | 'upper-half'
  | 'full';

export interface BoardRegionInfo {
  id: BoardRegionId;
  label: string;
  rangeLabel: string;
  squares: Square[];
  anchorSquares: Square[];
}

export function getRegionInfo(regionId: BoardRegionId): BoardRegionInfo {
  if (regionId === 'q1') {
    return {
      id: 'q1',
      label: 'Bottom-left corner',
      rangeLabel: 'a1–d4',
      squares: getQuadrantSquares('a1-d4'),
      anchorSquares: ['a1'],
    };
  }
  if (regionId === 'q2') {
    return {
      id: 'q2',
      label: 'Bottom-right corner',
      rangeLabel: 'e1–h4',
      squares: getQuadrantSquares('e1-h4'),
      anchorSquares: ['e1'],
    };
  }
  if (regionId === 'lower-half') {
    return {
      id: 'lower-half',
      label: 'Bottom half',
      rangeLabel: 'a1–h4',
      squares: [...getQuadrantSquares('a1-d4'), ...getQuadrantSquares('e1-h4')],
      anchorSquares: ['a1', 'e1'],
    };
  }
  if (regionId === 'q3') {
    return {
      id: 'q3',
      label: 'Top-left corner',
      rangeLabel: 'a5–d8',
      squares: getQuadrantSquares('a5-d8'),
      anchorSquares: ['a5'],
    };
  }
  if (regionId === 'q4') {
    return {
      id: 'q4',
      label: 'Top-right corner',
      rangeLabel: 'e5–h8',
      squares: getQuadrantSquares('e5-h8'),
      anchorSquares: ['e5'],
    };
  }
  if (regionId === 'upper-half') {
    return {
      id: 'upper-half',
      label: 'Top half',
      rangeLabel: 'a5–h8',
      squares: [...getQuadrantSquares('a5-d8'), ...getQuadrantSquares('e5-h8')],
      anchorSquares: ['a5', 'e5'],
    };
  }
  return {
    id: 'full',
    label: 'Full board',
    rangeLabel: 'a1–h8',
    squares: ALL_SQUARES,
    anchorSquares: ['a1', 'd4', 'e5', 'h8'],
  };
}

export function getQuadrantSquares(qId: QuadrantId): Square[] {
  const q = QUADRANTS.find((x) => x.id === qId) ?? QUADRANTS[0];
  const out: Square[] = [];
  for (const r of q.ranks) {
    for (const f of q.files) {
      out.push(coordsToSquare(f, r)!);
    }
  }
  return out;
}

export function getSquareQuadrant(sq: string): (typeof QUADRANTS)[number] {
  const { file, rank } = squareToCoords(sq);
  const qf = file < 4 ? 0 : 4;
  const qr = rank < 4 ? 0 : 4;
  return QUADRANTS.find((q) => q.files[0] === qf && q.ranks[0] === qr) ?? QUADRANTS[0];
}

export interface VisualAnchorInfo {
  color: 'light' | 'dark';
  anchorLabel: string;
  explanation: string;
  anchorSquares: Square[];
}

/**
 * Returns a visual landmark explanation (diagonals & 4x4 quadrants — never parity arithmetic)
 * so learners anchor square color directly to board geometry.
 */
export function getSquareVisualAnchor(sq: Square): VisualAnchorInfo {
  const { file, rank } = squareToCoords(sq);
  const color = getSquareColor(sq);
  const mainDarkDiag: Square[] = ['a1', 'b2', 'c3', 'd4', 'e5', 'f6', 'g7', 'h8'];
  const mainLightDiag: Square[] = ['h1', 'g2', 'f3', 'e4', 'd5', 'c6', 'b7', 'a8'];

  if (file === rank) {
    return {
      color,
      anchorLabel: 'a1–h8 dark diagonal',
      explanation: `${sq} sits on the main dark diagonal (a1–h8), so it is dark.`,
      anchorSquares: mainDarkDiag,
    };
  }
  if (file + rank === 7) {
    return {
      color,
      anchorLabel: 'h1–a8 light diagonal',
      explanation: `${sq} sits on the main light diagonal (h1–a8), so it is light.`,
      anchorSquares: mainLightDiag,
    };
  }
  if (Math.abs(file - rank) === 1) {
    const neighbor = coordsToSquare(rank, rank)!;
    return {
      color,
      anchorLabel: `Next to ${neighbor} (dark)`,
      explanation: `${sq} sits directly next to ${neighbor} on the dark a1–h8 diagonal, flipping it to light.`,
      anchorSquares: [neighbor, ...mainDarkDiag],
    };
  }
  if (Math.abs(file + rank - 7) === 1) {
    const neighbor = coordsToSquare(7 - rank, rank)!;
    return {
      color,
      anchorLabel: `Next to ${neighbor} (light)`,
      explanation: `${sq} sits directly next to ${neighbor} on the light h1–a8 diagonal, flipping it to dark.`,
      anchorSquares: [neighbor, ...mainLightDiag],
    };
  }

  const q = getSquareQuadrant(sq);
  const relF = file - q.files[0];
  const relR = rank - q.ranks[0];
  if (relF === 0 && relR === 0) {
    return {
      color,
      anchorLabel: `${q.id} corner`,
      explanation: `${sq} is the bottom-left corner of the ${q.id} quadrant — every 4×4 quadrant starts dark.`,
      anchorSquares: [q.cornerDark],
    };
  }
  if (relF === relR) {
    const qDiag = [0, 1, 2, 3].map((i) => coordsToSquare(q.files[0] + i, q.ranks[0] + i)!);
    return {
      color,
      anchorLabel: `${q.id} dark diagonal`,
      explanation: `${sq} lies on the dark diagonal of the ${q.id} quadrant (starting from ${q.cornerDark}).`,
      anchorSquares: qDiag,
    };
  }
  if (relF + relR === 3) {
    const qLightDiag = [0, 1, 2, 3].map((i) => coordsToSquare(q.files[0] + 3 - i, q.ranks[0] + i)!);
    return {
      color,
      anchorLabel: `${q.id} light diagonal`,
      explanation: `${sq} lies on the light diagonal of the ${q.id} quadrant (starting from ${q.cornerLight}).`,
      anchorSquares: qLightDiag,
    };
  }
  const qNeighbor = coordsToSquare(q.files[0] + relR, q.ranks[0] + relR)!;
  const dist = Math.abs(relF - relR);
  return {
    color,
    anchorLabel: `${q.id} quadrant`,
    explanation:
      dist === 1
        ? `${sq} sits one square off ${qNeighbor} (dark in ${q.id}), so it is light.`
        : `${sq} sits two squares from ${qNeighbor} (dark in ${q.id}), keeping the same dark color.`,
    anchorSquares: [q.cornerDark, qNeighbor],
  };
}

/** Returns squares on the diagonal connecting sq1 and sq2 (inclusive), or [] if not on same diagonal. */
export function getDiagonalBetween(sq1: Square, sq2: Square): Square[] {
  if (!areOnSameDiagonal(sq1, sq2)) return [];
  const a = squareToCoords(sq1);
  const b = squareToCoords(sq2);
  const df = Math.sign(b.file - a.file);
  const dr = Math.sign(b.rank - a.rank);
  const out: Square[] = [];
  let f = a.file;
  let r = a.rank;
  while (true) {
    out.push(coordsToSquare(f, r)!);
    if (f === b.file && r === b.rank) break;
    f += df;
    r += dr;
  }
  return out;
}

/** Returns the 4 diagonal ray directions from sq (each array sorted outward, ending at the board edge). */
export function getDiagonalRaysFrom(sq: Square): {
  ne: Square[];
  nw: Square[];
  se: Square[];
  sw: Square[];
  all: Square[];
  edgeEndpoints: Square[];
} {
  const { file, rank } = squareToCoords(sq);
  const trace = (df: number, dr: number): Square[] => {
    const ray: Square[] = [];
    let f = file + df;
    let r = rank + dr;
    while (f >= 0 && f <= 7 && r >= 0 && r <= 7) {
      ray.push(coordsToSquare(f, r)!);
      f += df;
      r += dr;
    }
    return ray;
  };
  const ne = trace(1, 1);
  const nw = trace(-1, 1);
  const se = trace(1, -1);
  const sw = trace(-1, -1);
  const edgeEndpoints = [ne, nw, se, sw]
    .filter((r) => r.length > 0)
    .map((r) => r[r.length - 1]);
  return {
    ne,
    nw,
    se,
    sw,
    all: [sq, ...ne, ...nw, ...se, ...sw],
    edgeEndpoints,
  };
}

export interface RelativeMoveCue {
  from: Square;
  to: Square;
  label: string; // e.g. "3 up", "2 up-right", "up 2, left 1"
  clipKeys: string[]; // offline Neural TTS clip keys
}

/**
 * Describe a legal single-piece move using relative directions from the active chair's viewpoint
 * (never revealing the destination square). When orientation === 'b', "up" moves toward rank 1
 * and "right" moves toward file a, matching the flipped board.
 */
export function describeRelativeMove(
  piece: PieceType,
  from: Square,
  to: Square,
  orientation: Color = 'w',
): RelativeMoveCue {
  const a = squareToCoords(from);
  const b = squareToCoords(to);
  const sign = orientation === 'w' ? 1 : -1;
  const df = (b.file - a.file) * sign;
  const dr = (b.rank - a.rank) * sign;

  if (piece === 'n') {
    const vDir = dr > 0 ? 'up' : 'down';
    const hDir = df > 0 ? 'right' : 'left';
    const vAbs = Math.abs(dr);
    const hAbs = Math.abs(df);
    return {
      from,
      to,
      label: `${vDir} ${vAbs}, ${hDir} ${hAbs}`,
      clipKeys: [`dir_${vDir}`, `num_${vAbs}`, `dir_${hDir}`, `num_${hAbs}`],
    };
  }

  const dist = Math.max(Math.abs(df), Math.abs(dr));
  const distWord = dist === 1 ? 'square' : 'squares';
  const numKey = `num_${Math.min(5, dist)}`;

  if (df === 0) {
    const dir = dr > 0 ? 'up' : 'down';
    return {
      from,
      to,
      label: `${dist} ${distWord} ${dir}`,
      clipKeys: [numKey, distWord, `dir_${dir}`],
    };
  }
  if (dr === 0) {
    const dir = df > 0 ? 'right' : 'left';
    return {
      from,
      to,
      label: `${dist} ${distWord} ${dir}`,
      clipKeys: [numKey, distWord, `dir_${dir}`],
    };
  }
  const v = dr > 0 ? 'up' : 'down';
  const h = df > 0 ? 'right' : 'left';
  return {
    from,
    to,
    label: `${dist} ${distWord} ${v}-${h}`,
    clipKeys: [numKey, distWord, `dir_${v}_${h}`],
  };
}
