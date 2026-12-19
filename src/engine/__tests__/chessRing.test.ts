import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_SQUARES,
  areOnSameDiagonal,
  areSameColor,
  canKnightReachInTwoMoves,
  findShortestPath,
  getCollidingSquares,
  getSisterSquare,
  getSquareColor,
  getSquareVisualAnchor,
} from '../chessHelpers';
import {
  generateBinaryGeometryQuestion,
  generateCollidingPiecesTask,
  generatePathfinderTask,
  generatePieceWalkTask,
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
  STAGES,
} from '../../data/curriculum';
import {
  decodeSyncCode,
  DEFAULT_SETTINGS,
  encodeSyncCode,
} from '../../storage/db';
import type { SessionRecord } from '../../types/chess';

describe('ChessRing geometry helpers', () => {
  it('computes square colors accurately', () => {
    expect(getSquareColor('a1')).toBe('dark');
    expect(getSquareColor('h1')).toBe('light');
    expect(getSquareColor('a8')).toBe('light');
    expect(getSquareColor('h8')).toBe('dark');
    expect(getSquareColor('b4')).toBe('dark');
    expect(getSquareColor('e4')).toBe('light');
    expect(areSameColor('a1', 'h8')).toBe(true);
    expect(areSameColor('a1', 'a2')).toBe(false);
  });

  it('computes diagonals and sister squares', () => {
    expect(areOnSameDiagonal('a1', 'h8')).toBe(true);
    expect(areOnSameDiagonal('c1', 'h6')).toBe(true);
    expect(areOnSameDiagonal('c1', 'h5')).toBe(false);
    expect(getSisterSquare('a1')).toBe('h8');
    expect(getSisterSquare('d4')).toBe('e5');
    expect(getSisterSquare('b7')).toBe('g2');
  });

  it('computes knight 2-move reachability and shortest paths', () => {
    expect(canKnightReachInTwoMoves('a1', 'b3')).toBe(false); // 1 move, not 2
    expect(canKnightReachInTwoMoves('a1', 'c1')).toBe(true); // a1->b3->c1
    expect(canKnightReachInTwoMoves('a1', 'e5')).toBe(false);
    expect(canKnightReachInTwoMoves('a1', 'd4')).toBe(true); // a1->b3->d4

    const path = findShortestPath('n', 'a1', 'd4');
    expect(path).not.toBeNull();
    expect(path!.length - 1).toBe(2);

    // Safe path avoids enemy rook on d8 controlling the entire d-file
    const danger = new Set(['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8']);
    const safePath = findShortestPath('n', 'b1', 'f3', danger, new Set(['d8']));
    expect(safePath).not.toBeNull();
    expect(safePath!.some((sq) => danger.has(sq))).toBe(false);
  });

  it('computes colliding piece intersections', () => {
    const shared = getCollidingSquares(
      { type: 'n', square: 'b1' },
      { type: 'b', square: 'e5' },
    );
    expect(shared).toContain('c3');
  });
});

describe('Curated puzzles, miniatures, and endgames integrity', () => {
  it('validates all BLIND_PUZZLES with chess.js', () => {
    expect(BLIND_PUZZLES.length).toBeGreaterThanOrEqual(20);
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
        expect(mv, `Move ${game.moves[i]} at ply ${i + 1} failed in ${game.id}`).not.toBeNull();

        const check = game.checks.find((ch) => ch.afterPly === i + 1);
        if (check) {
          if (check.answerType === 'san') {
            const clone = new Chess(c.fen());
            const sol = clone.move(check.expected);
            expect(sol, `Check SAN ${check.expected} illegal in ${game.id}`).not.toBeNull();
          } else if (check.answerType === 'square') {
            expect(check.expected).toMatch(/^[a-h][1-8]$/);
          }
        }
      }
    }
  });

  it('validates all MINI_GAME_SETUPS and drill generators', () => {
    for (const setup of MINI_GAME_SETUPS) {
      const c = new Chess(setup.fen);
      expect(c.moves().length).toBeGreaterThan(0);
    }
    const q = generateBinaryGeometryQuestion('same-diagonal', {});
    expect(q.squares.length).toBe(2);
    const walk = generatePieceWalkTask('n', 4);
    expect(walk.steps.length).toBe(5);
    const pf = generatePathfinderTask('safe-navigation', 'n', 1);
    expect(pf.optimalMoves).toBeGreaterThanOrEqual(2);
    const col = generateCollidingPiecesTask();
    expect(col.validSquares.length).toBeGreaterThanOrEqual(1);
  });
});

