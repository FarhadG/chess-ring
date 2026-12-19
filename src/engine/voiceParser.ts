import { Chess, type Move, type Square } from 'chess.js';
import type { PieceType } from '../types/chess';

const FILE_ALIASES: Record<string, string> = {
  a: 'a',
  ay: 'a',
  hey: 'a',
  alpha: 'a',
  eh: 'a',
  b: 'b',
  be: 'b',
  bee: 'b',
  bravo: 'b',
  c: 'c',
  see: 'c',
  sea: 'c',
  charlie: 'c',
  d: 'd',
  dee: 'd',
  delta: 'd',
  e: 'e',
  ee: 'e',
  echo: 'e',
  f: 'f',
  ef: 'f',
  eff: 'f',
  foxtrot: 'f',
  g: 'g',
  gee: 'g',
  golf: 'g',
  h: 'h',
  aitch: 'h',
  age: 'h',
  hotel: 'h',
  eightch: 'h',
};

const RANK_ALIASES: Record<string, string> = {
  '1': '1',
  one: '1',
  won: '1',
  '2': '2',
  two: '2',
  to: '2',
  too: '2',
  '3': '3',
  three: '3',
  tree: '3',
  free: '3',
  '4': '4',
  four: '4',
  for: '4',
  fore: '4',
  '5': '5',
  five: '5',
  '6': '6',
  six: '6',
  sex: '6',
  '7': '7',
  seven: '7',
  '8': '8',
  eight: '8',
  ate: '8',
};

const PIECE_ALIASES: Record<string, PieceType> = {
  n: 'n',
  knight: 'n',
  night: 'n',
  horse: 'n',
  b: 'b',
  bishop: 'b',
  r: 'r',
  rook: 'r',
  rock: 'r',
  castle: 'r',
  q: 'q',
  queen: 'q',
  k: 'k',
  king: 'k',
  p: 'p',
  pawn: 'p',
  pond: 'p',
};

