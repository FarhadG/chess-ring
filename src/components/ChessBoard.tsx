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
  /** Neutral colorless wireframe mode: shows grid positions without giving away checkerboard colors. */
  wireframe?: boolean;
  /** Opacity for wireframe grid lines/cells (supports fading ghost grid 1.0 -> 0.0). */
  gridOpacity?: number;
  /** Optional subset of squares to visually spotlight (dims squares outside this set, e.g. a 4x4 quadrant). */
  activeRegion?: Set<string> | null;
  /** Optional subset of squares painted in true dark/light color even when wireframe=true (e.g. during Paint or Reveal). */
  revealedColorSquares?: Set<string> | null;
  showCoordinates?: boolean;
  selectedSquare?: string | null;
  lastMove?: { from: string; to: string } | null;
  highlightSquares?: Record<
    string,
    'target' | 'danger' | 'legal' | 'correct' | 'wrong' | 'path' | 'anchor' | 'prompt'
  >;
  onSquareClick?: (square: Square) => void;
  disabled?: boolean;
  interactive?: boolean;
  className?: string;
}

export function ChessBoard({
  pieces = {},
  orientation = 'w',
  visibility = 'normal',
  wireframe = false,
  gridOpacity = 1,
  activeRegion = null,
  revealedColorSquares = null,
  showCoordinates = true,
  selectedSquare = null,
  lastMove = null,
  highlightSquares = {},
  onSquareClick,
  disabled = false,
  interactive = true,
  className = 'w-full max-w-[520px]',
}: ChessBoardProps) {
  const ranks = orientation === 'w' ? [...RANKS].reverse() : [...RANKS];
  const files = orientation === 'w' ? [...FILES] : [...FILES].reverse();
  const isBlank = visibility === 'blank';

  return (
    <div
      className={`relative aspect-square mx-auto rounded-lg overflow-hidden border select-none touch-manipulation shrink-0 ${className}`}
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

            const inRegion = !activeRegion || activeRegion.has(sq);
            const showTrueColor = !wireframe || Boolean(revealedColorSquares?.has(sq));

            let bg: string;
            if (!showTrueColor) {
              bg = inRegion ? '#DDE4DF' : '#ECEFE9';
            } else if (isBlank) {
              bg = isLight ? 'var(--sq-light-blind)' : 'var(--sq-dark-blind)';
            } else if (isLast) {
              bg = isLight ? 'var(--sq-last-light)' : 'var(--sq-last-dark)';
            } else {
              bg = isLight ? 'var(--sq-light)' : 'var(--sq-dark)';
            }

            const coordColor = !showTrueColor
              ? '#5D7066'
              : isBlank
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
                className="relative flex items-center justify-center p-0 focus-visible:z-10 transition-colors duration-100"
                style={{
                  backgroundColor: bg,
                  border: !showTrueColor
                    ? `1px solid rgba(93, 112, 102, ${inRegion ? 0.35 * gridOpacity : 0.14 * gridOpacity})`
                    : '0',
                  opacity: !inRegion && wireframe ? Math.max(0.28, gridOpacity * 0.45) : !showTrueColor ? Math.max(0.15, gridOpacity) : 1,
                  cursor: interactive && !disabled ? 'pointer' : 'default',
                }}
              >
                {/* Outline-only state indicators so true light/dark square colors stay unobscured */}
                {isSelected && (
                  <span
                    className="absolute inset-[2px] rounded-[4px] border-[3.5px] border-[#D97706] pointer-events-none z-10"
                    style={{
                      boxShadow: '0 0 0 1px rgba(255,255,255,0.7), inset 0 0 0 1px rgba(255,255,255,0.45)',
                    }}
                  />
                )}
                {hl === 'prompt' && (
                  <span
                    className="absolute inset-[2px] rounded-[4px] border-[3.5px] border-[#C87B16] pointer-events-none z-10"
                    style={{
                      boxShadow: '0 0 0 1px rgba(255,255,255,0.65)',
                    }}
                  />
                )}
                {hl === 'anchor' && (
                  <span className="absolute w-2.5 h-2.5 rounded-full border-2 border-[#14532D] bg-white/80 pointer-events-none z-10" />
                )}
                {hl === 'target' && (
                  <span
                    className="absolute inset-[3px] rounded-full border-[3px] border-[#16A34A] pointer-events-none z-10"
                    style={{ boxShadow: '0 0 0 1px rgba(255,255,255,0.65)' }}
                  />
                )}
                {hl === 'correct' && (
                  <span
                    className="absolute inset-[2px] rounded-[4px] border-[3.5px] border-[#16A34A] pointer-events-none z-10"
                    style={{
                      boxShadow: '0 0 0 1.5px rgba(255,255,255,0.85), inset 0 0 0 1px rgba(255,255,255,0.55)',
                    }}
                  />
                )}
                {hl === 'wrong' && (
                  <span
                    className="absolute inset-[2px] rounded-[4px] border-[3.5px] border-[#DC2626] pointer-events-none z-10"
                    style={{
                      boxShadow: '0 0 0 1.5px rgba(255,255,255,0.8), inset 0 0 0 1px rgba(255,255,255,0.5)',
                    }}
                  />
                )}
                {hl === 'danger' && (
                  <span className="absolute inset-[2px] rounded-[4px] border-2 border-dashed border-[#DC2626] pointer-events-none z-10" />
                )}
                {hl === 'path' && (
                  <span className="absolute w-3 h-3 rounded-full border-2 border-white/85 bg-[#D97706] pointer-events-none z-10" />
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