describe('Voice parser, verbal narrator, fallback engine, and audio sprite', () => {
  it('parses spoken squares, binary answers, moves, and lifeline commands', () => {
    expect(parseSpokenSquare('sea four')).toBe('c4');
    expect(parseSpokenSquare('before')).toBe('b4');
    expect(parseSpokenSquare('aitch eight')).toBe('h8');
    expect(parseSpokenBinary('light square', 'color')).toBe(true);
    expect(parseSpokenBinary('dark', 'color')).toBe(false);
    expect(parseSpokenBinary('yes same diagonal', 'yesno')).toBe(true);

    const startFen = new Chess().fen();
    const m1 = parseVoiceTurnCommand('knight f3', startFen);
    expect(m1.kind).toBe('move');
    if (m1.kind === 'move') expect(m1.san).toBe('Nf3');

    const m2 = parseVoiceTurnCommand('e four', startFen);
    expect(m2.kind).toBe('move');
    if (m2.kind === 'move') expect(m2.san).toBe('e4');

    expect(parseVoiceTurnCommand('give me a recap', startFen).kind).toBe('recap');
    expect(parseVoiceTurnCommand('where are the knights', startFen)).toEqual({
      kind: 'query_piece',
      piece: 'n',
    });
    expect(parseVoiceTurnCommand('what is on e2', startFen)).toEqual({
      kind: 'query_square',
      square: 'e2',
    });
  });

  it('generates accurate verbal anchors and queries from FEN', () => {
    const startFen = new Chess().fen();
    const anchor = buildVerbalAnchor(startFen);
    expect(anchor.kingSafety).toContain('e1');
    expect(anchor.kingSafety).toContain('e8');
    expect(querySquare(startFen, 'd1')).toContain('White Queen');
    expect(queryPieceLocations(startFen, 'n')).toContain('g1');

    const fallbackMove = pickFallbackEngineMove(startFen, 700);
    expect(fallbackMove).toMatch(/^[a-h][1-8][a-h][1-8]/);
  });

  it('maps SAN moves to real keys in public/audio/notation-sprite.json', () => {
    const manifestPath = path.resolve(
      process.cwd(),
      'public/audio/notation-sprite.json',
    );
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as {
      clips: Record<string, [number, number]>;
    };

    for (const san of ['e4', 'Nf3', 'Bxf7+', 'O-O', 'O-O-O', 'Nbd2', 'e8=Q#']) {
      const keys = sanToClipKeys(san);
      expect(keys.length).toBeGreaterThan(0);
      for (const k of keys) {
        expect(manifest.clips[k], `Missing audio sprite clip: ${k}`).toBeDefined();
      }
    }
  });

  it('enforces strict progressive unlocks and spaced-repetition intervals', () => {
    expect(STAGES).toHaveLength(6);

    const dayMs = 24 * 60 * 60 * 1000;
    const day1 = new Date('2026-12-19T10:00:00Z').getTime();

    // Day 1, zero sessions: ONLY coordinates is actionable; color-map is locked preview; no Stage 2 jump
    const emptyRing = buildDailyRing([], day1);
    const actionableDay1 = emptyRing.filter((b) => b.kind !== 'locked');
    expect(actionableDay1.map((b) => b.drillId)).toEqual(['coordinates']);
    expect(emptyRing.some((b) => b.drillId === 'color-map' && b.kind === 'locked')).toBe(true);
    expect(emptyRing.some((b) => b.drillId === 'piece-walk')).toBe(false);

    // Every one of the 64 squares produces an accurate visual landmark anchor
    for (const sq of ALL_SQUARES) {
      const anchor = getSquareVisualAnchor(sq);
      expect(anchor.color).toBe(getSquareColor(sq));
      expect(anchor.explanation.toLowerCase()).toContain(anchor.color);
      expect(anchor.anchorSquares.length).toBeGreaterThan(0);
    }

    const mkSession = (
      drillId: SessionRecord['drillId'],
      stage: SessionRecord['stage'],
      at: number,
      accuracy: number,
      avgResponseMs: number,
    ): SessionRecord => ({
      id: `${drillId}-${at}`,
      drillId,
      stage,
      startedAt: at - 60_000,
      completedAt: at,
      durationSec: 60,
      attempts: 20,
      correct: Math.round(20 * accuracy),
      accuracy,
      avgResponseMs,
    });

    // Pass unlock gate (85% / 2.2s) on coordinates -> unlocks color-map (not blind square-colors yet), keeps coordinates in focus
    const s1 = mkSession('coordinates', 1, day1, 0.85, 2200);
    const afterUnlock = computeAllDrillSrs([s1], day1);
    expect(afterUnlock.coordinates.mastered).toBe(false);
    expect(afterUnlock.coordinates.passedUnlockGate).toBe(true);
    expect(afterUnlock['color-map'].unlocked).toBe(true);
    expect(afterUnlock['square-colors'].unlocked).toBe(false);
    expect(afterUnlock['same-diagonal'].unlocked).toBe(false);
    expect(afterUnlock['piece-walk'].unlocked).toBe(false);

    // Master coordinates on Day 1 (95% / 1.4s) -> enters SRS Box 1 (1-day interval)
    const s2 = mkSession('coordinates', 1, day1 + 600_000, 0.95, 1400);
    const day1Mastered = computeAllDrillSrs([s1, s2], day1 + 900_000);
    expect(day1Mastered.coordinates.box).toBe(1);
    expect(day1Mastered.coordinates.intervalDays).toBe(1);
    expect(day1Mastered.coordinates.dueNow).toBe(false);

    // Day 2: coordinates is now due for spaced review and surfaces first in Today's Ring
    const day2 = day1 + dayMs;
    const day2Ring = buildDailyRing([s1, s2], day2);
    expect(day2Ring[0].drillId).toBe('coordinates');
    expect(day2Ring[0].kind).toBe('review');

    // Pass Day 2 review -> advances to Box 2 (3-day interval)
    const s3 = mkSession('coordinates', 1, day2 + 60_000, 0.95, 1300);
    const afterBox2 = computeAllDrillSrs([s1, s2, s3], day2 + 120_000);
    expect(afterBox2.coordinates.box).toBe(2);
    expect(afterBox2.coordinates.intervalDays).toBe(3);

    // Pass Day 5 review -> advances to Box 3 (7-day interval)
    const day5 = day2 + 3 * dayMs;
    const s4 = mkSession('coordinates', 1, day5 + 60_000, 0.96, 1200);
    const afterBox3 = computeAllDrillSrs([s1, s2, s3, s4], day5 + 120_000);
    expect(afterBox3.coordinates.box).toBe(3);
    expect(afterBox3.coordinates.intervalDays).toBe(7);

    // Lapse on Day 12 review (70%) -> drops back to Box 1 (1-day interval)
    const day12 = day5 + 7 * dayMs;
    const s5 = mkSession('coordinates', 1, day12 + 60_000, 0.7, 2500);
    const afterLapse = computeAllDrillSrs([s1, s2, s3, s4, s5], day12 + 120_000);
    expect(afterLapse.coordinates.box).toBe(1);
    expect(afterLapse.coordinates.intervalDays).toBe(1);

    // Stage 2 (piece-walk) stays locked until Stage 1 core (coordinates, square-colors, same-diagonal) mastered
    const stage1Done = [
      s2,
      mkSession('square-colors', 1, day1 + 120_000, 0.95, 1200),
      mkSession('same-color', 1, day1 + 180_000, 0.95, 1600),
      mkSession('same-diagonal', 1, day1 + 240_000, 0.92, 1800),
    ];
    const srsStage2 = computeAllDrillSrs(stage1Done, day1 + 300_000);
    expect(srsStage2['piece-walk'].unlocked).toBe(true);
  });

  it('roundtrips clipboard sync codes cleanly', () => {
    const bundle = {
      version: 1 as const,
      exportedAt: '2026-12-19T12:00:00.000Z',
      settings: DEFAULT_SETTINGS,
      sessions: [
        {
          id: 'run-1',
          drillId: 'coordinates' as const,
          stage: 1 as const,
          startedAt: 1000,
          completedAt: 2000,
          durationSec: 45,
          attempts: 20,
          correct: 19,
          accuracy: 0.95,
          avgResponseMs: 1350,
          mistakeNotes: ['Target g6: tapped f6'],
        },
      ],
      squareStats: {},
    };
    const code = encodeSyncCode(bundle);
    expect(code.startsWith('CR1:')).toBe(true);
    const decoded = decodeSyncCode(code);
    expect(decoded.sessions).toHaveLength(1);
    expect(decoded.sessions[0].drillId).toBe('coordinates');
  });
});
