import type {
  DailyRingBlock,
  DrillDefinition,
  DrillFormatTag,
  DrillId,
  DrillSrsState,
  PerspectiveMode,
  PerspectivePolicy,
  RingMilestone,
  SessionRecord,
  StageDefinition,
  StageId,
  TierLevel,
} from '../types/chess';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Spaced-repetition intervals in days: Box 0 = learning, Box 1..5 = 1d, 3d, 7d, 14d, 30d. */
export const SRS_INTERVALS_DAYS = [0, 1, 3, 7, 14, 30] as const;

export const SRS_BOX_LABELS = [
  'Learning',
  'Box 1 · 1d',
  'Box 2 · 3d',
  'Box 3 · 7d',
  'Box 4 · 14d',
  'Box 5 · 30d',
] as const;

export const STAGES: StageDefinition[] = [
  {
    id: 1,
    ringName: 'The Board',
    title: 'Stage 1: The Board',
    weeksLabel: 'Weeks 1–2',
    goal: 'Build pure full-board notation speed from labeled to blank board, then map every quadrant with overlapping visual and blind path traces.',
    capstoneId: 'full-blind',
    drillIds: [
      'board-notation',
      'q1-board',
      'q1-blind',
      'q2-board',
      'half-blind',
      'q3-board',
      'q3-blind',
      'q4-board',
      'upper-half-blind',
      'full-board',
      'full-blind',
    ],
  },
  {
    id: 2,
    ringName: 'Piece Vision',
    title: 'Stage 2: Piece Vision',
    weeksLabel: 'Weeks 3–4',
    goal: 'Master one piece family at a time—board reach first, then blind movement from both sides, then enemy threats.',
    capstoneId: 'safe-navigation',
    drillIds: [
      'rook-vision',
      'bishop-vision',
      'knight-vision',
      'safe-navigation',
    ],
  },
  {
    id: 3,
    ringName: 'Holding Positions',
    title: 'Stage 3: Holding Positions',
    weeksLabel: 'Weeks 5–6',
    goal: 'Start live blindfold play with just three pieces, build up to six-piece snapshots, then scale to full token games.',
    capstoneId: 'token-game',
    drillIds: [
      'mini-game',
      'snapshot-memory',
      'opening-sprint',
      'token-game',
    ],
  },
  {
    id: 4,
    ringName: 'Calculation',
    title: 'Stage 4: Calculation',
    weeksLabel: 'Weeks 7–8',
    goal: 'Expand mental calculation one half-move at a time, moving smoothly from a frozen board to a blank board.',
    capstoneId: 'deep-stepback',
    drillIds: ['memory-tactics', 'stepback-tactics', 'deep-stepback'],
  },
  {
    id: 5,
    ringName: 'Master Games',
    title: 'Stage 5: Master Games',
    weeksLabel: 'Weeks 9–10',
    goal: 'Follow short forcing traps first, replay them audio-only, then track Morphy’s complete 33-ply Opera Game.',
    capstoneId: 'master-miniatures',
    drillIds: ['short-miniatures', 'mid-miniatures', 'master-miniatures'],
  },
  {
    id: 6,
    ringName: 'Full Blindfold Play',
    title: 'Stage 6: Full Blindfold Play',
    weeksLabel: 'Weeks 11–12',
    goal: 'Shrink the safety net gradually from periodic reveals to token flashes to pure zero-peek games against Stockfish.',
    capstoneId: 'blindfold-game',
    drillIds: ['blindfold-rung-1', 'blindfold-rung-2', 'blindfold-game'],
  },
];

/** Canonical 28-step vertical progression path. */
export const DRILL_ORDER: DrillId[] = STAGES.flatMap((s) => s.drillIds);

const makeDef = (
  base: Omit<DrillDefinition, 'singleRung' | 'tierLabels' | 'perspectivePolicy' | 'formatTag'> & {
    singleRung?: boolean;
    tierLabels?: [string, string, string];
    perspectivePolicy?: PerspectivePolicy;
    formatTag?: DrillFormatTag;
  },
): DrillDefinition => ({
  singleRung: true,
  tierLabels: ['Practice', 'Practice', 'Mastered'],
  perspectivePolicy: 'white-only',
  formatTag: 'Visual',
  ...base,
});

