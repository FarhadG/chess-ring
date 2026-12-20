import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_SQUARES,
  areOnSameDiagonal,
  areSameColor,
  canKnightReachInTwoMoves,
  describeRelativeMove,
  findShortestPath,
  flipFenSide,
  getCollidingSquares,
  getDiagonalBetween,
  getRegionInfo,
  getSisterSquare,
  getSquareColor,
  getSquareVisualAnchor,
} from '../chessHelpers';
import {
  generateBinaryGeometryQuestion,
  generateBlindAttackCheckTask,
  generateBlindRankTargetTask,
  generateCollidingPiecesTask,
  generateDiagonalRayTraceTask,
  generatePathfinderTask,
  generatePathTraceTask,
  generatePieceFootprintPaintTask,
  generatePieceWalkTask,
  generateSnapshotMemoryTask,
} from '../drillGenerators';
import {
  parseSpokenBinary,
  parseSpokenSquare,
  parseVoiceTurnCommand,
} from '../voiceParser';
import {
  buildVerbalAnchor,
  queryPieceLocations,
  querySquare,
} from '../verbalNarrator';
import { pickFallbackEngineMove } from '../stockfishEngine';
import { sanToClipKeys } from '../../audio/soundEngine';
import { BLIND_PUZZLES } from '../../data/puzzles';
import { MASTER_MINIATURES } from '../../data/miniatures';
import { MINI_GAME_SETUPS } from '../../data/endgames';
import {
  buildDailyRing,
  computeAllDrillSrs,
  computeRingMilestones,
  computeSideBalance,
  DRILL_ORDER,
  getCurrentStepId,
  getDueReviews,
  getNextStepId,
  getRecommendedSide,
  STAGES,
} from '../../data/curriculum';
import {
  decodeSyncCode,
  DEFAULT_SETTINGS,
  encodeSyncCode,
} from '../../storage/db';
import type { SessionRecord } from '../../types/chess';

describe('ChessRing geometry helpers', () => {
  it('computes square colors, anchors, and diagonals accurately', () => {
    expect(getSquareColor('a1')).toBe('dark');
    expect(getSquareColor('h1')).toBe('light');
    expect(getSquareColor('b4')).toBe('dark');
    expect(getSquareColor('e4')).toBe('light');
    expect(areSameColor('a1', 'h8')).toBe(true);
    expect(areOnSameDiagonal('c1', 'h6')).toBe(true);
    expect(getDiagonalBetween('c1', 'f4')).toEqual(['c1', 'd2', 'e3', 'f4']);
    expect(getSisterSquare('a1')).toBe('h8');
    expect(getSisterSquare('d4')).toBe('e5');

    for (const sq of ALL_SQUARES) {
      const anchor = getSquareVisualAnchor(sq);
      expect(anchor.color).toBe(getSquareColor(sq));
      expect(anchor.explanation.toLowerCase()).toContain(anchor.color);
      expect(anchor.anchorSquares.length).toBeGreaterThan(0);
    }
  });

  it('computes knight orbits, shortest paths, relative moves, and collisions', () => {
    expect(canKnightReachInTwoMoves('a1', 'b3')).toBe(false);
    expect(canKnightReachInTwoMoves('a1', 'c1')).toBe(true);
    expect(canKnightReachInTwoMoves('a1', 'e5')).toBe(false);
    expect(canKnightReachInTwoMoves('a1', 'd4')).toBe(true);

    const path = findShortestPath('n', 'a1', 'd4');
    expect(path).not.toBeNull();
    expect(path!.length - 1).toBe(2);

    const relRook = describeRelativeMove('r', 'd4', 'd7');
    expect(relRook.label).toBe('3 squares up');
    const relRookBlack = describeRelativeMove('r', 'd4', 'd7', 'b');
    expect(relRookBlack.label).toBe('3 squares down');
    const relKnight = describeRelativeMove('n', 'g1', 'f3');
    expect(relKnight.label).toBe('up 2, left 1');
    const relKnightBlack = describeRelativeMove('n', 'g8', 'f6', 'b');
    expect(relKnightBlack.label).toBe('up 2, right 1');

    // Mirroring a reduced-piece endgame FEN preserves legality for Black
    const blackKR = flipFenSide('4k3/8/8/8/8/8/8/R3K3 w - - 0 1');
    const cBlack = new Chess(blackKR);
    expect(cBlack.turn()).toBe('b');
    expect(cBlack.get('a8')).toEqual({ type: 'r', color: 'b' });
    expect(cBlack.get('e8')).toEqual({ type: 'k', color: 'b' });
    expect(cBlack.get('e1')).toEqual({ type: 'k', color: 'w' });
    expect(cBlack.moves().length).toBeGreaterThan(10);

    const shared = getCollidingSquares(
      { type: 'n', square: 'b1' },
      { type: 'b', square: 'e5' },
    );
    expect(shared).toContain('c3');
  });
});

