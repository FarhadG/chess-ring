import { Chess, type Square } from 'chess.js';
import type { Color, PieceType } from '../types/chess';
import { getPieceName } from './chessHelpers';

export interface PositionAnchorSummary {
  headline: string;
  pawnSkeleton: string;
  kingSafety: string;
  activeTensions: string;
  spokenText: string;
}

/**
 * Deterministic non-LLM verbal anchor generator from any FEN.
 * Produces concise, structured spatial reminders (kings, pawn skeleton, checks/captures)
 * so a blindfold player can recover without flashing the visual board.
 */
export function buildVerbalAnchor(fen: string, lastMoveSan?: string): PositionAnchorSummary {
  const chess = new Chess(fen);
  const board = chess.board();
  const turn = chess.turn() === 'w' ? 'White' : 'Black';

  let whiteKing = '';
  let blackKing = '';
  const whitePawns: string[] = [];
  const blackPawns: string[] = [];
  const whitePieces: string[] = [];
  const blackPieces: string[] = [];

  for (const row of board) {
    for (const cell of row) {
      if (!cell) continue;
      if (cell.type === 'k') {
        if (cell.color === 'w') whiteKing = cell.square;
        else blackKing = cell.square;
      } else if (cell.type === 'p') {
        if (cell.color === 'w') whitePawns.push(cell.square);
        else blackPawns.push(cell.square);
      } else {
        const desc = `${getPieceName(cell.type)} on ${cell.square}`;
        if (cell.color === 'w') whitePieces.push(desc);
        else blackPieces.push(desc);
      }
    }
  }

  const centerFiles = new Set(['c', 'd', 'e', 'f']);
  const wCenter = whitePawns.filter((s) => centerFiles.has(s[0]));
  const bCenter = blackPawns.filter((s) => centerFiles.has(s[0]));

  const pawnSkeleton =
    wCenter.length + bCenter.length > 0
      ? `Center pawns: White on ${wCenter.join(', ') || 'none'}; Black on ${bCenter.join(', ') || 'none'}.`
      : `Center is open (${whitePawns.length} White pawns, ${blackPawns.length} Black pawns left).`;

  const kingSafety = `White king on ${whiteKing}, Black king on ${blackKing}${
    chess.inCheck() ? ` (${turn} is in check)` : ''
  }.`;

  // Highlight legal captures & checks for side to move as active tensions
  const moves = chess.moves({ verbose: true });
  const checks = moves.filter((m) => m.san.includes('+') || m.san.includes('#')).slice(0, 2);
  const captures = moves.filter((m) => Boolean(m.captured)).slice(0, 3);

  let activeTensions = 'No immediate captures available.';
  if (checks.length > 0) {
    activeTensions = `Checking options: ${checks.map((m) => m.san).join(', ')}.`;
  } else if (captures.length > 0) {
    activeTensions = `Available captures for ${turn}: ${captures.map((m) => m.san).join(', ')}.`;
  } else {
    const samplePieces =
      chess.turn() === 'w' ? whitePieces.slice(0, 3) : blackPieces.slice(0, 3);
    if (samplePieces.length > 0) {
      activeTensions = `${turn}'s active pieces include ${samplePieces.join(', ')}.`;
    }
  }

  const headline = lastMoveSan
    ? `${turn} to move after ${lastMoveSan}.`
    : `${turn} to move.`;

  const spokenText = `${headline} ${kingSafety} ${pawnSkeleton} ${activeTensions}`;
  return { headline, pawnSkeleton, kingSafety, activeTensions, spokenText };
}

/** Query a specific square or piece type without revealing the board. */
export function querySquare(fen: string, square: Square): string {
  const chess = new Chess(fen);
  const piece = chess.get(square);
  if (!piece) {
    const wAtt = chess.isAttacked(square, 'w');
    const bAtt = chess.isAttacked(square, 'b');
    if (wAtt && bAtt) return `${square} is empty and contested by both sides.`;
    if (wAtt) return `${square} is empty and controlled by White.`;
    if (bAtt) return `${square} is empty and controlled by Black.`;
    return `${square} is empty.`;
  }
  const side = piece.color === 'w' ? 'White' : 'Black';
  const opp: Color = piece.color === 'w' ? 'b' : 'w';
  const attacked = chess.isAttacked(square, opp);
  const defended = chess.isAttacked(square, piece.color);
  const status = attacked
    ? defended
      ? 'attacked and defended'
      : 'attacked and undefended'
    : defended
      ? 'defended'
      : 'not directly defended';
  return `${square} holds a ${side} ${getPieceName(piece.type)}, ${status}.`;
}

export function queryPieceLocations(fen: string, pieceType: PieceType, color?: Color): string {
  const chess = new Chess(fen);
  const found: string[] = [];
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell) continue;
      if (cell.type === pieceType && (!color || cell.color === color)) {
        found.push(`${cell.color === 'w' ? 'White' : 'Black'} on ${cell.square}`);
      }
    }
  }
  const name = getPieceName(pieceType);
  if (found.length === 0) return `No ${name.toLowerCase()}s remain on the board.`;
  return `${name}s: ${found.join(', ')}.`;
}