export const DRILLS: Record<DrillId, DrillDefinition> = {
  // === STAGE 1: THE BOARD ===
  'board-notation': makeDef({
    id: 'board-notation',
    stage: 1,
    stepCode: '1',
    order: 1,
    prerequisites: [],
    title: 'Full-Board Notation',
    shortTitle: 'Board Notation',
    formatTag: 'Visual',
    scopeLabel: 'a1–h8',
    summary: 'Pure coordinate speed across all 64 squares: edge labels on, labels hidden, then almost-blank board validation.',
    whyItMatters: 'Locks down every square’s location across the full board before layering square colors or path tracing.',
    supportsAudioOnly: false,
    supportsVoice: false,
    estimatedMinutes: 2,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.85,
      minSessions: 1,
      description: '85%+ across full board (labels → blank)',
    },
  }),
  'q1-board': makeDef({
    id: 'q1-board',
    stage: 1,
    stepCode: '2',
    order: 2,
    prerequisites: ['board-notation'],
    title: 'Bottom-Left Corner: Visual Trace',
    shortTitle: 'Bottom-Left Visual',
    formatTag: 'Visual',
    scopeLabel: 'a1–d4',
    summary: 'Trace overlapping paths on a1–d4 from the dark a1 anchor, step onto an almost-blank board, then finish with blank checks.',
    whyItMatters: 'Stitches the first 16 squares together visually instead of relying on odd/even counting.',
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 2,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.85,
      minSessions: 1,
      description: '85%+ visual → blank trace on a1–d4',
    },
  }),
  'q1-blind': makeDef({
    id: 'q1-blind',
    stage: 1,
    stepCode: '3',
    order: 3,
    prerequisites: ['q1-board'],
    title: 'Bottom-Left Corner: Blind Trace',
    shortTitle: 'Bottom-Left Audio',
    formatTag: 'Audio',
    scopeLabel: 'a1–d4',
    summary: 'No board. Hear overlapping 3-step paths in a1–d4, trace them in your mind, and call the landing square color.',
    whyItMatters: 'Verifies true mental visualization across the exact 16 squares you just traced.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 2,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.85,
      minSessions: 1,
      description: '85%+ blind path trace on a1–d4',
    },
  }),
  'q2-board': makeDef({
    id: 'q2-board',
    stage: 1,
    stepCode: '4',
    order: 4,
    prerequisites: ['q1-blind'],
    title: 'Bottom-Right Corner: Visual Trace',
    shortTitle: 'Bottom-Right Visual',
    formatTag: 'Visual',
    scopeLabel: 'e1–h4',
    summary: 'Trace overlapping paths across e1–h4 from e1 dark, fade to an almost-blank grid, then validate blank.',
    whyItMatters: 'Completes the entire lower half visually with the same overlapping trail method.',
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 2,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.85,
      minSessions: 1,
      description: '85%+ visual → blank trace on e1–h4',
    },
  }),
  'half-blind': makeDef({
    id: 'half-blind',
    stage: 1,
    stepCode: '5',
    order: 5,
    prerequisites: ['q2-board'],
    title: 'Bottom Half: Blind Trace',
    shortTitle: 'Bottom Half Audio',
    formatTag: 'Audio',
    scopeLabel: 'a1–h4',
    summary: 'No board. Overlapping blind paths cross files d and e across ranks 1–4 to merge both lower corners into one map.',
    whyItMatters: 'Fuses bottom-left and bottom-right into a seamless 32-square mental half before moving up.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.85,
      minSessions: 1,
      description: '85%+ blind path trace on a1–h4',
    },
  }),
  'q3-board': makeDef({
    id: 'q3-board',
    stage: 1,
    stepCode: '6',
    order: 6,
    prerequisites: ['half-blind'],
    title: 'Top-Left Corner: Visual Trace',
    shortTitle: 'Top-Left Visual',
    formatTag: 'Visual',
    scopeLabel: 'a5–d8',
    summary: 'Trace overlapping paths in a5–d8 anchored on a5 dark, fade to an almost-blank grid, then validate blank.',
    whyItMatters: 'Builds explicit visual ownership of the upper queenside ranks instead of guessing by symmetry.',
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 2,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.85,
      minSessions: 1,
      description: '85%+ visual → blank trace on a5–d8',
    },
  }),
  'q3-blind': makeDef({
    id: 'q3-blind',
    stage: 1,
    stepCode: '7',
    order: 7,
    prerequisites: ['q3-board'],
    title: 'Top-Left Corner: Blind Trace',
    shortTitle: 'Top-Left Audio',
    formatTag: 'Audio',
    scopeLabel: 'a5–d8',
    summary: 'No board. Hear overlapping 3-step paths strictly inside a5–d8 and call each landing color blind.',
    whyItMatters: 'Locks in mental sight across ranks 5–8 on the queenside before expanding right.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 2,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.85,
      minSessions: 1,
      description: '85%+ blind path trace on a5–d8',
    },
  }),
  'q4-board': makeDef({
    id: 'q4-board',
    stage: 1,
    stepCode: '8',
    order: 8,
    prerequisites: ['q3-blind'],
    title: 'Top-Right Corner: Visual Trace',
    shortTitle: 'Top-Right Visual',
    formatTag: 'Visual',
    scopeLabel: 'e5–h8',
    summary: 'Trace the final quadrant (e5–h8) from e5 dark, step onto an almost-blank grid, then validate blank.',
    whyItMatters: 'Burns Black’s kingside castling zone (f7, g7, h8) directly into visual memory.',
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 2,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.85,
      minSessions: 1,
      description: '85%+ visual → blank trace on e5–h8',
    },
  }),
  'upper-half-blind': makeDef({
    id: 'upper-half-blind',
    stage: 1,
    stepCode: '9',
    order: 9,
    prerequisites: ['q4-board'],
    title: 'Top Half: Blind Trace',
    shortTitle: 'Top Half Audio',
    formatTag: 'Audio',
    scopeLabel: 'a5–h8',
    summary: 'No board. Overlapping blind paths cross files d and e across ranks 5–8 to merge both upper corners.',
    whyItMatters: 'Proves the entire top half reads as effortlessly as the bottom half before uniting all 64 squares.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.85,
      minSessions: 1,
      description: '85%+ blind path trace on a5–h8',
    },
  }),
  'full-board': makeDef({
    id: 'full-board',
    stage: 1,
    stepCode: '10',
    order: 10,
    prerequisites: ['upper-half-blind'],
    title: 'Full Board: White to Black',
    shortTitle: 'Full Board',
    formatTag: 'Visual',
    scopeLabel: 'a1–h8',
    summary: 'Locate all 64 squares without labels—White’s seat, Black’s 180° flip, then almost-blank validation across both sides.',
    whyItMatters: 'Unifies all four quadrants and introduces Black’s orientation once every square is already mapped.',
    supportsAudioOnly: false,
    supportsVoice: true,
    perspectivePolicy: 'intro-flip',
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.85,
      minSessions: 1,
      description: '85%+ on full board (White, Black & blank)',
    },
  }),
  'full-blind': makeDef({
    id: 'full-blind',
    stage: 1,
    stepCode: '11',
    order: 11,
    prerequisites: ['full-board'],
    title: 'Full Board: Blind Trace & Diagonals',
    shortTitle: 'Full Board Audio',
    formatTag: 'Audio',
    scopeLabel: 'a1–h8',
    summary: 'All 64 squares with no board: overlapping paths cross all four quadrants alongside instant colors and bishop diagonals.',
    whyItMatters: 'Locks full-board visualization and diagonal sight into chair-independent recall.',
    supportsAudioOnly: true,
    supportsVoice: true,
    perspectivePolicy: 'balanced-random',
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.85,
      minSessions: 1,
      description: '85%+ full-board blind closes Stage 1',
    },
  }),

  // === STAGE 2: PIECE VISION ===
  'rook-vision': makeDef({
    id: 'rook-vision',
    stage: 2,
    stepCode: '12',
    order: 12,
    prerequisites: ['full-blind'],
    title: 'Rook Lines & Blind Walk',
    shortTitle: 'Rook Vision',
    formatTag: 'Visual',
    scopeLabel: 'Files & ranks',
    summary: 'Paint Rook reach from full board to almost-blank grid, then track 2-move blind walks from White’s and Black’s seats.',
    whyItMatters: 'Straight files and ranks are the cleanest way to cement inverted up/down/left/right cues.',
    supportsAudioOnly: true,
    supportsVoice: true,
    perspectivePolicy: 'guided-both',
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: '75%+ Rook footprint & blind walk',
    },
  }),
  'bishop-vision': makeDef({
    id: 'bishop-vision',
    stage: 2,
    stepCode: '13',
    order: 13,
    prerequisites: ['rook-vision'],
    title: 'Bishop Diagonals & Blind Walk',
    shortTitle: 'Bishop Vision',
    formatTag: 'Visual',
    scopeLabel: '45° rays',
    summary: 'Paint Bishop diagonals from full board to almost-blank grid, then follow 2-move blind walks from both viewpoints.',
    whyItMatters: 'Connects Stage 1 square colors directly to diagonal movement from either side.',
    supportsAudioOnly: true,
    supportsVoice: true,
    perspectivePolicy: 'guided-both',
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: '75%+ Bishop footprint & blind walk',
    },
  }),
  'knight-vision': makeDef({
    id: 'knight-vision',
    stage: 2,
    stepCode: '14',
    order: 14,
    prerequisites: ['bishop-vision'],
    title: 'Knight Jumps & Shortest Path',
    shortTitle: 'Knight Vision',
    formatTag: 'Visual',
    scopeLabel: 'L-jumps',
    summary: 'Paint Knight orbits from full board to almost-blank grid, follow blind L-jumps from both sides, and find shortest paths.',
    whyItMatters: 'Eliminates White-only Knight bias so forks read equally fast from Black’s chair.',
    supportsAudioOnly: false,
    supportsVoice: true,
    perspectivePolicy: 'guided-both',
    estimatedMinutes: 4,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: '75%+ Knight vision & shortest path',
    },
  }),
  'safe-navigation': makeDef({
    id: 'safe-navigation',
    stage: 2,
    stepCode: '15',
    order: 15,
    prerequisites: ['knight-vision'],
    title: 'Safe Navigation',
    shortTitle: 'Safe Navigation',
    formatTag: 'Visual',
    scopeLabel: 'Hidden enemy',
    summary: 'Memorize a 3-second flashed enemy piece and dodge its attack lines across White and Black orientations.',
    whyItMatters: 'Trains tracking enemy attack lines simultaneously from either chair.',
    supportsAudioOnly: false,
    supportsVoice: true,
    perspectivePolicy: 'balanced-random',
    estimatedMinutes: 4,
    mastery: {
      minAccuracy: 0.7,
      unlockAccuracy: 0.7,
      minSessions: 1,
      description: '70%+ clean routes closes Stage 2',
    },
  }),

  // === STAGE 3: HOLDING POSITIONS ===
  'mini-game': makeDef({
    id: 'mini-game',
    stage: 3,
    stepCode: '16',
    order: 16,
    prerequisites: ['safe-navigation'],
    title: 'Three-Piece Endgame',
    shortTitle: 'Three-Piece Endgame',
    formatTag: 'Game',
    scopeLabel: 'King + Rook vs King',
    summary: 'Your first live game with just three pieces on Colored Tokens or Blank. Pass as White first, then play Black.',
    whyItMatters: 'Live moving pieces with minimal memory load—playable from either side.',
    supportsAudioOnly: false,
    supportsVoice: true,
    perspectivePolicy: 'smart-game',
    estimatedMinutes: 5,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: 'Complete mini-endgame at 75%+ legal moves',
    },
  }),
  'snapshot-memory': makeDef({
    id: 'snapshot-memory',
    stage: 3,
    stepCode: '17',
    order: 17,
    prerequisites: ['mini-game'],
    title: 'Six-Piece Snapshots',
    shortTitle: 'Six-Piece Snapshots',
    formatTag: 'Visual',
    scopeLabel: 'Tokens → Blank',
    summary: 'Memorize 5–6 pieces from alternating White and Black views, switch to Tokens or Blank, and answer 3 recall checks.',
    whyItMatters: 'Builds side-neutral multi-piece visual chunking before facing 32 pieces.',
    supportsAudioOnly: false,
    supportsVoice: true,
    perspectivePolicy: 'balanced-random',
    estimatedMinutes: 4,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: '75%+ snapshot probes correct',
    },
  }),
  'opening-sprint': makeDef({
    id: 'opening-sprint',
    stage: 3,
    stepCode: '18',
    order: 18,
    prerequisites: ['snapshot-memory'],
    title: 'Opening Sprint',
    shortTitle: 'Opening Sprint',
    formatTag: 'Game',
    scopeLabel: 'First 4–8 moves',
    summary: 'Play the first 4–8 moves on Tokens or Blank. Starts as White, recommends Black after your first pass, then Mix.',
    whyItMatters: 'Makes the full 32-piece opening feel calm whether you move first or answer 1. e4.',
    supportsAudioOnly: true,
    supportsVoice: true,
    perspectivePolicy: 'smart-game',
    estimatedMinutes: 5,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: 'Complete opening sprint at 75%+ legality',
    },
  }),
  'token-game': makeDef({
    id: 'token-game',
    stage: 3,
    stepCode: '19',
    order: 19,
    prerequisites: ['opening-sprint'],
    title: 'Full Token Game',
    shortTitle: 'Full Token Game',
    formatTag: 'Game',
    scopeLabel: '32 pieces',
    summary: 'Full game vs Stockfish fading from Colored Tokens to Neutral to Fade-Out, balancing White, Black, and Mix.',
    whyItMatters: 'Trains full-game piece identity memory from both sides of the board.',
    supportsAudioOnly: false,
    supportsVoice: true,
    perspectivePolicy: 'smart-game',
    estimatedMinutes: 10,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: 'Complete token game at 75%+ closes Stage 3',
    },
  }),

  // === STAGE 4: CALCULATION ===
  'memory-tactics': makeDef({
    id: 'memory-tactics',
    stage: 4,
    stepCode: '20',
    order: 20,
    prerequisites: ['token-game'],
    title: 'Memory Tactics',
    shortTitle: 'Memory Tactics',
    formatTag: 'Visual',
    scopeLabel: '4–6 pieces',
    summary: 'Memorize a small tactical position (White and Black finishes mixed), hide the pieces, and play the winning blow.',
    whyItMatters: 'Keeps checkmates and forks sharp from both White’s and Black’s perspectives.',
    supportsAudioOnly: false,
    supportsVoice: true,
    perspectivePolicy: 'balanced-random',
    estimatedMinutes: 5,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: '75%+ memory tactics solved',
    },
  }),
  'stepback-tactics': makeDef({
    id: 'stepback-tactics',
    stage: 4,
    stepCode: '21',
    order: 21,
    prerequisites: ['memory-tactics'],
    title: 'Short Stepback Tactics',
    shortTitle: 'Short Stepback',
    formatTag: 'Visual',
    scopeLabel: '1–2 blind moves',
    summary: 'Study the board, step through 1 or 2 blind moves from either side, then find the winning tactic.',
    whyItMatters: 'Trains the move-update loop symmetrically for both White and Black.',
    supportsAudioOnly: false,
    supportsVoice: true,
    perspectivePolicy: 'balanced-random',
    estimatedMinutes: 5,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: '75%+ 1–2 ply stepbacks solved',
    },
  }),
  'deep-stepback': makeDef({
    id: 'deep-stepback',
    stage: 4,
    stepCode: '22',
    order: 22,
    prerequisites: ['stepback-tactics'],
    title: 'Deep Stepback Tactics',
    shortTitle: 'Deep Stepback',
    formatTag: 'Visual',
    scopeLabel: '3–4 blind moves',
    summary: 'Hold a 3 to 4 half-move forcing chain mentally across mixed White and Black tactics.',
    whyItMatters: 'Prevents board drift during sharp forcing sequences from either side.',
    supportsAudioOnly: false,
    supportsVoice: true,
    perspectivePolicy: 'balanced-random',
    estimatedMinutes: 6,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: '75%+ deep stepbacks closes Stage 4',
    },
  }),

  // === STAGE 5: MASTER GAMES ===
  'short-miniatures': makeDef({
    id: 'short-miniatures',
    stage: 5,
    stepCode: '23',
    order: 23,
    prerequisites: ['deep-stepback'],
    title: 'Short Trap Miniatures',
    shortTitle: 'Short Traps',
    formatTag: 'Audio',
    scopeLabel: '8–16 plies',
    summary: 'Follow short White and Black traps oriented to the winning side, then replay them audio-only.',
    whyItMatters: 'Pairs visual move-sheet flow with pure audio replay from both White and Black viewpoints.',
    supportsAudioOnly: true,
    supportsVoice: true,
    perspectivePolicy: 'balanced-random',
    estimatedMinutes: 5,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: '75%+ checks on a short miniature',
    },
  }),
  'mid-miniatures': makeDef({
    id: 'mid-miniatures',
    stage: 5,
    stepCode: '24',
    order: 24,
    prerequisites: ['short-miniatures'],
    title: 'Classical Miniatures',
    shortTitle: 'Classical Miniatures',
    formatTag: 'Audio',
    scopeLabel: '18–26 plies',
    summary: 'Track 18–26 ply master games with a Last-2 move sheet, flip sides anytime, and step up to audio-only.',
    whyItMatters: 'Bridges short traps to full-length blindfold games from either perspective.',
    supportsAudioOnly: true,
    supportsVoice: true,
    perspectivePolicy: 'balanced-random',
    estimatedMinutes: 7,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: '75%+ checks on an 18–26 ply miniature',
    },
  }),
  'master-miniatures': makeDef({
    id: 'master-miniatures',
    stage: 5,
    stepCode: '25',
    order: 25,
    prerequisites: ['mid-miniatures'],
    title: 'Morphy’s Opera Game',
    shortTitle: 'Opera Game',
    formatTag: 'Audio',
    scopeLabel: '33 plies',
    summary: 'Follow Morphy’s complete 1858 miniature blindfolded—from White’s attack or flipped to Black’s defense.',
    whyItMatters: 'Classic benchmark proving your board holds cleanly from Move 1 to checkmate.',
    supportsAudioOnly: true,
    supportsVoice: true,
    perspectivePolicy: 'balanced-random',
    estimatedMinutes: 8,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: '75%+ checks on Opera Game closes Stage 5',
    },
  }),

  // === STAGE 6: FULL BLINDFOLD PLAY ===
  'blindfold-rung-1': makeDef({
    id: 'blindfold-rung-1',
    stage: 6,
    stepCode: '26',
    order: 26,
    prerequisites: ['master-miniatures'],
    title: 'Auto-Reveal Blindfold Game',
    shortTitle: 'Auto-Reveal Game',
    formatTag: 'Game',
    scopeLabel: 'Flash every 4m',
    summary: 'Blank board vs Stockfish with a brief auto-reveal every 4 moves. Pass as White, then play Black, then Mix.',
    whyItMatters: 'Builds full-game blindfold endurance from both seats with a safety net.',
    supportsAudioOnly: true,
    supportsVoice: true,
    perspectivePolicy: 'smart-game',
    estimatedMinutes: 10,
    mastery: {
      minAccuracy: 0.8,
      unlockAccuracy: 0.8,
      minStreakOrDepth: 12,
      minSessions: 1,
      description: 'Play 12+ plies at 80%+ legal moves',
    },
  }),
  'blindfold-rung-2': makeDef({
    id: 'blindfold-rung-2',
    stage: 6,
    stepCode: '27',
    order: 27,
    prerequisites: ['blindfold-rung-1'],
    title: 'Token-Flash Blindfold Game',
    shortTitle: 'Token-Flash Game',
    formatTag: 'Game',
    scopeLabel: '0 full peeks',
    summary: 'Blank board with zero full peeks—recover only via 2-second token flashes or Verbal Anchor, White then Black.',
    whyItMatters: 'Removes full-board crutches symmetrically across both colors.',
    supportsAudioOnly: true,
    supportsVoice: true,
    perspectivePolicy: 'smart-game',
    estimatedMinutes: 12,
    mastery: {
      minAccuracy: 0.8,
      unlockAccuracy: 0.8,
      minStreakOrDepth: 16,
      maxPeeks: 0,
      minSessions: 1,
      description: 'Play 16+ plies at 80%+ with 0 full peeks',
    },
  }),
  'blindfold-game': makeDef({
    id: 'blindfold-game',
    stage: 6,
    stepCode: '28',
    order: 28,
    isCapstone: true,
    prerequisites: ['blindfold-rung-2'],
    title: 'Pure Blindfold Game',
    shortTitle: 'Pure Blindfold',
    formatTag: 'Game',
    scopeLabel: '0 peeks',
    summary: 'Full zero-peek game vs Stockfish (700–1800 Elo). Complete as White, prove it as Black, then play Random coin-flip.',
    whyItMatters: 'Your 90-day goal: playing complete blindfold games cleanly from either side of the board.',
    supportsAudioOnly: true,
    supportsVoice: true,
    perspectivePolicy: 'smart-game',
    estimatedMinutes: 15,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.85,
      minStreakOrDepth: 20,
      maxPeeks: 0,
      minSessions: 1,
      description: 'Play 20+ blind plies with 0 peeks & 85%+ legality',
    },
  }),

  // === LEGACY COMPATIBILITY DEFINITIONS (for any earlier saved sessions) ===
  'coords-guided': makeDef({
    id: 'coords-guided', stage: 1, stepCode: 'L1', order: 80, prerequisites: [],
    title: 'Find Squares (With Labels)', shortTitle: 'Squares (Labels)', summary: 'Legacy drill.', whyItMatters: '',
    supportsAudioOnly: false, supportsVoice: false, estimatedMinutes: 2,
    mastery: { minAccuracy: 0.85, description: '85%+' },
  }),
  coordinates: makeDef({
    id: 'coordinates', stage: 1, stepCode: 'L2', order: 81, prerequisites: [],
    title: 'Find Squares (No Labels)', shortTitle: 'Squares (No Labels)', summary: 'Legacy drill.', whyItMatters: '',
    supportsAudioOnly: false, supportsVoice: false, estimatedMinutes: 3,
    mastery: { minAccuracy: 0.85, description: '85%+' },
  }),
  'color-map': makeDef({
    id: 'color-map', stage: 1, stepCode: 'L3', order: 82, prerequisites: [],
    title: 'Color Map', shortTitle: 'Color Map', summary: 'Legacy drill.', whyItMatters: '',
    supportsAudioOnly: false, supportsVoice: true, estimatedMinutes: 3,
    mastery: { minAccuracy: 0.85, description: '85%+' },
  }),
  'square-colors': makeDef({
    id: 'square-colors', stage: 1, stepCode: 'L4', order: 83, prerequisites: [],
    title: 'Blind Square Colors', shortTitle: 'Blind Colors', summary: 'Legacy drill.', whyItMatters: '',
    supportsAudioOnly: true, supportsVoice: true, estimatedMinutes: 3,
    mastery: { minAccuracy: 0.85, description: '85%+' },
  }),
  'same-diagonal': makeDef({
    id: 'same-diagonal', stage: 1, stepCode: 'L5', order: 84, prerequisites: [],
    title: 'Diagonal Sight', shortTitle: 'Diagonals', summary: 'Legacy drill.', whyItMatters: '',
    supportsAudioOnly: true, supportsVoice: true, estimatedMinutes: 3,
    mastery: { minAccuracy: 0.8, description: '80%+' },
  }),
  'piece-footprints': makeDef({
    id: 'piece-footprints', stage: 2, stepCode: 'L6', order: 85, prerequisites: [],
    title: 'Piece Footprints', shortTitle: 'Footprints', summary: 'Legacy drill.', whyItMatters: '',
    supportsAudioOnly: false, supportsVoice: false, estimatedMinutes: 3,
    mastery: { minAccuracy: 0.8, description: '80%+' },
  }),
  'piece-walk': makeDef({
    id: 'piece-walk', stage: 2, stepCode: 'L7', order: 86, prerequisites: [],
    title: 'Directional Piece Walk', shortTitle: 'Piece Walk', summary: 'Legacy drill.', whyItMatters: '',
    supportsAudioOnly: true, supportsVoice: true, estimatedMinutes: 4,
    mastery: { minAccuracy: 0.75, description: '75%+' },
  }),
  'shortest-path': makeDef({
    id: 'shortest-path', stage: 2, stepCode: 'L8', order: 87, prerequisites: [],
    title: 'Shortest Path', shortTitle: 'Shortest Path', summary: 'Legacy drill.', whyItMatters: '',
    supportsAudioOnly: false, supportsVoice: true, estimatedMinutes: 4,
    mastery: { minAccuracy: 0.75, description: '75%+' },
  }),
  'ring-1-capstone': makeDef({
    id: 'ring-1-capstone', stage: 1, stepCode: '1C', order: 90, prerequisites: [],
    title: 'Stage 1 Trial', shortTitle: 'Stage 1 Trial', summary: 'Legacy trial.', whyItMatters: '',
    supportsAudioOnly: false, supportsVoice: false, estimatedMinutes: 3,
    mastery: { minAccuracy: 0.85, description: '85%+' },
  }),
  'ring-2-capstone': makeDef({
    id: 'ring-2-capstone', stage: 2, stepCode: '2C', order: 91, prerequisites: [],
    title: 'Stage 2 Trial', shortTitle: 'Stage 2 Trial', summary: 'Legacy trial.', whyItMatters: '',
    supportsAudioOnly: false, supportsVoice: false, estimatedMinutes: 4,
    mastery: { minAccuracy: 0.67, description: '2/3 clean' },
  }),
  'ring-3-capstone': makeDef({
    id: 'ring-3-capstone', stage: 3, stepCode: '3C', order: 92, prerequisites: [],
    title: 'Stage 3 Trial', shortTitle: 'Stage 3 Trial', summary: 'Legacy trial.', whyItMatters: '',
    supportsAudioOnly: false, supportsVoice: false, estimatedMinutes: 8,
    mastery: { minAccuracy: 0.75, description: '75%+' },
  }),
  'ring-4-capstone': makeDef({
    id: 'ring-4-capstone', stage: 4, stepCode: '4C', order: 93, prerequisites: [],
    title: 'Stage 4 Trial', shortTitle: 'Stage 4 Trial', summary: 'Legacy trial.', whyItMatters: '',
    supportsAudioOnly: false, supportsVoice: false, estimatedMinutes: 6,
    mastery: { minAccuracy: 0.8, description: '80%+' },
  }),
  'audio-miniatures': makeDef({
    id: 'audio-miniatures', stage: 5, stepCode: '5B', order: 94, prerequisites: [],
    title: 'Audio Replay', shortTitle: 'Audio Replay', summary: 'Audio replay.', whyItMatters: '',
    supportsAudioOnly: true, supportsVoice: true, estimatedMinutes: 8,
    mastery: { minAccuracy: 0.75, description: '75%+' },
  }),
  'ring-5-capstone': makeDef({
    id: 'ring-5-capstone', stage: 5, stepCode: '5C', order: 95, prerequisites: [],
    title: 'Opera Game Trial', shortTitle: 'Opera Game', summary: 'Legacy trial.', whyItMatters: '',
    supportsAudioOnly: true, supportsVoice: true, estimatedMinutes: 8,
    mastery: { minAccuracy: 0.75, description: '75%+' },
  }),
  'blindfold-rung-3': makeDef({
    id: 'blindfold-rung-3', stage: 6, stepCode: '6C', order: 97, prerequisites: [],
    title: 'Single-Lifeline Blindfold', shortTitle: '1 Peek Max', summary: 'Legacy rung.', whyItMatters: '',
    supportsAudioOnly: true, supportsVoice: true, estimatedMinutes: 14,
    mastery: { minAccuracy: 0.82, description: '82%+' },
  }),
  'same-color': makeDef({
    id: 'same-color', stage: 1, stepCode: '1b', order: 98, prerequisites: [],
    title: 'Same Color Pair', shortTitle: 'Same Color', summary: 'Compare 2 square colors.', whyItMatters: '',
    supportsAudioOnly: true, supportsVoice: true, estimatedMinutes: 3,
    mastery: { minAccuracy: 0.85, description: '85%+' },
  }),
  'sister-squares': makeDef({
    id: 'sister-squares', stage: 1, stepCode: '1c', order: 99, prerequisites: [],
    title: 'Sister Squares', shortTitle: 'Sister Squares', summary: '180° center mirror.', whyItMatters: '',
    supportsAudioOnly: true, supportsVoice: true, estimatedMinutes: 3,
    mastery: { minAccuracy: 0.85, description: '85%+' },
  }),
  'two-knights': makeDef({
    id: 'two-knights', stage: 2, stepCode: '2b', order: 100, prerequisites: [],
    title: '2-Move Knight Reach', shortTitle: '2-Move Knight', summary: 'Knight 2-move check.', whyItMatters: '',
    supportsAudioOnly: true, supportsVoice: true, estimatedMinutes: 3,
    mastery: { minAccuracy: 0.8, description: '80%+' },
  }),
  'colliding-pieces': makeDef({
    id: 'colliding-pieces', stage: 2, stepCode: '2c', order: 101, prerequisites: [],
    title: 'Colliding Pieces', shortTitle: 'Collisions', summary: 'Shared 1-move square.', whyItMatters: '',
    supportsAudioOnly: true, supportsVoice: true, estimatedMinutes: 4,
    mastery: { minAccuracy: 0.75, description: '75%+' },
  }),
};