describe('Curated puzzles, miniatures, endgames, and generators integrity', () => {
  it('validates all BLIND_PUZZLES with chess.js', () => {
    expect(BLIND_PUZZLES.length).toBeGreaterThanOrEqual(24);
    for (const p of BLIND_PUZZLES) {
      const c = new Chess(p.fen);
      for (const setup of p.setupMoves) {
        const mv = c.move(setup);
        expect(mv, `Setup move ${setup} failed in ${p.id}`).not.toBeNull();
      }
      for (const sol of p.solutionSans) {
        const clone = new Chess(c.fen());
        const mv = clone.move(sol);
        expect(mv, `Solution ${sol} failed in ${p.id}`).not.toBeNull();
        if (sol.endsWith('#')) {
          expect(clone.isCheckmate(), `Expected checkmate for ${sol} in ${p.id}`).toBe(true);
        }
      }
    }
  });

  it('validates all MASTER_MINIATURES moves and active checks', () => {
    expect(MASTER_MINIATURES.length).toBeGreaterThanOrEqual(8);
    for (const game of MASTER_MINIATURES) {
      const c = new Chess();
      for (let i = 0; i < game.moves.length; i++) {
        const mv = c.move(game.moves[i]);
        expect(mv, `Move ${game.moves[i]} failed in ${game.id}`).not.toBeNull();
        const check = game.checks.find((ch) => ch.afterPly === i + 1);
        if (check && check.answerType === 'san') {
          const clone = new Chess(c.fen());
          expect(clone.move(check.expected)).not.toBeNull();
        }
      }
    }
  });

  it('validates all MINI_GAME_SETUPS and Ring 1–3 generators', () => {
    for (const setup of MINI_GAME_SETUPS) {
      expect(new Chess(setup.fen).moves().length).toBeGreaterThan(0);
    }
    expect(generateBinaryGeometryQuestion('same-diagonal', {}).squares).toHaveLength(2);
    expect(generateDiagonalRayTraceTask().raySquares.length).toBeGreaterThanOrEqual(2);
    expect(generatePieceFootprintPaintTask('n').targets.length).toBeGreaterThanOrEqual(4);
    expect(generateBlindAttackCheckTask('b').raySquares.length).toBeGreaterThan(0);
    expect(generateBlindRankTargetTask('n').validSquares.length).toBeGreaterThan(0);

    const walk = generatePieceWalkTask('n', 3);
    expect(walk.steps).toHaveLength(4);
    expect(walk.cues).toHaveLength(3);

    expect(generatePathfinderTask('safe-navigation', 'n', 1).optimalMoves).toBeGreaterThanOrEqual(2);
    expect(generateCollidingPiecesTask().validSquares.length).toBeGreaterThanOrEqual(1);

    const snap = generateSnapshotMemoryTask(5);
    expect(snap.probes).toHaveLength(3);
  });
});

