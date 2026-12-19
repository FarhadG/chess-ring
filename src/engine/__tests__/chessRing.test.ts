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
  getCollidingSquares,
  getDiagonalBetween,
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
    const relKnight = describeRelativeMove('n', 'g1', 'f3');
    expect(relKnight.label).toBe('up 2, left 1');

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

  it('enforces 3-tier progression, Ring Capstones, SRS boxes, and milestones', () => {
    expect(STAGES).toHaveLength(6);
    const dayMs = 24 * 60 * 60 * 1000;
    const day1 = new Date('2026-12-19T10:00:00Z').getTime();

    // Day 1 empty: ONLY 1.1 coordinates (T1) actionable; 1.2 color-map locked preview
    const emptyRing = buildDailyRing([], day1);
    const actionable = emptyRing.filter((b) => b.kind !== 'locked');
    expect(actionable.map((b) => b.drillId)).toEqual(['coordinates']);
    expect(actionable[0].targetTier).toBe(1);
    expect(emptyRing.some((b) => b.drillId === 'color-map' && b.kind === 'locked')).toBe(true);

    const mk = (
      drillId: SessionRecord['drillId'],
      stage: SessionRecord['stage'],
      tier: SessionRecord['tier'],
      at: number,
      accuracy: number,
      avgResponseMs = 1300,
    ): SessionRecord => ({
      id: `${drillId}-${tier}-${at}`,
      drillId,
      stage,
      tier,
      startedAt: at - 45_000,
      completedAt: at,
      durationSec: 45,
      attempts: 20,
      correct: Math.round(20 * accuracy),
      accuracy,
      avgResponseMs,
    });

    // Pass Tier 1 of coordinates -> stays focused on coordinates Tier 2; color-map still locked
    const t1 = mk('coordinates', 1, 1, day1, 0.9, 1700);
    const afterT1 = computeAllDrillSrs([t1], day1);
    expect(afterT1.coordinates.tiersCompleted[1]).toBe(true);
    expect(afterT1.coordinates.recommendedTier).toBe(2);
    expect(afterT1['color-map'].unlocked).toBe(false);

    // Pass Tier 2 of coordinates -> unlocks color-map, advances coordinates to Tier 3
    const t2 = mk('coordinates', 1, 2, day1 + 60_000, 0.85, 1900);
    const afterT2 = computeAllDrillSrs([t1, t2], day1 + 120_000);
    expect(afterT2.coordinates.passedUnlockGate).toBe(true);
    expect(afterT2.coordinates.recommendedTier).toBe(3);
    expect(afterT2['color-map'].unlocked).toBe(true);
    expect(afterT2.coordinates.mastered).toBe(false);

    // Pass Tier 3 of coordinates -> graduates to SRS Box 1 (1d)
    const t3 = mk('coordinates', 1, 3, day1 + 180_000, 0.95, 1400);
    const afterT3 = computeAllDrillSrs([t1, t2, t3], day1 + 240_000);
    expect(afterT3.coordinates.mastered).toBe(true);
    expect(afterT3.coordinates.box).toBe(1);
    expect(afterT3.coordinates.intervalDays).toBe(1);

    // Day 2: coordinates due for spaced review -> surfaces first in Today's Ring
    const day2 = day1 + dayMs;
    const day2Ring = buildDailyRing([t1, t2, t3], day2);
    expect(day2Ring[0].drillId).toBe('coordinates');
    expect(day2Ring[0].kind).toBe('review');

    // Pass Day 2 review -> Box 2 (3d); lapse on Day 5 -> back to Box 1 (1d)
    const rev1 = mk('coordinates', 1, 3, day2 + 60_000, 0.95, 1300);
    const afterBox2 = computeAllDrillSrs([t1, t2, t3, rev1], day2 + 120_000);
    expect(afterBox2.coordinates.box).toBe(2);
    expect(afterBox2.coordinates.intervalDays).toBe(3);

    const day5 = day2 + 3 * dayMs;
    const lapse = mk('coordinates', 1, 3, day5 + 60_000, 0.65, 2400);
    const afterLapse = computeAllDrillSrs([t1, t2, t3, rev1, lapse], day5 + 120_000);
    expect(afterLapse.coordinates.box).toBe(1);

    // Closing Ring 1 Capstone unlocks Ring 2 (piece-footprints) and records Day 1 milestone
    const cap1 = mk('ring-1-capstone', 1, 3, day1 + 500_000, 0.93, 1500);
    const afterCap = computeAllDrillSrs([t1, t2, t3, cap1], day1 + 600_000);
    expect(afterCap['piece-footprints'].unlocked).toBe(true);
    const milestones = computeRingMilestones([t1, t2, t3, cap1], '2026-12-19');
    expect(milestones[0].closed).toBe(true);
    expect(milestones[0].dayClosed).toBe(1);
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
