import { Chess, type Square } from 'chess.js';
import type { Color, PieceType, SquareStat } from '../types/chess';
import {
  ALL_SQUARES,
  areOnSameDiagonal,
  areSameColor,
  canKnightReachInTwoMoves,
  describeRelativeMove,
  findShortestPath,
  getCollidingSquares,
  getDiagonalRaysFrom,
  getPieceName,
  pieceAttackSquares,
  pieceReachableSquares,
  squareToCoords,
  type RelativeMoveCue,
} from './chessHelpers';

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** Weighted square picker that prioritizes slower or lower-accuracy squares for spaced repetition. */
export function pickAdaptiveSquare(
  squareStats: Record<string, SquareStat>,
  exclude?: string,
  allowedPool?: readonly Square[],
): Square {
  const source = allowedPool && allowedPool.length > 0 ? allowedPool : ALL_SQUARES;
  const pool = source.filter((s) => s !== exclude);
  const candidates = pool.length > 0 ? pool : [...source];
  const weights = candidates.map((sq) => {
    const st = squareStats[sq];
    if (!st || st.attempts === 0) return 2.2;
    const acc = st.correct / st.attempts;
    const avgMs = st.totalMs / st.attempts;
    const errorBoost = (1 - acc) * 5;
    const speedBoost = Math.min(3, Math.max(0, (avgMs - 1000) / 1000));
    return 1 + errorBoost + speedBoost;
  });

  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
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
  allowedPool?: readonly Square[],
  excludeSquare?: string,
): BinaryGeometryQuestion {
  const source = allowedPool && allowedPool.length > 0 ? allowedPool : ALL_SQUARES;

  if (type === 'square-colors') {
    const sq = pickAdaptiveSquare(squareStats, excludeSquare, source);
    const isLight = areSameColor(sq, 'h1');
    return {
      promptType: type,
      squares: [sq],
      expected: isLight,
      explanation: `${sq} is a ${isLight ? 'light' : 'dark'} square.`,
    };
  }

  if (type === 'same-color') {
    const s1 = pickAdaptiveSquare(squareStats, excludeSquare, source);
    const wantSame = Math.random() < 0.5;
    const candidates = source.filter(
      (s) => s !== s1 && areSameColor(s1, s) === wantSame,
    );
    const s2 = pickRandom(candidates.length > 0 ? candidates : ALL_SQUARES.filter((s) => s !== s1));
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
    const s1 = pickAdaptiveSquare(squareStats, excludeSquare, source);
    const wantSame = Math.random() < 0.5;
    const candidates = source.filter(
      (s) => s !== s1 && areOnSameDiagonal(s1, s) === wantSame,
    );
    const pool = candidates.length > 0 ? candidates : ALL_SQUARES.filter((s) => s !== s1 && areOnSameDiagonal(s1, s) === wantSame);
    const sameColorFalse = pool.filter((s) => areSameColor(s1, s));
    const s2 =
      !wantSame && sameColorFalse.length > 0 && Math.random() < 0.75
        ? pickRandom(sameColorFalse)
        : pickRandom(pool);
    return {
      promptType: type,
      squares: [s1, s2],
      expected: wantSame,
      explanation: wantSame
        ? `A bishop connects ${s1} and ${s2} in one move.`
        : `${s1} and ${s2} do not lie on the same diagonal.`,
    };
  }

  // two-knights
  const s1 = pickAdaptiveSquare(squareStats, excludeSquare, source);
  const wantReachable = Math.random() < 0.5;
  const candidates = source.filter(
    (s) => s !== s1 && canKnightReachInTwoMoves(s1, s) === wantReachable,
  );
  const s2 = pickRandom(candidates.length > 0 ? candidates : ALL_SQUARES.filter((s) => s !== s1));
  return {
    promptType: type,
    squares: [s1, s2],
    expected: wantReachable,
    explanation: wantReachable
      ? `A knight reaches ${s2} from ${s1} in 2 moves.`
      : `A knight cannot reach ${s2} from ${s1} in exactly 2 moves.`,
  };
}

// --- Step 1.4 Tier 1: Wireframe Diagonal Ray Trace ---

export interface DiagonalRayTraceTask {
  source: Square;
  direction: 'up-right' | 'up-left' | 'down-right' | 'down-left';
  raySquares: Square[];
  edgeSquare: Square;
}