/** Normalize spoken transcript into clean lowercase tokens. */
function tokenize(raw: string): string[] {
  return raw
    .toLowerCase()
    .replace(/[-.,!?+#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

/** Extract squares mentioned in spoken text (e.g., "sea four" -> ["c4"], "b 1 to c 3" -> ["b1", "c3"]). */
export function parseSpokenSquares(raw: string): Square[] {
  const tokens = tokenize(raw);
  const squares: Square[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    // Already a square like "e4" or "c5"
    if (/^[a-h][1-8]$/.test(tok)) {
      squares.push(tok as Square);
      continue;
    }
    // Check common merged STT outputs like "before" ("b4"), "see4", "afor"
    if (tok === 'before') {
      squares.push('b4');
      continue;
    }
    if (tok === 'after' || tok === 'ate') continue;
    // File token + rank token pair (e.g., "sea" + "four", "d" + "for")
    const file = FILE_ALIASES[tok];
    if (file && i + 1 < tokens.length) {
      const rank = RANK_ALIASES[tokens[i + 1]];
      // Avoid interpreting "to" in "knight to f3" as rank 2 unless next isn't a square
      if (
        rank &&
        !(tokens[i + 1] === 'to' && i + 2 < tokens.length && (FILE_ALIASES[tokens[i + 2]] || /^[a-h][1-8]$/.test(tokens[i + 2])))
      ) {
        squares.push(`${file}${rank}` as Square);
        i++;
      }
    }
  }
  return squares;
}

export function parseSpokenSquare(raw: string): Square | null {
  const sqs = parseSpokenSquares(raw);
  return sqs.length > 0 ? sqs[sqs.length - 1] : null;
}

/** Parse binary drill answers: light/dark or yes/no. */
export function parseSpokenBinary(
  raw: string,
  mode: 'color' | 'yesno',
): boolean | null {
  const s = raw.toLowerCase();
  if (mode === 'color') {
    if (/\b(light|white|bright)\b/.test(s)) return true;
    if (/\b(dark|black)\b/.test(s)) return false;
    return null;
  }
  if (/\b(yes|yeah|yep|true|same|correct|right)\b/.test(s)) return true;
  if (/\b(no|nope|false|different|not)\b/.test(s)) return false;
  return null;
}

export type VoiceCommand =
  | { kind: 'move'; move: Move; san: string }
  | { kind: 'query_square'; square: Square }
  | { kind: 'query_piece'; piece: PieceType }
  | { kind: 'recap' }
  | { kind: 'replay_last' }
  | { kind: 'peek' }
  | { kind: 'unknown'; raw: string };

/**
 * Parse a spoken chess move or lifeline command against a live position.
 * Uses legal moves from chess.js as ground truth so messy speech resolves unambiguously.
 */
export function parseVoiceTurnCommand(raw: string, fen: string): VoiceCommand {
  const clean = raw.toLowerCase().trim();

  // Check lifeline / query commands first
  if (/\b(recap|summary|anchor|position|where am i)\b/.test(clean)) {
    return { kind: 'recap' };
  }
  if (/\b(repeat|replay|again|last move)\b/.test(clean)) {
    return { kind: 'replay_last' };
  }
  if (/\b(peek|show board|flash)\b/.test(clean)) {
    return { kind: 'peek' };
  }
  if (/\b(what is on|what's on|whats on|check square|on square)\b/.test(clean)) {
    const sq = parseSpokenSquare(clean);
    if (sq) return { kind: 'query_square', square: sq };
  }
  if (/\b(where are|where is|find)\b/.test(clean)) {
    const tokens = tokenize(clean);
    for (const t of tokens) {
      const p = PIECE_ALIASES[t.replace(/s$/, '')];
      if (p) return { kind: 'query_piece', piece: p };
    }
  }

  const chess = new Chess(fen);
  const legalMoves = chess.moves({ verbose: true });

  // Castling
  if (/\b(castle|castles|castling)\b/.test(clean) || /\bo-o\b/.test(clean)) {
    const isQueen = /\b(queen|queenside|long|o-o-o)\b/.test(clean);
    const targetSan = isQueen ? 'O-O-O' : 'O-O';
    const match = legalMoves.find((m) => m.san.replace(/[+#]/g, '') === targetSan);
    if (match) return { kind: 'move', move: match, san: match.san };
  }

  // Direct SAN match (if user spoke or typed clean SAN like "Nf3" or "exd5")
  const compact = raw.replace(/\s+/g, '');
  const exactSan = legalMoves.find(
    (m) => m.san.replace(/[+#]/g, '').toLowerCase() === compact.toLowerCase(),
  );
  if (exactSan) return { kind: 'move', move: exactSan, san: exactSan.san };

  const tokens = tokenize(clean);
  const squares = parseSpokenSquares(clean);

  // If user gave two squares (e.g. "e2 to e4" or "g1 f3"), match from->to directly
  if (squares.length >= 2) {
    const from = squares[0];
    const to = squares[squares.length - 1];
    const promo = detectPromotion(tokens);
    const match = legalMoves.find(
      (m) => m.from === from && m.to === to && (!promo || m.promotion === promo),
    );
    if (match) return { kind: 'move', move: match, san: match.san };
  }

  // Single destination square + optional piece / capture / disambiguating file
  if (squares.length >= 1) {
    const target = squares[squares.length - 1];
    const wantsCapture = /\b(takes|take|captures|capture|x|by)\b/.test(clean);
    const promo = detectPromotion(tokens);

    // Detect explicitly mentioned piece (ignore promotion piece at end)
    let spokenPiece: PieceType | null = null;
    for (let i = 0; i < Math.min(3, tokens.length); i++) {
      const t = tokens[i];
      if (t === 'castle') continue;
      if (PIECE_ALIASES[t]) {
        // Avoid treating single letter 'b' right before rank as bishop ("b4" is pawn)
        if (t === 'b' && i + 1 < tokens.length && RANK_ALIASES[tokens[i + 1]]) continue;
        spokenPiece = PIECE_ALIASES[t];
        break;
      }
    }

    // Disambiguating file for pawns or pieces (e.g. "e takes d5" -> fromFile 'e')
    let fromFile: string | null = null;
    if (tokens.length >= 2 && FILE_ALIASES[tokens[0]] && tokens[0] !== 'b' && !spokenPiece) {
      if (tokens[1] === 'takes' || tokens[1] === 'captures' || tokens[1] === 'x') {
        fromFile = FILE_ALIASES[tokens[0]];
        spokenPiece = 'p';
      }
    } else if (spokenPiece && tokens.length >= 3 && FILE_ALIASES[tokens[1]]) {
      const nextIsRank = RANK_ALIASES[tokens[2]];
      if (!nextIsRank) fromFile = FILE_ALIASES[tokens[1]];
    }

    let candidates = legalMoves.filter((m) => m.to === target);
    if (promo) candidates = candidates.filter((m) => m.promotion === promo);
    if (spokenPiece) {
      const byPiece = candidates.filter((m) => m.piece === spokenPiece);
      if (byPiece.length > 0) candidates = byPiece;
    } else if (!wantsCapture) {
      // Default to pawn move if no piece named and a pawn move exists, else unique piece move
      const pawnMoves = candidates.filter((m) => m.piece === 'p');
      if (pawnMoves.length === 1) candidates = pawnMoves;
    }
    if (wantsCapture) {
      const caps = candidates.filter((m) => Boolean(m.captured));
      if (caps.length > 0) candidates = caps;
    }
    if (fromFile) {
      const byFile = candidates.filter((m) => m.from[0] === fromFile);
      if (byFile.length > 0) candidates = byFile;
    }

    if (candidates.length === 1) {
      return { kind: 'move', move: candidates[0], san: candidates[0].san };
    }
    // Prefer queen promotion if ambiguous only on promotion
    if (candidates.length > 1 && candidates.every((c) => c.from === candidates[0].from && c.to === candidates[0].to)) {
      const queenPromo = candidates.find((c) => c.promotion === 'q') ?? candidates[0];
      return { kind: 'move', move: queenPromo, san: queenPromo.san };
    }
  }

  return { kind: 'unknown', raw };
}

function detectPromotion(tokens: string[]): PieceType | null {
  const promoIdx = tokens.findIndex(
    (t) => t === 'promote' || t === 'promotes' || t === 'promoting' || t === 'equals' || t === 'into',
  );
  if (promoIdx !== -1) {
    for (let i = promoIdx + 1; i < tokens.length; i++) {
      const p = PIECE_ALIASES[tokens[i]];
      if (p && p !== 'p' && p !== 'k') return p;
    }
  }
  // Also support trailing piece after a 1st/8th rank square, e.g. "e8 queen"
  if (tokens.length >= 2) {
    const last = tokens[tokens.length - 1];
    const prev = tokens[tokens.length - 2];
    const p = PIECE_ALIASES[last];
    if (p && p !== 'p' && p !== 'k' && (/^[a-h][18]$/.test(prev) || prev === '8' || prev === 'eight' || prev === '1' || prev === 'one')) {
      return p;
    }
  }
  return null;
}
