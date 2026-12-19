import type { Square } from 'chess.js';
import type { Color, PieceType, VisibilityMode } from '../types/chess';
import { FILES, RANKS } from '../engine/chessHelpers';
import { PieceGlyph } from './ChessPieces';

export interface BoardPiece {
  type: PieceType;
  color: Color;
  opacity?: number;
}

interface ChessBoardProps {
  pieces?: Record<string, BoardPiece>;
  orientation?: Color;
  visibility?: VisibilityMode;
  showCoordinates?: boolean;
  selectedSquare?: string | null;
  lastMove?: { from: string; to: string } | null;
  highlightSquares?: Record<string, 'target' | 'danger' | 'legal' | 'correct' | 'wrong' | 'path'>;
  onSquareClick?: (square: Square) => void;
  disabled?: boolean;
  interactive?: boolean;
}

export function ChessBoard({
  pieces = {},
  orientation = 'w',
  visibility = 'normal',
  showCoordinates = true,
  selectedSquare = null,
  lastMove = null,
  highlightSquares = {},
  onSquareClick,
  disabled = false,
  interactive = true,
}: ChessBoardProps) {
  const ranks = orientation === 'w' ? [...RANKS].reverse() : [...RANKS];
  const files = orientation === 'w' ? [...FILES] : [...FILES].reverse();
  const isBlank = visibility === 'blank';

  return (
    <div
      className="relative w-full aspect-square max-w-[520px] mx-auto rounded-lg overflow-hidden border select-none touch-manipulation"
      style={{
        borderColor: isBlank ? '#2E3D36' : 'var(--border-strong)',
        backgroundColor: isBlank ? '#18221D' : '#4E6657',
      }}
      role="grid"
      aria-label="Chessboard"
    >
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {ranks.map((rank, rIdx) =>
          files.map((file, fIdx) => {
            const sq = `${file}${rank}` as Square;
            const fileIdx = file.charCodeAt(0) - 97;
            const rankIdx = Number(rank) - 1;
            const isLight = (fileIdx + rankIdx) % 2 === 1;
            const piece = pieces[sq];
            const isSelected = selectedSquare === sq;
            const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
            const hl = highlightSquares[sq];

            let bg: string;
            if (isBlank) {
              bg = isLight ? 'var(--sq-light-blind)' : 'var(--sq-dark-blind)';
            } else if (isLast) {
              bg = isLight ? 'var(--sq-last-light)' : 'var(--sq-last-dark)';
            } else {
              bg = isLight ? 'var(--sq-light)' : 'var(--sq-dark)';
            }

            if (isSelected) {
              bg = 'var(--sq-select)';
            }

            const coordColor = isBlank
              ? '#7C9286'
              : isLight
                ? '#4A6654'
                : '#E7E3D5';

            return (
              <button
                key={sq}
                type="button"
                disabled={disabled || !interactive}
                onClick={() => onSquareClick?.(sq)}
                aria-label={sq}
                data-square={sq}
                className="relative flex items-center justify-center p-0 border-0 focus-visible:z-10 transition-colors duration-75"
                style={{
                  backgroundColor: bg,
                  cursor: interactive && !disabled ? 'pointer' : 'default',
                }}
              >
                {/* State overlay */}
                {hl === 'target' && (
                  <span className="absolute inset-1.5 rounded-full border-2 border-[#1F6F50] bg-[#1F6F50]/20 pointer-events-none" />
                )}
                {hl === 'correct' && (
                  <span className="absolute inset-0 bg-[#1F6F50]/45 pointer-events-none" />
                )}
                {hl === 'wrong' && (
                  <span className="absolute inset-0 bg-[#B83A2D]/50 pointer-events-none" />
                )}
                {hl === 'danger' && (
                  <span className="absolute inset-0 bg-[#B83A2D]/30 pointer-events-none" />
                )}
                {hl === 'path' && (
                  <span className="absolute w-3 h-3 rounded-full bg-[#B87314]/80 pointer-events-none" />
                )}
                {hl === 'legal' && !piece && (
                  <span className="absolute w-3.5 h-3.5 rounded-full bg-black/22 pointer-events-none" />
                )}
                {hl === 'legal' && piece && (
                  <span className="absolute inset-0.5 rounded-full border-[3px] border-black/28 pointer-events-none" />
                )}

                {/* Piece / Token */}
                {piece && (
                  <PieceGlyph
                    type={piece.type}
                    color={piece.color}
                    mode={visibility}
                    opacity={piece.opacity ?? 1}
                  />
                )}

                {/* Coordinates on outer left & bottom edges */}
                {showCoordinates && fIdx === 0 && (
                  <span
                    className="font-notation absolute top-0.5 left-1 text-[10px] sm:text-[11px] font-semibold leading-none pointer-events-none"
                    style={{ color: coordColor }}
                  >
                    {rank}
                  </span>
                )}
                {showCoordinates && rIdx === 7 && (
                  <span
                    className="font-notation absolute bottom-0.5 right-1 text-[10px] sm:text-[11px] font-semibold leading-none pointer-events-none"
                    style={{ color: coordColor }}
                  >
                    {file}
                  </span>
                )}
              </button>
            );
          }),
        )}
      </div>
    </div>
  );
}
