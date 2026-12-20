import type { Square } from 'chess.js';
import type { Color, PieceType, VisibilityMode } from '../types/chess';
import { FILES, RANKS, squareToCoords } from '../engine/chessHelpers';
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
  /** Pure hidden blind surface (solid dark slate frame with zero squares/colors shown until revealed). */
  hiddenSurface?: boolean;
  /** Optional quiet prompt text centered inside the hiddenSurface frame. */
  hiddenLabel?: string;
  /** Optional connected path trace rendered as a crisp thin SVG trail (leaves square colors unobscured). */
  tracePath?: Square[] | null;
  /** Number of steps along tracePath currently visible (defaults to full tracePath.length). */
  traceVisibleCount?: number;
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
  hiddenSurface = false,
  hiddenLabel,
  tracePath = null,
  traceVisibleCount,
  showCoordinates = true,
  selectedSquare = null,
  lastMove = null,
  highlightSquares = {},
  onSquareClick,
  disabled = false,
  interactive = true,
  className = 'w-full',
}: ChessBoardProps) {
  const ranks = orientation === 'w' ? [...RANKS].reverse() : [...RANKS];
  const files = orientation === 'w' ? [...FILES] : [...FILES].reverse();
  const isBlank = visibility === 'blank';

  if (hiddenSurface) {
    return (
      <div
        className={`chess-board-container relative aspect-square rounded-[4px] overflow-hidden select-none shrink-0 flex items-center justify-center text-center px-6 ${className}`}
        style={{
          backgroundColor: '#262421',
          boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.08)',
        }}
        role="img"
        aria-label={hiddenLabel || 'Hidden blindfold board'}
      >
        {hiddenLabel && (
          <span className="chess-board-hidden-label font-medium text-[#9B9892]">
            {hiddenLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`chess-board-container relative aspect-square rounded-[4px] overflow-hidden select-none touch-manipulation shrink-0 ${className}`}
      style={{
        backgroundColor: isBlank ? '#262421' : wireframe ? '#E4E7DE' : '#769656',
        boxShadow: 'var(--shadow-board)',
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
              if (gridOpacity <= 0.35) {
                bg = inRegion
                  ? `rgba(210, 217, 198, ${Math.max(0.18, gridOpacity * 1.4)})`
                  : 'transparent';
              } else {
                bg = inRegion ? '#DFE3D6' : '#ECEFE6';
              }
            } else if (isBlank) {
              bg = isLight ? 'var(--sq-light-blind)' : 'var(--sq-dark-blind)';
            } else if (isLast) {
              bg = isLight ? 'var(--sq-last-light)' : 'var(--sq-last-dark)';
            } else {
              bg = isLight ? 'var(--sq-light)' : 'var(--sq-dark)';
            }

            // Default Chess.com inverse coordinate colors (#769656 on #EEEED2, #EEEED2 on #769656)
            const coordColor = !showTrueColor
              ? '#647257'
              : isBlank
                ? '#7F7B75'
                : isLight
                  ? '#769656'
                  : '#EEEED2';

            const cellHasVividMarker = Boolean(hl || isSelected || showTrueColor);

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
                    ? `1px solid rgba(100, 114, 87, ${inRegion ? Math.max(0.1, 0.38 * gridOpacity) : Math.max(0.05, 0.14 * gridOpacity)})`
                    : '0',
                  opacity:
                    cellHasVividMarker
                      ? 1
                      : !inRegion && (wireframe || activeRegion)
                        ? wireframe
                          ? Math.max(0.28, gridOpacity * 0.45)
                          : 0.38
                        : 1,
                  cursor: interactive && !disabled ? 'pointer' : 'default',
                }}
              >
                {/* Outline-only state indicators so Chess.com #EEEED2 / #769656 colors stay unobscured */}
                {isSelected && (
                  <span
                    className="chess-board-outline absolute rounded-[3px] border-solid border-[#D97706] pointer-events-none z-10"
                    style={{
                      boxShadow: '0 0 0 1px rgba(255,255,255,0.75), inset 0 0 0 1px rgba(255,255,255,0.45)',
                    }}
                  />
                )}
                {hl === 'prompt' && (
                  <span
                    className="chess-board-outline absolute rounded-[3px] border-solid border-[#D97706] pointer-events-none z-10"
                    style={{
                      boxShadow: '0 0 0 1px rgba(255,255,255,0.75)',
                    }}
                  />
                )}
                {hl === 'anchor' && (
                  <span className="absolute w-[22%] h-[22%] rounded-full border-2 border-[#2F441E] bg-white/85 pointer-events-none z-10" />
                )}
                {hl === 'target' && (
                  <span
                    className="chess-board-target absolute rounded-full border-solid border-[#15803D] pointer-events-none z-10"
                    style={{ boxShadow: '0 0 0 1.5px rgba(255,255,255,0.8)' }}
                  />
                )}
                {hl === 'correct' && (
                  <span
                    className="chess-board-outline absolute rounded-[3px] border-solid border-[#15803D] pointer-events-none z-10"
                    style={{
                      boxShadow: '0 0 0 1.5px rgba(255,255,255,0.9), inset 0 0 0 1px rgba(255,255,255,0.65)',
                    }}
                  />
                )}
                {hl === 'wrong' && (
                  <span
                    className="chess-board-outline absolute rounded-[3px] border-solid border-[#DC2626] pointer-events-none z-10"
                    style={{
                      boxShadow: '0 0 0 1.5px rgba(255,255,255,0.85), inset 0 0 0 1px rgba(255,255,255,0.55)',
                    }}
                  />
                )}
                {hl === 'danger' && (
                  <span className="chess-board-outline absolute rounded-[3px] border-dashed border-[#DC2626] pointer-events-none z-10" />
                )}
                {hl === 'path' && (
                  <span className="absolute w-[26%] h-[26%] rounded-full border-2 border-white/90 bg-[#D97706] pointer-events-none z-10" />
                )}
                {hl === 'legal' && !piece && (
                  <span className="absolute w-[32%] h-[32%] rounded-full bg-black/15 pointer-events-none" />
                )}
                {hl === 'legal' && piece && (
                  <span className="chess-board-capture-ring absolute rounded-full border-solid border-black/15 pointer-events-none" />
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

                {/* Chess.com-style bold sans-serif inverse coordinates inside edge squares */}
                {showCoordinates && fIdx === 0 && (
                  <span
                    className="chess-board-coord absolute top-[5%] left-[6%] font-bold pointer-events-none"
                    style={{ color: coordColor }}
                  >
                    {rank}
                  </span>
                )}
                {showCoordinates && rIdx === 7 && (
                  <span
                    className="chess-board-coord absolute bottom-[4%] right-[6%] font-bold pointer-events-none"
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

      {/* Thin SVG path-trace overlay: connects squares without obscuring Chess.com colors */}
      {tracePath && tracePath.length > 0 && (() => {
        const count = Math.max(1, Math.min(tracePath.length, traceVisibleCount ?? tracePath.length));
        const visible = tracePath.slice(0, count);
        const toPoint = (sq: Square) => {
          const { file, rank } = squareToCoords(sq);
          const col = orientation === 'w' ? file : 7 - file;
          const row = orientation === 'w' ? 7 - rank : rank;
          return { x: col * 100 + 50, y: row * 100 + 50 };
        };
        const pts = visible.map(toPoint);
        const poly = pts.map((p) => `${p.x},${p.y}`).join(' ');
        const lastIdx = tracePath.length - 1;

        return (
          <svg
            viewBox="0 0 800 800"
            className="absolute inset-0 w-full h-full pointer-events-none z-20"
            aria-hidden="true"
          >
            {pts.length > 1 && (
              <>
                <polyline
                  points={poly}
                  fill="none"
                  stroke="rgba(255,255,255,0.88)"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <polyline
                  points={poly}
                  fill="none"
                  stroke="#D97706"
                  strokeWidth="6.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </>
            )}
            {pts.map((p, idx) => {
              const isEnd = idx === lastIdx;
              const isStart = idx === 0;
              return (
                <g key={`${visible[idx]}-${idx}`}>
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={isEnd ? 17 : 15}
                    fill={isStart ? '#1F6F50' : isEnd ? '#D97706' : '#FFFFFF'}
                    stroke={isEnd ? '#FFFFFF' : '#D97706'}
                    strokeWidth={isStart ? 3.5 : 4}
                  />
                  <text
                    x={p.x}
                    y={p.y + 1}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="17"
                    fontWeight="800"
                    fill={isStart || isEnd ? '#FFFFFF' : '#92400E'}
                    fontFamily="JetBrains Mono, ui-monospace, monospace"
                  >
                    {idx + 1}
                  </text>
                </g>
              );
            })}
          </svg>
        );
      })()}
    </div>
  );
}