function startOfDayMs(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function sessionMeetsTierPass(
  drillId: DrillId,
  s: SessionRecord,
  _tier: TierLevel = 3,
): boolean {
  const m = DRILLS[drillId].mastery;
  if (s.accuracy < m.minAccuracy) return false;
  if (m.maxAvgMs && s.avgResponseMs > m.maxAvgMs) return false;
  if (m.minStreakOrDepth && (s.maxBlindPlies ?? 0) < m.minStreakOrDepth) return false;
  if (m.maxPeeks !== undefined && (s.peeksUsed ?? 0) > m.maxPeeks) return false;
  return true;
}

export function sessionMeetsMastery(drillId: DrillId, s: SessionRecord): boolean {
  return sessionMeetsTierPass(drillId, s, 3);
}

export function computeAllDrillSrs(
  sessions: SessionRecord[],
  now = Date.now(),
): Record<DrillId, DrillSrsState> {
  const todayStart = startOfDayMs(now);
  const allIds = Object.keys(DRILLS) as DrillId[];
  const byDrill = new Map<DrillId, SessionRecord[]>();
  for (const id of allIds) byDrill.set(id, []);
  for (const s of sessions) {
    if (byDrill.has(s.drillId)) byDrill.get(s.drillId)!.push(s);
  }

  const raw = {} as Record<DrillId, DrillSrsState>;

  for (const id of allIds) {
    const history = [...(byDrill.get(id) ?? [])].sort(
      (a, b) => a.completedAt - b.completedAt,
    );
    const def = DRILLS[id];

    let box = 0;
    let lastBoxAdvanceDay = -1;
    let bestAccuracy: number | null = null;
    let bestAvgMs: number | null = null;
    let lastPracticedAt: number | null = null;
    let practicedToday = false;
    let nextReviewAt: number | null = null;
    let masteredW = false;
    let masteredB = false;

    for (const s of history) {
      const sDay = startOfDayMs(s.completedAt);
      lastPracticedAt = s.completedAt;
      if (sDay >= todayStart) practicedToday = true;

      if (bestAccuracy === null || s.accuracy > bestAccuracy) bestAccuracy = s.accuracy;
      if (bestAvgMs === null || s.avgResponseMs < bestAvgMs) bestAvgMs = s.avgResponseMs;

      const metMastery = sessionMeetsMastery(id, s);
      const lapsed = s.accuracy < def.mastery.minAccuracy - 0.1;

      if (metMastery) {
        if (s.perspective === 'b') masteredB = true;
        else if (s.perspective === 'mixed') {
          masteredW = true;
          masteredB = true;
        } else {
          masteredW = true;
        }
        if (box === 0) {
          box = 1;
          lastBoxAdvanceDay = sDay;
        } else if (
          sDay > lastBoxAdvanceDay &&
          (!nextReviewAt || s.completedAt >= nextReviewAt - DAY_MS * 0.5)
        ) {
          box = Math.min(SRS_INTERVALS_DAYS.length - 1, box + 1);
          lastBoxAdvanceDay = sDay;
        }
        nextReviewAt = sDay + SRS_INTERVALS_DAYS[box] * DAY_MS;
      } else if (box > 0 && lapsed) {
        box = Math.max(1, box - 2);
        lastBoxAdvanceDay = sDay;
        nextReviewAt = sDay + SRS_INTERVALS_DAYS[box] * DAY_MS;
      } else if (box > 0) {
        nextReviewAt = sDay + DAY_MS;
      }
    }

    const mastered = box >= 1;
    const intervalDays = SRS_INTERVALS_DAYS[box];
    const daysUntilDue =
      nextReviewAt !== null ? Math.ceil((nextReviewAt - todayStart) / DAY_MS) : null;
    const dueNow = box > 0 && nextReviewAt !== null && todayStart >= nextReviewAt;

    raw[id] = {
      drillId: id,
      status: 'locked',
      unlocked: false,
      tiersCompleted: { 1: mastered, 2: mastered, 3: mastered },
      highestTierCompleted: mastered ? 3 : 0,
      recommendedTier: 1,
      passedUnlockGate: mastered,
      mastered,
      box,
      intervalDays,
      nextReviewAt,
      daysUntilDue,
      dueNow,
      sessionsCount: history.length,
      bestAccuracy,
      bestAvgMs,
      lastPracticedAt,
      practicedToday,
      sidesMastered: { w: masteredW, b: masteredB },
      missingPrerequisites: [],
    };
  }

  for (const id of allIds) {
    const def = DRILLS[id];
    const st = raw[id];
    const missing = def.prerequisites.filter((prereqId) => !raw[prereqId]?.mastered);
    st.missingPrerequisites = missing;
    st.unlocked = missing.length === 0 || st.sessionsCount > 0;

    if (st.box >= 1) st.status = st.dueNow ? 'review-due' : 'scheduled';
    else if (st.sessionsCount > 0) st.status = 'learning';
    else if (st.unlocked) st.status = 'available';
    else st.status = 'locked';
  }

  return raw;
}

export function isDrillMastered(drillId: DrillId, sessions: SessionRecord[]): boolean {
  return computeAllDrillSrs(sessions)[drillId]?.mastered ?? false;
}

export function getStageProgress(stageId: StageId, sessions: SessionRecord[]): number {
  const stage = STAGES.find((s) => s.id === stageId);
  if (!stage) return 0;
  const srs = computeAllDrillSrs(sessions);
  let done = 0;
  for (const id of stage.drillIds) {
    if (srs[id]?.mastered) done += 1;
    else if ((srs[id]?.sessionsCount ?? 0) > 0) done += 0.35;
  }
  return Math.min(1, done / stage.drillIds.length);
}

export function getActiveStage(sessions: SessionRecord[]): StageId {
  const srs = computeAllDrillSrs(sessions);
  for (const id of DRILL_ORDER) {
    if (!srs[id].mastered) return DRILLS[id].stage;
  }
  return 6;
}

export function getCurrentStepId(sessions: SessionRecord[]): DrillId {
  const srs = computeAllDrillSrs(sessions);
  return DRILL_ORDER.find((id) => !srs[id].mastered) ?? 'blindfold-game';
}

export function getNextStepId(drillId: DrillId): DrillId | null {
  const idx = DRILL_ORDER.indexOf(drillId);
  if (idx === -1 || idx + 1 >= DRILL_ORDER.length) return null;
  return DRILL_ORDER[idx + 1];
}

/**
 * Smart perspective recommendation for a drill based on its stage policy and mastery history:
 * - Stages 1 (Steps 1–4): White only until the base map is locked.
 * - Step 5 / Stage 2 Guided: White -> Black inside each run; Mix for repeated focus.
 * - Balanced random drills (Steps 6, 10, 12, 15–20): Mix by default.
 * - Live games (Steps 11, 13, 14, 21–23): White until White passes -> Black until Black passes -> Random!
 */
export function getRecommendedSide(
  drillId: DrillId,
  sessions: SessionRecord[],
): PerspectiveMode {
  const def = DRILLS[drillId];
  if (!def) return 'w';
  if (def.perspectivePolicy === 'white-only') return 'w';
  if (def.perspectivePolicy === 'balanced-random') return 'random';

  const srs = computeAllDrillSrs(sessions)[drillId];
  if (def.perspectivePolicy === 'smart-game') {
    if (!srs?.sidesMastered.w) return 'w';
    if (!srs?.sidesMastered.b) return 'b';
    return 'random';
  }
  // intro-flip / guided-both
  if (srs?.sidesMastered.w && srs?.sidesMastered.b) return 'random';
  return 'random';
}

export function computeSideBalance(sessions: SessionRecord[]): {
  white: number;
  black: number;
  mixed: number;
  blackSharePct: number;
} {
  let white = 0;
  let black = 0;
  let mixed = 0;
  for (const s of sessions) {
    if (s.perspective === 'b') black++;
    else if (s.perspective === 'mixed') mixed++;
    else white++;
  }
  const effectiveWhite = white + mixed * 0.5;
  const effectiveBlack = black + mixed * 0.5;
  const total = effectiveWhite + effectiveBlack;
  return {
    white,
    black,
    mixed,
    blackSharePct: total > 0 ? Math.round((effectiveBlack / total) * 100) : 0,
  };
}

export function computeRingMilestones(
  sessions: SessionRecord[],
  startDateIso: string,
): RingMilestone[] {
  const startMs = new Date(`${startDateIso}T00:00:00`).getTime();
  return STAGES.map((stage) => {
    const capId = stage.capstoneId;
    if (!capId) {
      return { stage: stage.id, ringName: stage.ringName, closed: false, closedAt: null, dayClosed: null };
    }
    const passing = sessions
      .filter((s) => s.drillId === capId && sessionMeetsMastery(capId, s))
      .sort((a, b) => a.completedAt - b.completedAt);
    const first = passing[0];
    if (!first) {
      return { stage: stage.id, ringName: stage.ringName, closed: false, closedAt: null, dayClosed: null };
    }
    const dayClosed = Math.max(1, Math.floor((first.completedAt - startMs) / DAY_MS) + 1);
    return {
      stage: stage.id,
      ringName: stage.ringName,
      closed: true,
      closedAt: first.completedAt,
      dayClosed,
    };
  });
}

export function getDayNumber(startDateIso: string): number {
  const start = new Date(`${startDateIso}T00:00:00`);
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - start.getTime()) / DAY_MS);
  return Math.max(1, Math.min(90, diffDays + 1));
}