export function generateDiagonalRayTraceTask(orientation: Color = 'w'): DiagonalRayTraceTask {
  // Screen-relative directions flip 180° when viewing from Black's seat
  const dirs: Array<{
    key: 'ne' | 'nw' | 'se' | 'sw';
    label: DiagonalRayTraceTask['direction'];
  }> =
    orientation === 'w'
      ? [
          { key: 'ne', label: 'up-right' },
          { key: 'nw', label: 'up-left' },
          { key: 'se', label: 'down-right' },
          { key: 'sw', label: 'down-left' },
        ]
      : [
          { key: 'sw', label: 'up-right' },
          { key: 'se', label: 'up-left' },
          { key: 'nw', label: 'down-right' },
          { key: 'ne', label: 'down-left' },
        ];

  for (let i = 0; i < 100; i++) {
    const sq = pickRandom(ALL_SQUARES);
    const rays = getDiagonalRaysFrom(sq);
    const viable = dirs.filter((d) => rays[d.key].length >= 2);
    if (viable.length === 0) continue;
    const chosen = pickRandom(viable);
    const raySquares = rays[chosen.key];
    return {
      source: sq,
      direction: chosen.label,
      raySquares,
      edgeSquare: raySquares[raySquares.length - 1],
    };
  }
  return {
    source: 'c3',
    direction: 'up-right',
    raySquares: ['d4', 'e5', 'f6', 'g7', 'h8'],
    edgeSquare: 'h8',
  };
}

// --- Step 2.1: Piece Footprints (Paint Reach, Blind Attack Check, Blind Rank Target) ---

export interface PieceFootprintPaintTask {
  piece: PieceType;
  square: Square;
  targets: Square[]; // exact reachable squares to paint (constrained for Rook/Queen if large)
  prompt: string;
}

export function generatePieceFootprintPaintTask(
  piece: PieceType,
): PieceFootprintPaintTask {
  // Keep Knight / Bishop / Rook interior so orbits are vivid and clean
  const interior = ALL_SQUARES.filter((s) => {
    const { file, rank } = squareToCoords(s);
    return file >= 1 && file <= 6 && rank >= 1 && rank <= 6;
  });
  const sq = pickRandom(interior);
  const allTargets = pieceReachableSquares(piece, sq);

  if (piece === 'n') {
    return {
      piece,
      square: sq,
      targets: allTargets,
      prompt: `Tap all ${allTargets.length} squares a Knight on ${sq} attacks.`,
    };
  }
  if (piece === 'b') {
    return {
      piece,
      square: sq,
      targets: allTargets,
      prompt: `Tap all ${allTargets.length} diagonal squares a Bishop on ${sq} controls.`,
    };
  }
  // Rook: tap all squares on its rank or file? Actually full 14 is fun, or cap to same-rank/file if desired;
  // 14 rook squares is quick to tap and super reinforcing!
  return {
    piece,
    square: sq,
    targets: allTargets,
    prompt: `Tap all ${allTargets.length} squares a ${getPieceName(piece)} on ${sq} controls.`,
  };
}

export interface BlindAttackCheckTask {
  piece: PieceType;
  from: Square;
  target: Square;
  canAttack: boolean;
  raySquares: Square[];
  explanation: string;
}

export function generateBlindAttackCheckTask(piece: PieceType): BlindAttackCheckTask {
  const from = pickRandom(ALL_SQUARES);
  const legal = pieceReachableSquares(piece, from);
  const wantHit = Math.random() < 0.5 && legal.length > 0;
  let target: Square;

  if (wantHit) {
    target = pickRandom(legal);
  } else {
    // Pick plausible near-miss square (distance <= 3 from `from`)
    const a = squareToCoords(from);
    const nearMisses = ALL_SQUARES.filter((s) => {
      if (s === from || legal.includes(s)) return false;
      const b = squareToCoords(s);
      return Math.abs(a.file - b.file) <= 3 && Math.abs(a.rank - b.rank) <= 3;
    });
    target = nearMisses.length > 0 ? pickRandom(nearMisses) : pickRandom(ALL_SQUARES.filter((s) => s !== from && !legal.includes(s)));
  }

  return {
    piece,
    from,
    target,
    canAttack: wantHit,
    raySquares: legal,
    explanation: wantHit
      ? `Yes — a ${getPieceName(piece)} on ${from} attacks ${target} in one move.`
      : `No — a ${getPieceName(piece)} on ${from} does not attack ${target}.`,
  };
}