describe('Voice parser, verbal narrator, audio sprite, and 6-Ring 3-tier SRS', () => {
  it('parses spoken squares, binary answers, moves, and lifeline commands', () => {
    expect(parseSpokenSquare('sea four')).toBe('c4');
    expect(parseSpokenSquare('before')).toBe('b4');
    expect(parseSpokenBinary('light square', 'color')).toBe(true);
    expect(parseSpokenBinary('yes same diagonal', 'yesno')).toBe(true);

    const startFen = new Chess().fen();
    const m1 = parseVoiceTurnCommand('knight f3', startFen);
    expect(m1.kind).toBe('move');
    if (m1.kind === 'move') expect(m1.san).toBe('Nf3');
    expect(parseVoiceTurnCommand('give me a recap', startFen).kind).toBe('recap');
    expect(parseVoiceTurnCommand('where are the knights', startFen)).toEqual({
      kind: 'query_piece',
      piece: 'n',
    });
  });

  it('generates accurate verbal anchors, queries, and fallback moves', () => {
    const startFen = new Chess().fen();
    expect(buildVerbalAnchor(startFen).kingSafety).toContain('e1');
    expect(querySquare(startFen, 'd1')).toContain('White Queen');
    expect(queryPieceLocations(startFen, 'n')).toContain('g1');
    expect(pickFallbackEngineMove(startFen, 700)).toMatch(/^[a-h][1-8][a-h][1-8]/);
  });

  it('maps SAN moves and directional walk cues to real keys in notation-sprite.json', () => {
    const manifestPath = path.resolve(process.cwd(), 'public/audio/notation-sprite.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as {
      clips: Record<string, [number, number]>;
    };

    for (const san of ['e4', 'Nf3', 'Bxf7+', 'O-O', 'O-O-O', 'Nbd2', 'e8=Q#']) {
      for (const k of sanToClipKeys(san)) {
        expect(manifest.clips[k], `Missing SAN clip: ${k}`).toBeDefined();
      }
    }

    for (const piece of ['r', 'b', 'n'] as const) {
      const walk = generatePieceWalkTask(piece, 3);
      for (const cue of walk.cues) {
        for (const k of cue.clipKeys) {
          expect(manifest.clips[k], `Missing directional clip: ${k}`).toBeDefined();
        }
      }
    }
  });

  it('enforces the 28-step Notation -> Overlapping Path Trace -> Blind progression, region scoping, and SRS boxes', () => {
    expect(STAGES).toHaveLength(6);
    expect(DRILL_ORDER).toHaveLength(28);
    expect(DRILL_ORDER[0]).toBe('board-notation');
    expect(DRILL_ORDER[1]).toBe('q1-board');
    expect(DRILL_ORDER[2]).toBe('q1-blind');
    expect(DRILL_ORDER[3]).toBe('q2-board');
    expect(DRILL_ORDER[4]).toBe('half-blind');
    expect(DRILL_ORDER[5]).toBe('q3-board');
    expect(DRILL_ORDER[6]).toBe('q3-blind');
    expect(DRILL_ORDER[7]).toBe('q4-board');
    expect(DRILL_ORDER[8]).toBe('upper-half-blind');
    expect(DRILL_ORDER[9]).toBe('full-board');
    expect(DRILL_ORDER[10]).toBe('full-blind');
    expect(DRILL_ORDER[27]).toBe('blindfold-game');
    expect(getNextStepId('board-notation')).toBe('q1-board');
    expect(getNextStepId('q1-board')).toBe('q1-blind');
    expect(getNextStepId('half-blind')).toBe('q3-board');
    expect(getNextStepId('upper-half-blind')).toBe('full-board');
    expect(getNextStepId('blindfold-game')).toBeNull();

    // Verify region slicing strictly constrains blind prompts & overlapping path traces
    const q1 = getRegionInfo('q1');
    const q3 = getRegionInfo('q3');
    const q4 = getRegionInfo('q4');
    const lowerHalf = getRegionInfo('lower-half');
    const upperHalf = getRegionInfo('upper-half');
    expect(q1.squares).toHaveLength(16);
    expect(q3.squares).toHaveLength(16);
    expect(q4.squares).toHaveLength(16);
    expect(lowerHalf.squares).toHaveLength(32);
    expect(upperHalf.squares).toHaveLength(32);
    for (let i = 0; i < 30; i++) {
      expect(q1.squares).toContain(generateBinaryGeometryQuestion('square-colors', {}, q1.squares).squares[0]);
      expect(q3.squares).toContain(generateBinaryGeometryQuestion('square-colors', {}, q3.squares).squares[0]);
      expect(q4.squares).toContain(generateBinaryGeometryQuestion('square-colors', {}, q4.squares).squares[0]);
      expect(lowerHalf.squares).toContain(generateBinaryGeometryQuestion('square-colors', {}, lowerHalf.squares).squares[0]);
      expect(upperHalf.squares).toContain(generateBinaryGeometryQuestion('square-colors', {}, upperHalf.squares).squares[0]);
    }

    // Verify overlapping path trace stays inside its region, takes legal 1-square King steps, and chains across prompts
    const visited = new Set<string>();
    let prevTarget: (typeof ALL_SQUARES)[number] | undefined;
    for (let t = 0; t < 12; t++) {
      const trace = generatePathTraceTask('q1', visited, prevTarget, 3);
      expect(trace.steps).toHaveLength(4);
      expect(new Set(trace.steps).size).toBe(4);
      expect(trace.targetColor).toBe(getSquareColor(trace.target));
      if (t === 0) {
        expect(trace.start).toBe('a1');
        expect(trace.overlapSquare).toBeNull();
      } else {
        expect(trace.overlapSquare).toBe(trace.start);
        expect(visited.has(trace.start)).toBe(true);
      }
      for (let k = 0; k < trace.steps.length; k++) {
        expect(q1.squares).toContain(trace.steps[k]);
        if (k > 0) {
          const prev = trace.steps[k - 1];
          const curr = trace.steps[k];
          const df = Math.abs(curr.charCodeAt(0) - prev.charCodeAt(0));
          const dr = Math.abs(curr.charCodeAt(1) - prev.charCodeAt(1));
          expect(Math.max(df, dr)).toBe(1);
        }
        visited.add(trace.steps[k]);
      }
      prevTarget = trace.target;
    }
    // 12 overlapping traces in a 16-square quadrant should map nearly the whole quadrant
    expect(visited.size).toBeGreaterThanOrEqual(14);

    const dayMs = 24 * 60 * 60 * 1000;
    const day1 = new Date('2026-12-19T10:00:00Z').getTime();

    // Fresh Day 1: Step 1 (board-notation) is current; Step 2 (q1-board) is locked
    expect(getCurrentStepId([])).toBe('board-notation');
    const emptyRing = buildDailyRing([], day1);
    expect(emptyRing.filter((b) => b.kind !== 'locked').map((b) => b.drillId)).toEqual([
      'board-notation',
    ]);
    expect(emptyRing.some((b) => b.drillId === 'q1-board' && b.kind === 'locked')).toBe(true);

    const mk = (
      drillId: SessionRecord['drillId'],
      stage: SessionRecord['stage'],
      at: number,
      accuracy: number,
      avgResponseMs = 1300,
    ): SessionRecord => ({
      id: `${drillId}-${at}`,
      drillId,
      stage,
      startedAt: at - 45_000,
      completedAt: at,
      durationSec: 45,
      attempts: 16,
      correct: Math.round(16 * accuracy),
      accuracy,
      avgResponseMs,
    });

    // Fail Step 1 (70% < 85%) -> still on Step 1; Step 2 stays locked
    const fail1 = mk('board-notation', 1, day1, 0.7, 1700);
    const afterFail = computeAllDrillSrs([fail1], day1);
    expect(afterFail['board-notation'].mastered).toBe(false);
    expect(afterFail['q1-board'].unlocked).toBe(false);

    // Pass Step 1 (90%) -> completes Step 1 into SRS Box 1 (1d) and unlocks Step 2 (q1-board)
    const pass1 = mk('board-notation', 1, day1 + 60_000, 0.9, 1400);
    const afterPass1 = computeAllDrillSrs([fail1, pass1], day1 + 120_000);
    expect(afterPass1['board-notation'].mastered).toBe(true);
    expect(afterPass1['board-notation'].box).toBe(1);
    expect(afterPass1['board-notation'].intervalDays).toBe(1);
    expect(afterPass1['q1-board'].unlocked).toBe(true);
    expect(getCurrentStepId([fail1, pass1])).toBe('q1-board');

    // Day 2: Step 1 surfaces in due spaced reviews
    const day2 = day1 + dayMs;
    const dueDay2 = getDueReviews([fail1, pass1], day2);
    expect(dueDay2.map((d) => d.drillId)).toEqual(['board-notation']);

    // Pass Day 2 review -> Box 2 (3d); lapse on Day 5 -> back to Box 1 (1d)
    const rev1 = mk('board-notation', 1, day2 + 60_000, 0.95, 1300);
    const afterBox2 = computeAllDrillSrs([fail1, pass1, rev1], day2 + 120_000);
    expect(afterBox2['board-notation'].box).toBe(2);
    expect(afterBox2['board-notation'].intervalDays).toBe(3);

    const day5 = day2 + 3 * dayMs;
    const lapse = mk('board-notation', 1, day5 + 60_000, 0.65, 2400);
    const afterLapse = computeAllDrillSrs([fail1, pass1, rev1, lapse], day5 + 120_000);
    expect(afterLapse['board-notation'].box).toBe(1);

    // Passing Step 11 (full-blind) closes Stage 1 milestone and unlocks Stage 2 (rook-vision)
    const s11 = mk('full-blind', 1, day1 + 500_000, 0.9, 1500);
    const afterS11 = computeAllDrillSrs([pass1, s11], day1 + 600_000);
    expect(afterS11['rook-vision'].unlocked).toBe(true);
    const milestones = computeRingMilestones([pass1, s11], '2026-12-19');
    expect(milestones[0].closed).toBe(true);
    expect(milestones[0].dayClosed).toBe(1);

    // Smart perspective progression: White first -> Black after White pass -> Random after both
    expect(getRecommendedSide('board-notation', [])).toBe('w');
    expect(getRecommendedSide('opening-sprint', [])).toBe('w');
    const passWhiteSprint: SessionRecord = {
      ...mk('opening-sprint', 3, day1, 0.9, 2000),
      perspective: 'w',
    };
    expect(getRecommendedSide('opening-sprint', [passWhiteSprint])).toBe('b');
    const passBlackSprint: SessionRecord = {
      ...mk('opening-sprint', 3, day2, 0.9, 2000),
      perspective: 'b',
    };
    expect(getRecommendedSide('opening-sprint', [passWhiteSprint, passBlackSprint])).toBe('random');
    expect(computeSideBalance([passWhiteSprint, passBlackSprint]).blackSharePct).toBe(50);
  });

  it('roundtrips clipboard sync codes cleanly', () => {
    const bundle = {
      version: 1 as const,
      exportedAt: '2026-12-19T12:00:00.000Z',
      settings: DEFAULT_SETTINGS,
      sessions: [],
      squareStats: {},
    };
    const code = encodeSyncCode(bundle);
    expect(code.startsWith('CR1:')).toBe(true);
    expect(decodeSyncCode(code).version).toBe(1);
  });
});
