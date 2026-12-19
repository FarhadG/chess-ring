export interface MiniGameSetup {
  id: string;
  title: string;
  pieceCount: number;
  goal: string;
  fen: string;
  playerColor: 'w' | 'b';
  recommendedElo: number;
}

export const MINI_GAME_SETUPS: MiniGameSetup[] = [
  {
    id: 'kr-vs-k',
    title: 'King + Rook vs King',
    pieceCount: 3,
    goal: 'Box in the Black king and deliver checkmate without seeing pieces.',
    fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1',
    playerColor: 'w',
    recommendedElo: 700,
  },
  {
    id: 'kq-vs-k',
    title: 'King + Queen vs King',
    pieceCount: 3,
    goal: 'Push the king to an edge and checkmate without stalemating.',
    fen: '8/8/4k3/8/8/8/3Q4/4K3 w - - 0 1',
    playerColor: 'w',
    recommendedElo: 700,
  },
  {
    id: 'kp-vs-k',
    title: 'King + 2 Pawns vs King + Pawn',
    pieceCount: 5,
    goal: 'Track pawn promotion squares and opposition with tokens or blank board.',
    fen: '8/5pk1/8/8/4P3/5P2/6K1/8 w - - 0 1',
    playerColor: 'w',
    recommendedElo: 750,
  },
  {
    id: 'rook-endgame-6',
    title: 'Rook & Pawn Endgame (6 pieces)',
    pieceCount: 6,
    goal: 'Escort your passed d-pawn while tracking rook files.',
    fen: '3r2k1/5p2/8/3P4/8/8/5P2/3R2K1 w - - 0 1',
    playerColor: 'w',
    recommendedElo: 800,
  },
  {
    id: 'minor-skirmish-8',
    title: 'Knight & Bishop Skirmish (8 pieces)',
    pieceCount: 8,
    goal: 'Hold 8 moving pieces in mind: Knight + Bishop + 2 Pawns per side.',
    fen: '4k3/2p2p2/2n2b2/8/8/2N2B2/2P2P2/4K3 w - - 0 1',
    playerColor: 'w',
    recommendedElo: 800,
  },
  {
    id: 'heavy-skirmish-10',
    title: 'Queen & Rook Mini-Battle (10 pieces)',
    pieceCount: 10,
    goal: 'Bridge to full games with Queens, Rooks, and central pawns.',
    fen: '3rk3/2p2p2/3q4/8/8/3Q4/2P2P2/3RK3 w - - 0 1',
    playerColor: 'w',
    recommendedElo: 850,
  },
];