export interface BlindRankTargetTask {
  piece: PieceType;
  from: Square;
  targetRank: string; // '1'..'8'
  validSquares: Square[];
  prompt: string;
}

export function generateBlindRankTargetTask(piece: PieceType): BlindRankTargetTask {
  for (let i = 0; i < 120; i++) {
    const from = pickRandom(ALL_SQUARES);
    const legal = pieceReachableSquares(piece, from);
    const byRank = new Map<string, Square[]>();
    for (const sq of legal) {
      const r = sq[1];
      if (r === from[1]) continue; // force a rank change
      byRank.set(r, [...(byRank.get(r) ?? []), sq]);
    }
    const entries = [...byRank.entries()].filter(([, sqs]) => sqs.length >= 1 && sqs.length <= 2);
    if (entries.length === 0) continue;
    const [rank, validSquares] = pickRandom(entries);
    return {
      piece,
      from,
      targetRank: rank,
      validSquares,
      prompt: `${getPieceName(piece)} on ${from} — name a square it can reach on rank ${rank}.`,
    };
  }
  return {
    piece: 'n',
    from: 'c3',
    targetRank: '5',
    validSquares: ['b5', 'd5'],
    prompt: 'Knight on c3 — name a square it can reach on rank 5.',
  };
}

// --- Step 2.2: Directional Piece Walk (TRUE mental movement via relative directions!) ---

export interface PieceWalkTask {
  piece: PieceType;
  start: Square;
  steps: Square[]; // includes start at index 0
  cues: RelativeMoveCue[]; // relative directional cues ("3 squares up", "up 2, left 1")
  moveDeltas: string[]; // legacy landing squares kept for replay display
}

export function generatePieceWalkTask(
  piece: PieceType,
  stepCount: number,
  orientation: Color = 'w',
): PieceWalkTask {
  const start = pickRandom(ALL_SQUARES);
  const steps: Square[] = [start];
  const cues: RelativeMoveCue[] = [];

  for (let i = 0; i < stepCount; i++) {
    const curr = steps[steps.length - 1];
    const prev = steps.length > 1 ? steps[steps.length - 2] : null;
    const a = squareToCoords(curr);
    // Keep sliding move distances <= 5 so every step has a crisp neural audio clip ("one".."five")
    let nexts = pieceReachableSquares(piece, curr).filter((s) => {
      if (s === prev) return false;
      const b = squareToCoords(s);
      const dist = Math.max(Math.abs(b.file - a.file), Math.abs(b.rank - a.rank));
      return dist <= 5;
    });
    if (nexts.length === 0) {
      nexts = pieceReachableSquares(piece, curr);
    }
    const next = pickRandom(nexts);
    steps.push(next);
    cues.push(describeRelativeMove(piece, curr, next, orientation));
  }

  return {
    piece,
    start,
    steps,
    cues,
    moveDeltas: steps.slice(1),
  };
}

