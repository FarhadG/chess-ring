export interface MiniatureCheck {
  /** Ply index (1-based) at which to pause and ask an active check. */
  afterPly: number;
  question: string;
  answerType: 'square' | 'piece' | 'san';
  expected: string; // e.g. 'd8', 'knight', 'Rd8#'
  explanation: string;
}

export interface MasterMiniature {
  id: string;
  title: string;
  players: string;
  year: number;
  opening: string;
  winningSide: 'w' | 'b';
  difficulty: 1 | 2 | 3;
  moves: string[]; // SAN moves from starting position
  checks: MiniatureCheck[];
}

export const MASTER_MINIATURES: MasterMiniature[] = [
  {
    id: 'opera-game',
    title: 'The Opera Game',
    players: 'Paul Morphy vs Duke Karl & Count Isouard',
    year: 1858,
    opening: 'Philidor Defense',
    winningSide: 'w',
    difficulty: 1,
    moves: [
      'e4', 'e5', 'Nf3', 'd6', 'd4', 'Bg4', 'dxe5', 'Bxf3',
      'Qxf3', 'dxe5', 'Bc4', 'Nf6', 'Qb3', 'Qe7', 'Nc3', 'c6',
      'Bg5', 'b5', 'Nxb5', 'cxb5', 'Bxb5+', 'Nbd7', 'O-O-O', 'Rd8',
      'Rxd7', 'Rxd7', 'Rd1', 'Qe6', 'Bxd7+', 'Nxd7', 'Qb8+', 'Nxb8',
      'Rd8#',
    ],
    checks: [
      {
        afterPly: 10,
        question: 'Where is White’s queen after 5...dxe5?',
        answerType: 'square',
        expected: 'f3',
        explanation: 'White recaptured on f3 with Qxf3.',
      },
      {
        afterPly: 18,
        question: 'Which square did Black just push their b-pawn to?',
        answerType: 'square',
        expected: 'b5',
        explanation: 'Black played 9...b5 to chase the c4 bishop.',
      },
      {
        afterPly: 24,
        question: 'Where is White’s king after 12. O-O-O?',
        answerType: 'square',
        expected: 'c1',
        explanation: 'White castled queenside, placing the king on c1 and rook on d1.',
      },
      {
        afterPly: 32,
        question: 'Play White’s checkmating move on move 17.',
        answerType: 'san',
        expected: 'Rd8#',
        explanation: '17. Rd8# is checkmate, supported by the g5 bishop.',
      },
    ],
  },
  {
    id: 'reti-tartakower',
    title: 'Caro-Kann Queen Sacrifice',
    players: 'Richard Réti vs Savielly Tartakower',
    year: 1910,
    opening: 'Caro-Kann Defense',
    winningSide: 'w',
    difficulty: 1,
    moves: [
      'e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nf6',
      'Qd3', 'e5', 'dxe5', 'Qa5+', 'Bd2', 'Qxe5', 'O-O-O', 'Nxe4',
      'Qd8+', 'Kxd8', 'Bg5+', 'Kc7', 'Bd8#',
    ],
    checks: [
      {
        afterPly: 8,
        question: 'Where is White’s knight that recaptured on move 4?',
        answerType: 'square',
        expected: 'e4',
        explanation: '4. Nxe4 placed the knight in the center.',
      },
      {
        afterPly: 16,
        question: 'Where is Black’s queen after 8...Nxe4?',
        answerType: 'square',
        expected: 'e5',
        explanation: 'Black’s queen captured on e5 on move 7.',
      },
      {
        afterPly: 20,
        question: 'Play White’s finishing move after 10...Kc7.',
        answerType: 'san',
        expected: 'Bd8#',
        explanation: '11. Bd8# delivers mate alongside the d1 rook.',
      },
    ],
  },
  {
    id: 'legals-mate',
    title: 'Légal’s Mate',
    players: 'Kermur Sire de Légal vs Saint Brie',
    year: 1750,
    opening: 'Philidor Defense',
    winningSide: 'w',
    difficulty: 1,
    moves: [
      'e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6',
      'Nxe5', 'Bxd1', 'Bxf7+', 'Ke7', 'Nd5#',
    ],
    checks: [
      {
        afterPly: 6,
        question: 'Which square is Black’s light-squared bishop pinning from?',
        answerType: 'square',
        expected: 'g4',
        explanation: '3...Bg4 pinned the f3 knight.',
      },
      {
        afterPly: 10,
        question: 'Where did Black’s bishop capture White’s queen?',
        answerType: 'square',
        expected: 'd1',
        explanation: '5...Bxd1 took the queen on its starting square.',
      },
      {
        afterPly: 12,
        question: 'Play White’s checkmating move.',
        answerType: 'san',
        expected: 'Nd5#',
        explanation: '7. Nd5# completes Légal’s mate.',
      },
    ],
  },
  {
    id: 'gibaud-lazard',
    title: 'Four-Move Mini Trap',
    players: 'Amédée Gibaud vs Frédéric Lazard',
    year: 1924,
    opening: 'Queen’s Pawn',
    winningSide: 'b',
    difficulty: 1,
    moves: ['d4', 'Nf6', 'Nd2', 'e5', 'dxe5', 'Ng4', 'h3', 'Ne3'],
    checks: [
      {
        afterPly: 6,
        question: 'Where did Black’s f6 knight jump on move 3?',
        answerType: 'square',
        expected: 'g4',
        explanation: '3...Ng4 threatens e5 and eyes e3.',
      },
      {
        afterPly: 8,
        question: 'Which square is Black’s knight attacking White’s queen from?',
        answerType: 'square',
        expected: 'e3',
        explanation: '4...Ne3 traps White’s queen (5. fxe3 Qh4+ mates).',
      },
    ],
  },
  {
    id: 'greco-smothered',
    title: 'Greco’s Italian Miniature',
    players: 'Gioachino Greco Study',
    year: 1620,
    opening: 'Italian Game',
    winningSide: 'w',
    difficulty: 2,
    moves: [
      'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6',
      'd4', 'exd4', 'cxd4', 'Bb4+', 'Nc3', 'Nxe4', 'O-O', 'Nxc3',
      'bxc3', 'Bxc3', 'Qb3', 'Bxa1', 'Bxf7+', 'Kf8', 'Bg5', 'Ne7',
      'Ne5', 'Bxd4', 'Bg6', 'd5', 'Qf3+', 'Bf5', 'Bxf5', 'Bxe5',
      'Be6+', 'Bf6', 'Bxf6', 'gxf6', 'Qxf6+', 'Ke8', 'Qf7#',
    ],
    checks: [
      {
        afterPly: 12,
        question: 'Which square is Black’s bishop checking from on move 6?',
        answerType: 'square',
        expected: 'b4',
        explanation: '6...Bb4+ checks the e1 king.',
      },
      {
        afterPly: 20,
        question: 'Which corner square did Black’s bishop just capture on?',
        answerType: 'square',
        expected: 'a1',
        explanation: '10...Bxa1 grabbed White’s rook.',
      },
      {
        afterPly: 38,
        question: 'Play White’s checkmating move.',
        answerType: 'san',
        expected: 'Qf7#',
        explanation: '20. Qf7# is supported by the e6 bishop.',
      },
    ],
  },
  {
    id: 'karpov-smothered',
    title: 'Caro-Kann Smothered Mate',
    players: 'Classical Caro-Kann Trap',
    year: 1935,
    opening: 'Caro-Kann Defense',
    winningSide: 'w',
    difficulty: 1,
    moves: [
      'e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nd7',
      'Qe2', 'Ngf6', 'Nd6#',
    ],
    checks: [
      {
        afterPly: 8,
        question: 'Which square did Black’s b8 knight develop to?',
        answerType: 'square',
        expected: 'd7',
        explanation: '4...Nd7 blocks the queen’s view of d6 and e8.',
      },
      {
        afterPly: 10,
        question: 'Play White’s smothered mate on move 6.',
        answerType: 'san',
        expected: 'Nd6#',
        explanation: '6. Nd6# is mate because the e7 pawn is pinned by White’s queen on e2.',
      },
    ],
  },
  {
    id: 'blackburne-shilling',
    title: 'Blackburne Shilling Trap',
    players: 'Classical Italian Trap',
    year: 1899,
    opening: 'Italian Game',
    winningSide: 'b',
    difficulty: 1,
    moves: [
      'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5', 'Qg5',
      'Nxf7', 'Qxg2', 'Rf1', 'Qxe4+', 'Be2', 'Nf3#',
    ],
    checks: [
      {
        afterPly: 6,
        question: 'Where did Black jump their c6 knight?',
        answerType: 'square',
        expected: 'd4',
        explanation: '3...Nd4 baits Nxe5.',
      },
      {
        afterPly: 12,
        question: 'Where is Black’s queen after 6...Qxe4+?',
        answerType: 'square',
        expected: 'e4',
        explanation: 'Black’s queen swung from g5 to g2 to e4 with check.',
      },
      {
        afterPly: 13,
        question: 'Play Black’s smothered checkmate on move 7.',
        answerType: 'san',
        expected: 'Nf3#',
        explanation: '7...Nf3# is mate because White’s e2 bishop is pinned.',
      },
    ],
  },
  {
    id: 'alekhine-five-queens',
    title: 'Vienna Miniature',
    players: 'Rudolf Spielmann vs Robert Wahle',
    year: 1926,
    opening: 'French Defense',
    winningSide: 'w',
    difficulty: 2,
    moves: [
      'e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'exd5', 'exd5',
      'Bg5', 'Bb4', 'Bd3', 'O-O', 'Nge2', 'Re8', 'O-O', 'c6',
      'Ng3', 'h6', 'Bd2', 'Bg4', 'f3', 'Be6', 'Nce2', 'Bd6',
      'Nf4', 'Qc7',
    ],
    checks: [
      {
        afterPly: 10,
        question: 'Where is Black’s dark-squared bishop on move 5?',
        answerType: 'square',
        expected: 'b4',
        explanation: '5...Bb4 pins the c3 knight.',
      },
      {
        afterPly: 16,
        question: 'Which square is Black’s rook occupying after move 7?',
        answerType: 'square',
        expected: 'e8',
        explanation: '7...Re8 claims the open e-file.',
      },
      {
        afterPly: 24,
        question: 'Where did Black’s b4 bishop retreat on move 12?',
        answerType: 'square',
        expected: 'd6',
        explanation: '12...Bd6 aims at h2.',
      },
    ],
  },
  {
    id: 'budapest-smothered',
    title: 'Budapest Smothered Mate',
    players: 'Classical Budapest Gambit Trap',
    year: 1918,
    opening: 'Budapest Gambit',
    winningSide: 'b',
    difficulty: 1,
    moves: [
      'd4', 'Nf6', 'c4', 'e5', 'dxe5', 'Ng4', 'Bf4', 'Nc6',
      'Nf3', 'Bb4+', 'Nbd2', 'Qe7', 'a3', 'Ngxe5', 'axb4', 'Nd3#',
    ],
    checks: [
      {
        afterPly: 10,
        question: 'Which square did Black’s dark-squared bishop give check from?',
        answerType: 'square',
        expected: 'b4',
        explanation: '5...Bb4+ forced White to block with Nbd2.',
      },
      {
        afterPly: 15,
        question: 'Play Black’s smothered checkmate on move 8.',
        answerType: 'san',
        expected: 'Nd3#',
        explanation: '8...Nd3# is checkmate because White’s e2 pawn is pinned by Black’s e7 queen.',
      },
    ],
  },
];