export function getTodaySessions(sessions: SessionRecord[]): SessionRecord[] {
  const todayStart = startOfDayMs(Date.now());
  return sessions.filter((s) => s.completedAt >= todayStart);
}

export function getDueReviews(
  sessions: SessionRecord[],
  now = Date.now(),
): DrillSrsState[] {
  const srsMap = computeAllDrillSrs(sessions, now);
  return DRILL_ORDER.map((id) => srsMap[id])
    .filter((st) => st.dueNow)
    .sort((a, b) => (a.daysUntilDue ?? 0) - (b.daysUntilDue ?? 0) || a.box - b.box);
}

export function getUpcomingReviews(
  sessions: SessionRecord[],
  now = Date.now(),
): DrillSrsState[] {
  const srsMap = computeAllDrillSrs(sessions, now);
  return DRILL_ORDER.map((id) => srsMap[id])
    .filter((st) => st.box >= 1 && !st.dueNow && st.daysUntilDue !== null)
    .sort((a, b) => (a.daysUntilDue ?? 99) - (b.daysUntilDue ?? 99));
}

export function buildDailyRing(
  sessions: SessionRecord[],
  now = Date.now(),
): DailyRingBlock[] {
  const srsMap = computeAllDrillSrs(sessions, now);
  const blocks: DailyRingBlock[] = [];
  const used = new Set<DrillId>();

  for (const st of getDueReviews(sessions, now).slice(0, 2)) {
    const def = DRILLS[st.drillId];
    blocks.push({
      kind: 'review',
      label: `Spaced review · ${SRS_BOX_LABELS[st.box]}`,
      reason: `Due today — pass to extend interval to ${SRS_INTERVALS_DAYS[Math.min(5, st.box + 1)]}d.`,
      drillId: st.drillId,
      stage: def.stage,
      targetTier: 3,
      completed: false,
      srs: st,
    });
    used.add(st.drillId);
  }

  const current = DRILL_ORDER.map((id) => srsMap[id]).find(
    (st) => st.unlocked && !st.mastered && !used.has(st.drillId),
  );
  if (current) {
    const def = DRILLS[current.drillId];
    blocks.push({
      kind: 'focus',
      label: `Step ${def.stepCode} · Next up`,
      reason: def.summary,
      drillId: current.drillId,
      stage: def.stage,
      targetTier: 1,
      completed: false,
      srs: current,
    });
    used.add(current.drillId);
  }

  const nextLocked = DRILL_ORDER.map((id) => srsMap[id]).find(
    (st) => !st.unlocked && !used.has(st.drillId),
  );
  if (nextLocked) {
    const def = DRILLS[nextLocked.drillId];
    blocks.push({
      kind: 'locked',
      label: `Step ${def.stepCode} · Up next`,
      reason: `Unlocks after Step ${DRILLS[nextLocked.missingPrerequisites[0]]?.stepCode}.`,
      drillId: nextLocked.drillId,
      stage: def.stage,
      targetTier: 1,
      completed: false,
      srs: nextLocked,
    });
  }

  return blocks;
}

export function computeStreakDays(sessions: SessionRecord[]): number {
  if (sessions.length === 0) return 0;
  const days = new Set<string>();
  for (const s of sessions) {
    const d = new Date(s.completedAt);
    days.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
  }
  let streak = 0;
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);

  const todayKey = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
  if (!days.has(todayKey)) cursor.setDate(cursor.getDate() - 1);

  while (true) {
    const key = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
    if (!days.has(key)) break;
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