// --- Step 2.3 & 2.4: Pathfinder & Safe Navigation ---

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

    const minMoves = 2;
    const maxMoves = piece === 'n' ? 4 : 3;
    if (moves < minMoves || moves > maxMoves) continue;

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

  return {
    mode,
    piece: 'n',
    start: 'b1',
    target: 'e4',
    enemies: mode === 'safe-navigation' ? [{ type: 'r', square: 'c8' }] : [],
    attackedSquares:
      mode === 'safe-navigation'
        ? new Set([
            'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8',
            'a8', 'b8', 'd8', 'e8', 'f8', 'g8', 'h8',
          ])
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

// --- Step 3.1: Snapshot Memory (Frozen 4–6 piece position + 3 factual probes) ---

export interface SnapshotProbe {
  kind: 'locate-piece' | 'identify-square' | 'is-attacked';
  question: string;
  answerType: 'square' | 'piece' | 'yesno';
  expected: string; // e.g. 'd8', 'rook', 'yes'
  explanation: string;
}

export interface SnapshotMemoryTask {
  fen: string;
  pieces: Array<{ square: Square; type: PieceType; color: Color }>;
  probes: SnapshotProbe[];
}

const SNAPSHOT_TEMPLATES: string[] = [
  '4k3/8/3r4/8/2B5/5N2/8/4K3 w - - 0 1',
  '6k1/5p2/8/3n4/4R3/8/5P2/6K1 w - - 0 1',
  '2r3k1/8/4b3/8/3N4/2B5/8/6K1 w - - 0 1',
  '4k3/2p5/5n2/8/2Q5/8/5P2/2R3K1 w - - 0 1',
  '5rk1/6p1/3b4/8/4N3/1B6/6P1/5RK1 w - - 0 1',
  '3qk3/8/2n5/4B3/8/3R4/8/4K3 w - - 0 1',
  '6k1/3r4/5n2/2b5/8/2N2B2/3R4/6K1 w - - 0 1',
  '1r4k1/5p2/2q5/8/3B4/5N2/5P2/1R4K1 w - - 0 1',
];

export function generateSnapshotMemoryTask(targetPieceCount = 5): SnapshotMemoryTask {
  // Filter templates close to requested piece count
  const candidates = SNAPSHOT_TEMPLATES.map((fen) => {
    const c = new Chess(fen);
    const pieces: Array<{ square: Square; type: PieceType; color: Color }> = [];
    for (const row of c.board()) {
      for (const cell of row) {
        if (cell) pieces.push({ square: cell.square, type: cell.type, color: cell.color });
      }
    }
    return { fen, c, pieces };
  }).sort(
    (a, b) =>
      Math.abs(a.pieces.length - targetPieceCount) -
      Math.abs(b.pieces.length - targetPieceCount),
  );

  const chosen = pickRandom(candidates.slice(0, 4));
  const { fen, c, pieces } = chosen;
  const nonKings = pieces.filter((p) => p.type !== 'k');
  const shuffled = [...nonKings].sort(() => Math.random() - 0.5);

  const probes: SnapshotProbe[] = [];

  // Probe 1: Locate a unique piece by side & type
  const uniquePiece =
    shuffled.find(
      (p) =>
        pieces.filter((x) => x.color === p.color && x.type === p.type).length === 1,
    ) ?? shuffled[0];
  if (uniquePiece) {
    const side = uniquePiece.color === 'w' ? 'White' : 'Black';
    const name = getPieceName(uniquePiece.type).toLowerCase();
    probes.push({
      kind: 'locate-piece',
      question: `Where is ${side}’s ${name}?`,
      answerType: 'square',
      expected: uniquePiece.square,
      explanation: `${side}’s ${name} sits on ${uniquePiece.square}.`,
    });
  }

  // Probe 2: Identify which piece sits on a specific square
  const idTarget = shuffled.find((p) => p.square !== uniquePiece?.square) ?? shuffled[0];
  if (idTarget) {
    const side = idTarget.color === 'w' ? 'White' : 'Black';
    const name = getPieceName(idTarget.type).toLowerCase();
    probes.push({
      kind: 'identify-square',
      question: `Which piece type occupies ${idTarget.square}?`,
      answerType: 'piece',
      expected: name,
      explanation: `${idTarget.square} holds a ${side} ${name}.`,
    });
  }

  // Probe 3: Tactical awareness (is a specific piece attacked by the opponent?)
  const attTarget =
    shuffled.find(
      (p) => p.square !== uniquePiece?.square && p.square !== idTarget?.square,
    ) ?? shuffled[0];
  if (attTarget) {
    const opp: Color = attTarget.color === 'w' ? 'b' : 'w';
    const attacked = c.isAttacked(attTarget.square, opp);
    const side = attTarget.color === 'w' ? 'White' : 'Black';
    const oppSide = opp === 'w' ? 'White' : 'Black';
    probes.push({
      kind: 'is-attacked',
      question: `Is the ${side} ${getPieceName(attTarget.type).toLowerCase()} on ${attTarget.square} currently attacked by ${oppSide}?`,
      answerType: 'yesno',
      expected: attacked ? 'yes' : 'no',
      explanation: attacked
        ? `Yes — ${oppSide} attacks ${attTarget.square}.`
        : `No — ${attTarget.square} is not attacked by ${oppSide}.`,
    });
  }

  return { fen, pieces, probes };
}
