import type {
  DailyRingBlock,
  DrillDefinition,
  DrillId,
  DrillSrsState,
  RingMilestone,
  SessionRecord,
  StageDefinition,
  StageId,
  TierLevel,
} from '../types/chess';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Spaced-repetition intervals in days by SRS box: Box 0 = learning, Box 1..5 = 1d, 3d, 7d, 14d, 30d. */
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
    title: 'Ring 1: The Board',
    weeksLabel: 'Weeks 1–2',
    goal: 'Make all 64 addresses, square colors, and diagonals automatic so they cost zero working memory.',
    capstoneId: 'ring-1-capstone',
    drillIds: [
      'coordinates',
      'color-map',
      'square-colors',
      'same-diagonal',
      'ring-1-capstone',
    ],
  },
  {
    id: 2,
    ringName: 'Piece Vision',
    title: 'Ring 2: Piece Vision',
    weeksLabel: 'Weeks 3–4',
    goal: 'Turn static squares into living force fields: footprints, directional movement, orbits, and enemy rays.',
    capstoneId: 'ring-2-capstone',
    drillIds: [
      'piece-footprints',
      'piece-walk',
      'shortest-path',
      'safe-navigation',
      'ring-2-capstone',
    ],
  },
  {
    id: 3,
    ringName: 'Holding Positions',
    title: 'Ring 3: Holding Positions',
    weeksLabel: 'Weeks 5–6',
    goal: 'Scale working memory from 2 pieces to 32 via static chunking, mini-endgames, opening sprints, and tokens.',
    capstoneId: 'ring-3-capstone',
    drillIds: [
      'snapshot-memory',
      'mini-game',
      'opening-sprint',
      'token-game',
      'ring-3-capstone',
    ],
  },
  {
    id: 4,
    ringName: 'Calculation',
    title: 'Ring 4: Blindfold Calculation',
    weeksLabel: 'Weeks 7–8',
    goal: 'Mentally update positions 1–4 half-moves forward and still spot forcing checkmates, forks, and skewers.',
    capstoneId: 'ring-4-capstone',
    drillIds: [
      'memory-tactics',
      'stepback-tactics',
      'deep-stepback',
      'ring-4-capstone',
    ],
  },
  {
    id: 5,
    ringName: 'Game Flow',
    title: 'Ring 5: Game Flow',
    weeksLabel: 'Weeks 9–10',
    goal: 'Follow real 10–35 move games as a continuous causal story instead of isolated snapshots.',
    capstoneId: 'ring-5-capstone',
    drillIds: [
      'short-miniatures',
      'master-miniatures',
      'audio-miniatures',
      'ring-5-capstone',
    ],
  },
  {
    id: 6,
    ringName: 'Full Blindfold Play',
    title: 'Ring 6: Full Blindfold Play',
    weeksLabel: 'Weeks 11–12',
    goal: 'Step smoothly off every training wheel through 4 graduation rungs to your first 0-peek blindfold game.',
    capstoneId: 'blindfold-game',
    drillIds: [
      'blindfold-rung-1',
      'blindfold-rung-2',
      'blindfold-rung-3',
      'blindfold-game',
    ],
  },
];

/** Canonical ordered progression path across all 6 Rings (27 milestones including Capstones). */
export const DRILL_ORDER: DrillId[] = STAGES.flatMap((s) => s.drillIds);

export const DRILLS: Record<DrillId, DrillDefinition> = {
  // === RING 1: THE BOARD ===
  coordinates: {
    id: 'coordinates',
    stage: 1,
    stepCode: '1.1',
    order: 1,
    prerequisites: [],
    title: 'Square Addresses',
    shortTitle: 'Addresses',
    summary: 'Locate every square rapidly from White and Black views while Color Echo quietly primes square colors.',
    whyItMatters: 'Eliminates hesitation when translating spoken moves like “Nf6” into exact board coordinates.',
    tierLabels: ['T1: Labels ON (White)', 'T2: Labels OFF (White)', 'T3: Black & Mixed (<1.8s)'],
    supportsAudioOnly: false,
    supportsVoice: false,
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.9,
      unlockAccuracy: 0.8,
      maxAvgMs: 1850,
      minSessions: 1,
      description: 'T2 unlocks Color Landmarks; T3 (90%+ under 1.85s) enters SRS',
    },
  },
  'color-map': {
    id: 'color-map',
    stage: 1,
    stepCode: '1.2',
    order: 2,
    prerequisites: ['coordinates'],
    title: 'Color Landmarks',
    shortTitle: 'Color Map',
    summary: 'Bind coordinates to dark/light colors visually using 4×4 quadrants, active painting, wireframe grids, and the a1–h8 anchor.',
    whyItMatters: 'Replaces slow odd/even math with an instant visual color map across all 64 squares.',
    tierLabels: ['T1: Paint 4×4 Quadrant', 'T2: Wireframe Grid', 'T3: Fading Ghost Grid'],
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.88,
      unlockAccuracy: 0.78,
      minSessions: 1,
      description: 'T2 unlocks Blind Colors; T3 (88%+ on Fading Grid) enters SRS',
    },
  },
  'square-colors': {
    id: 'square-colors',
    stage: 1,
    stepCode: '1.3',
    order: 3,
    prerequisites: ['color-map'],
    title: 'Blind Square Colors',
    shortTitle: 'Blind Colors',
    summary: 'Call Light or Dark with no board, graduating from visual reveals to Eyes-Closed Commute Mode and 2-square color pairs.',
    whyItMatters: 'Stops bishop blunders and helps verify whether knights/bishops can reach target squares.',
    tierLabels: ['T1: Visual Reveal ON', 'T2: Pure Blind / Commute', 'T3: Same Color Pair'],
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.9,
      unlockAccuracy: 0.8,
      maxAvgMs: 2200,
      minSessions: 1,
      description: 'T2 unlocks Diagonal Sight; T3 (90%+ on 2-square pairs) enters SRS',
    },
  },
  'same-diagonal': {
    id: 'same-diagonal',
    stage: 1,
    stepCode: '1.4',
    order: 4,
    prerequisites: ['square-colors'],
    title: 'Diagonal Sight',
    shortTitle: 'Diagonals',
    summary: 'Trace 45° bishop rays across a neutral grid, then judge blind whether two squares share a diagonal.',
    whyItMatters: 'Prevents the #1 blindfold blunder: forgetting a long-range bishop or queen pinning across a diagonal.',
    tierLabels: ['T1: Wireframe Ray Trace', 'T2: Same Diagonal (Reveal)', 'T3: Blind Diagonals'],
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.86,
      unlockAccuracy: 0.78,
      minSessions: 1,
      description: 'T2 unlocks Ring 1 Capstone; T3 (86%+ blind) enters SRS',
    },
  },
  'ring-1-capstone': {
    id: 'ring-1-capstone',
    stage: 1,
    stepCode: '1.C',
    order: 5,
    isCapstone: true,
    singleRung: true,
    prerequisites: ['same-diagonal'],
    title: 'Ring 1 Capstone: Board Fluency',
    shortTitle: 'Ring 1 Trial',
    summary: '15-prompt mixed trial: 5 coordinates, 5 blind square colors, and 5 blind diagonals.',
    whyItMatters: 'Proves your mental board canvas is automatic enough to start moving pieces in Ring 2.',
    tierLabels: ['Mixed Trial', 'Mixed Trial', '85%+ Closes Ring 1'],
    supportsAudioOnly: false,
    supportsVoice: false,
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.85,
      minSessions: 1,
      description: '85%+ across 15 mixed board prompts closes Ring 1',
    },
  },

  // === RING 2: PIECE VISION ===
  'piece-footprints': {
    id: 'piece-footprints',
    stage: 2,
    stepCode: '2.1',
    order: 6,
    prerequisites: ['ring-1-capstone'],
    title: 'Piece Footprints',
    shortTitle: 'Footprints',
    summary: 'Paint a piece’s full 1-move attack reach on a wireframe grid, verify blind 1-move attacks, then name rank targets blind.',
    whyItMatters: 'Trains you to perceive every piece as a live force field instead of a static icon.',
    tierLabels: ['T1: Paint Reach (Wireframe)', 'T2: Blind Attack Check', 'T3: Blind Rank Target'],
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 4,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: 'T2 unlocks Directional Walk; T3 (85%+ rank targets) enters SRS',
    },
  },
  'piece-walk': {
    id: 'piece-walk',
    stage: 2,
    stepCode: '2.2',
    order: 7,
    prerequisites: ['piece-footprints'],
    title: 'Directional Piece Walk',
    shortTitle: 'Piece Walk',
    summary: 'Follow relative directional moves (“3 squares up, 2 left” or “up 2, left 1”) and locate where the piece truly lands.',
    whyItMatters: 'Forces authentic spatial translation across the board instead of echoing a spoken square.',
    tierLabels: ['T1: Rook/Bishop (Wireframe)', 'T2: Knight/Multi (Blank)', 'T3: Audio-Only Chain'],
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 4,
    mastery: {
      minAccuracy: 0.8,
      unlockAccuracy: 0.7,
      minSessions: 1,
      description: 'T2 unlocks Shortest Path; T3 (80%+ audio chain) enters SRS',
    },
  },
  'shortest-path': {
    id: 'shortest-path',
    stage: 2,
    stepCode: '2.3',
    order: 8,
    prerequisites: ['piece-walk'],
    title: 'Shortest Path & Orbits',
    shortTitle: 'Shortest Path',
    summary: 'Plan minimum-move routes on wireframe and blank boards, then judge instant 2-move knight reachability blind.',
    whyItMatters: 'Builds effortless multi-move knight maneuvering and fork planning in your head.',
    tierLabels: ['T1: Wireframe Path', 'T2: Blank Board Path', 'T3: 2-Move Knight Reach'],
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 5,
    mastery: {
      minAccuracy: 0.8,
      unlockAccuracy: 0.67,
      minSessions: 1,
      description: 'T2 unlocks Safe Navigation; T3 (80%+ 2-move knight) enters SRS',
    },
  },
  'safe-navigation': {
    id: 'safe-navigation',
    stage: 2,
    stepCode: '2.4',
    order: 9,
    prerequisites: ['shortest-path'],
    title: 'Rays & Safe Navigation',
    shortTitle: 'Safe Rays',
    summary: 'Dodge a 3-second flashed enemy ray, solve blind Colliding Pieces intersections, then cross a 2-enemy blind minefield.',
    whyItMatters: 'Teaches your brain to track opponent attack rays while planning your own piece routes.',
    tierLabels: ['T1: 3s Flash Enemy', 'T2: Colliding Pieces (Blind)', 'T3: 2 Hidden Enemies'],
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 5,
    mastery: {
      minAccuracy: 0.78,
      unlockAccuracy: 0.67,
      minSessions: 1,
      description: 'T2 unlocks Ring 2 Capstone; T3 (78%+ blind minefield) enters SRS',
    },
  },
  'ring-2-capstone': {
    id: 'ring-2-capstone',
    stage: 2,
    stepCode: '2.C',
    order: 10,
    isCapstone: true,
    singleRung: true,
    prerequisites: ['safe-navigation'],
    title: 'Ring 2 Capstone: Blind Knight Trial',
    shortTitle: 'Ring 2 Trial',
    summary: 'Guide a Knight to 3 consecutive targets on a blank board while avoiding a hidden enemy Rook or Bishop.',
    whyItMatters: 'Confirms you can combine coordinates, knight orbits, and invisible enemy rays simultaneously.',
    tierLabels: ['3-Target Trial', '3-Target Trial', '2/3 Clean Closes Ring 2'],
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 4,
    mastery: {
      minAccuracy: 0.67,
      unlockAccuracy: 0.67,
      minSessions: 1,
      description: 'Complete 2 of 3 blank-board safe routes to close Ring 2',
    },
  },

  // === RING 3: HOLDING POSITIONS ===
  'snapshot-memory': {
    id: 'snapshot-memory',
    stage: 3,
    stepCode: '3.1',
    order: 11,
    prerequisites: ['ring-2-capstone'],
    title: 'Snapshot Memory',
    shortTitle: 'Snapshots',
    summary: 'Hold a frozen 4–6 piece board in mind (diagram or text) and answer fast spatial and attack probes.',
    whyItMatters: 'Trains position chunking before adding the cognitive load of moving pieces.',
    tierLabels: ['T1: 4–5 Pieces → Tokens', 'T2: 5–6 Pieces → Blank', 'T3: Text-to-Mind Build'],
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 4,
    mastery: {
      minAccuracy: 0.8,
      unlockAccuracy: 0.7,
      minSessions: 1,
      description: 'T2 unlocks Mini-Endgames; T3 (80%+ text-to-mind) enters SRS',
    },
  },
  'mini-game': {
    id: 'mini-game',
    stage: 3,
    stepCode: '3.2',
    order: 12,
    prerequisites: ['snapshot-memory'],
    title: 'Mini-Endgames (3–8 Pieces)',
    shortTitle: 'Mini-Endgames',
    summary: 'Play live 3–8 piece endgames stepping from Colored Tokens to Blank Board—delivering your first blindfold checkmates.',
    whyItMatters: 'Bridges static position holding into live back-and-forth play with small piece counts.',
    tierLabels: ['T1: 3–4 Pieces (Tokens→Blank)', 'T2: 5–6 Pieces (Neutral/Blank)', 'T3: 8–10 Pieces (Blank)'],
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 6,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.65,
      minSessions: 1,
      description: 'T2 unlocks Opening Sprints; T3 (75%+ clean moves) enters SRS',
    },
  },
  'opening-sprint': {
    id: 'opening-sprint',
    stage: 3,
    stepCode: '3.3',
    order: 13,
    prerequisites: ['mini-game'],
    title: 'Opening Sprints (Startpos)',
    shortTitle: 'Opening Sprints',
    summary: 'Play only the first 6, 8, or 10 moves of a full 32-piece game from startpos, then verify your mental board.',
    whyItMatters: 'Removes the intimidation of 32 pieces by anchoring your first 10 moves from the familiar start position.',
    tierLabels: ['T1: 6 Moves (Colored Tokens)', 'T2: 8 Moves (Fade-Out)', 'T3: 10 Moves (Blank, 0 Peeks)'],
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 5,
    mastery: {
      minAccuracy: 0.8,
      unlockAccuracy: 0.7,
      minSessions: 1,
      description: 'T2 unlocks Full Token Games; T3 (10 blind moves) enters SRS',
    },
  },
  'token-game': {
    id: 'token-game',
    stage: 3,
    stepCode: '3.4',
    order: 14,
    prerequisites: ['opening-sprint'],
    title: 'Full Token Games',
    shortTitle: 'Token Games',
    summary: 'Play full 32-piece games stepping down from Colored Tokens to Neutral Tokens to Fade-Out pieces.',
    whyItMatters: 'Builds full-game stamina while tracking piece identities without icon crutches.',
    tierLabels: ['T1: Colored Tokens', 'T2: Neutral Tokens', 'T3: Fade-Out Mode'],
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 10,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.65,
      minSessions: 1,
      description: 'T2 unlocks Ring 3 Capstone; T3 (Fade-Out game) enters SRS',
    },
  },
  'ring-3-capstone': {
    id: 'ring-3-capstone',
    stage: 3,
    stepCode: '3.C',
    order: 15,
    isCapstone: true,
    singleRung: true,
    prerequisites: ['token-game'],
    title: 'Ring 3 Capstone: 8-Piece Blind Skirmish',
    shortTitle: 'Ring 3 Trial',
    summary: 'Play 15+ clean legal moves (or win) in an 8-piece Knight & Bishop skirmish on a Blank Board with ≤1 peek.',
    whyItMatters: 'Proves you can hold a dynamic multi-piece battle entirely in your head.',
    tierLabels: ['8-Piece Blank', '8-Piece Blank', '15+ Plies, ≤1 Peek'],
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 8,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minStreakOrDepth: 12,
      maxPeeks: 1,
      minSessions: 1,
      description: 'Reach 12+ blind plies (≤1 peek, 75%+ legality) to close Ring 3',
    },
  },

  // === RING 4: BLINDFOLD CALCULATION ===
  'memory-tactics': {
    id: 'memory-tactics',
    stage: 4,
    stepCode: '4.1',
    order: 16,
    prerequisites: ['ring-3-capstone'],
    title: 'Snapshot Tactics (0-Ply)',
    shortTitle: 'Snapshot Tactics',
    summary: 'Memorize a tactical position (diagram or text) and find the winning mate, fork, or skewer without seeing pieces.',
    whyItMatters: 'Keeps tactical pattern recognition alive when piece imagery disappears.',
    tierLabels: ['T1: Diagram → Tokens', 'T2: Diagram → Blank', 'T3: Textual → Blank'],
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 5,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.67,
      minSessions: 1,
      description: 'T2 unlocks 1–2 Ply Stepback; T3 (Textual → Blank) enters SRS',
    },
  },
  'stepback-tactics': {
    id: 'stepback-tactics',
    stage: 4,
    stepCode: '4.2',
    order: 17,
    prerequisites: ['memory-tactics'],
    title: '1–2 Ply Stepback',
    shortTitle: '1–2 Ply Stepback',
    summary: 'Study a frozen board, tap through 1 or 2 setup moves at your own pace, and find the new tactic mentally.',
    whyItMatters: 'Trains the exact mental update loop you run after every move in a blindfold game.',
    tierLabels: ['T1: 1-Ply Frozen (Tap)', 'T2: 2-Ply Frozen (Tap)', 'T3: 2-Ply Blank / Audio'],
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 5,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.67,
      minSessions: 1,
      description: 'T2 unlocks Deep Stepback; T3 (2-ply blank) enters SRS',
    },
  },
  'deep-stepback': {
    id: 'deep-stepback',
    stage: 4,
    stepCode: '4.3',
    order: 18,
    prerequisites: ['stepback-tactics'],
    title: 'Deep Stepback (3–4 Plies)',
    shortTitle: '3–4 Ply Stepback',
    summary: 'Hold a 3 or 4 half-move tactical exchange sequence in your head before delivering the finishing blow.',
    whyItMatters: 'Prevents your mental board from collapsing during forcing capture sequences.',
    tierLabels: ['T1: 3-Ply Frozen (Tap)', 'T2: 4-Ply Frozen (Tap)', 'T3: 3–4 Ply Blank / Audio'],
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 6,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.67,
      minSessions: 1,
      description: 'T2 unlocks Ring 4 Capstone; T3 (blank 3–4 ply) enters SRS',
    },
  },
  'ring-4-capstone': {
    id: 'ring-4-capstone',
    stage: 4,
    stepCode: '4.C',
    order: 19,
    isCapstone: true,
    singleRung: true,
    prerequisites: ['deep-stepback'],
    title: 'Ring 4 Capstone: Tactics Gauntlet',
    shortTitle: 'Ring 4 Trial',
    summary: 'Solve 5 consecutive mixed blindfold and 1–3 ply stepback puzzles at 80%+ accuracy.',
    whyItMatters: 'Verifies you can calculate cleanly across multiple mental updates before following full master games.',
    tierLabels: ['5-Puzzle Gauntlet', '5-Puzzle Gauntlet', '80%+ Closes Ring 4'],
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 6,
    mastery: {
      minAccuracy: 0.8,
      unlockAccuracy: 0.8,
      minSessions: 1,
      description: 'Solve 4 of 5 mixed blindfold puzzles to close Ring 4',
    },
  },

  // === RING 5: GAME FLOW ===
  'short-miniatures': {
    id: 'short-miniatures',
    stage: 5,
    stepCode: '5.1',
    order: 20,
    prerequisites: ['ring-4-capstone'],
    title: 'Short Traps (8–14 Plies)',
    shortTitle: 'Short Traps',
    summary: 'Follow razor-sharp classical traps (8–14 plies) stepping from 2-ply checks to full blind finish with last-2-moves view.',
    whyItMatters: 'Teaches narrative memory—tracking why pieces moved rather than memorizing disconnected frames.',
    tierLabels: ['T1: 2-Ply Window + Sheet', 'T2: 4-Ply Window + Sheet', 'T3: Full Short (Last 2)'],
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 6,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.67,
      minSessions: 1,
      description: 'T2 unlocks Classical Miniatures; T3 (full short trap) enters SRS',
    },
  },
  'master-miniatures': {
    id: 'master-miniatures',
    stage: 5,
    stepCode: '5.2',
    order: 21,
    prerequisites: ['short-miniatures'],
    title: 'Classical Miniatures (20–26 Plies)',
    shortTitle: 'Miniatures',
    summary: 'Follow 20–26 ply master games as the move sheet fades from full history to last-2 moves to audio-only.',
    whyItMatters: 'Sustains mental board cohesion across opening development into middlegame tactics.',
    tierLabels: ['T1: 4-Ply + Move Sheet', 'T2: 6-Ply + Last 2 Moves', 'T3: 8–12 Ply Audio-Only'],
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 8,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.67,
      minStreakOrDepth: 6,
      minSessions: 1,
      description: 'T2 unlocks Full Audio Replay; T3 (8+ ply audio) enters SRS',
    },
  },
  'audio-miniatures': {
    id: 'audio-miniatures',
    stage: 5,
    stepCode: '5.3',
    order: 22,
    prerequisites: ['master-miniatures'],
    title: 'Full Blindfold Replay (30+ Plies)',
    shortTitle: 'Audio Replay',
    summary: 'Listen to complete 30+ ply forcing games audio-only with active verification checks and zero visual sheet.',
    whyItMatters: 'Mirrors the sustained auditory attention needed to finish a full blindfold game.',
    tierLabels: ['T1: Audio + 1 Anchor', 'T2: Audio, 0 Peeks (75%+)', 'T3: Full 33p Audio Mastery'],
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 9,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.7,
      minStreakOrDepth: 12,
      minSessions: 1,
      description: 'T2 unlocks Ring 5 Capstone; T3 (30+ ply audio) enters SRS',
    },
  },
  'ring-5-capstone': {
    id: 'ring-5-capstone',
    stage: 5,
    stepCode: '5.C',
    order: 23,
    isCapstone: true,
    singleRung: true,
    prerequisites: ['audio-miniatures'],
    title: 'Ring 5 Capstone: Morphy’s Opera Game',
    shortTitle: 'Ring 5 Trial',
    summary: 'Follow all 33 plies of Morphy’s 1858 Opera Game with ≤1 peek and play 17. Rd8# blindfolded.',
    whyItMatters: 'The classic benchmark proving your visualization holds all the way to checkmate.',
    tierLabels: ['Opera Game (33p)', 'Opera Game (33p)', '≤1 Peek + Rd8# Closes Ring 5'],
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 8,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      maxPeeks: 1,
      minSessions: 1,
      description: 'Finish Morphy’s Opera Game with 75%+ checks and ≤1 peek',
    },
  },

  // === RING 6: FULL BLINDFOLD PLAY (4 GRADUATION RUNGS) ===
  'blindfold-rung-1': {
    id: 'blindfold-rung-1',
    stage: 6,
    stepCode: '6.1',
    order: 24,
    singleRung: true,
    prerequisites: ['ring-5-capstone'],
    title: 'Rung 1: Auto-Reveal Training Wheels',
    shortTitle: 'Rung 1: Auto-Reveal',
    summary: 'Full game vs 500 Elo Stockfish on a Blank Board that flashes automatically for 3s every 4 moves.',
    whyItMatters: 'Lets you experience a complete blindfold game rhythm without permanent board collapse.',
    tierLabels: ['500 Elo · Every 4 Moves', '500 Elo · Every 4 Moves', '20+ Plies, 80%+ Legal'],
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 10,
    mastery: {
      minAccuracy: 0.8,
      unlockAccuracy: 0.8,
      minStreakOrDepth: 16,
      minSessions: 1,
      description: 'Play 16+ plies at 80%+ legality with auto-reveal every 4 moves',
    },
  },
  'blindfold-rung-2': {
    id: 'blindfold-rung-2',
    stage: 6,
    stepCode: '6.2',
    order: 25,
    singleRung: true,
    prerequisites: ['blindfold-rung-1'],
    title: 'Rung 2: Token-Recovery Blindfold',
    shortTitle: 'Rung 2: Token Recovery',
    summary: 'Blank board vs 600 Elo Stockfish—no auto-reveal. Recover via 2s Colored Token flashes, Verbal Anchor, and ≤3 peeks.',
    whyItMatters: 'Trains you to recover from mental drift using structural cues instead of flashing full piece icons.',
    tierLabels: ['600 Elo · Token Flash', '600 Elo · Token Flash', '20+ Plies, ≤3 Peeks'],
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 12,
    mastery: {
      minAccuracy: 0.8,
      unlockAccuracy: 0.8,
      minStreakOrDepth: 20,
      maxPeeks: 3,
      minSessions: 1,
      description: 'Reach 20+ blind plies with ≤3 peeks and 80%+ legality',
    },
  },
  'blindfold-rung-3': {
    id: 'blindfold-rung-3',
    stage: 6,
    stepCode: '6.3',
    order: 26,
    singleRung: true,
    prerequisites: ['blindfold-rung-2'],
    title: 'Rung 3: Single-Lifeline Blindfold',
    shortTitle: 'Rung 3: 1 Peek Max',
    summary: 'Blank board vs 700 Elo Stockfish with 1 emergency peek max plus Verbal Anchor and Last-2 Audio Replay.',
    whyItMatters: 'Builds full-game accountability with just one emergency safety net.',
    tierLabels: ['700 Elo · 1 Peek Max', '700 Elo · 1 Peek Max', '20+ Blind Plies, ≤1 Peek'],
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 14,
    mastery: {
      minAccuracy: 0.82,
      unlockAccuracy: 0.82,
      minStreakOrDepth: 20,
      maxPeeks: 1,
      minSessions: 1,
      description: 'Reach 20+ consecutive blind plies with ≤1 peek and 82%+ legality',
    },
  },
  'blindfold-game': {
    id: 'blindfold-game',
    stage: 6,
    stepCode: '6.4',
    order: 27,
    isCapstone: true,
    singleRung: true,
    prerequisites: ['blindfold-rung-3'],
    title: 'Rung 4: Pure Blindfold Game (90-Day Goal)',
    shortTitle: 'Pure Blindfold',
    summary: 'Full game vs 700–1800 Elo Stockfish with 0 peeks, keypad or voice, and post-game Drift Report.',
    whyItMatters: 'Your 90-day milestone: playing a complete game of chess without seeing the board once.',
    tierLabels: ['0 Peeks · Pure Blind', '0 Peeks · Pure Blind', 'Complete Game, 0 Peeks'],
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 15,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.85,
      minStreakOrDepth: 25,
      maxPeeks: 0,
      minSessions: 1,
      description: 'Play 25+ blind plies (or finish game) with 0 peeks and 85%+ legality',
    },
  },

  // === BONUS / LEGACY COMPATIBILITY DRILLS ===
  'same-color': {
    id: 'same-color',
    stage: 1,
    stepCode: '1.3b',
    order: 91,
    prerequisites: ['square-colors'],
    title: 'Same Color Pair',
    shortTitle: 'Same Color',
    summary: 'Decide if two named squares share the same color without looking at a board.',
    whyItMatters: 'Now built directly into Step 1.3 Tier 3 and kept available standalone.',
    tierLabels: ['Single Pair', 'Timed Pair', 'Blind Pair'],
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 3,
    mastery: { minAccuracy: 0.9, unlockAccuracy: 0.8, description: '90%+ accuracy' },
  },
  'sister-squares': {
    id: 'sister-squares',
    stage: 1,
    stepCode: '1.4b',
    order: 92,
    prerequisites: ['coordinates'],
    title: 'Sister Squares (Symmetry Bonus)',
    shortTitle: 'Sister Squares',
    summary: 'Find the 180° mirrored square across the board center (a1↔h8, d4↔e5) for Black-side fluency.',
    whyItMatters: 'Optional bonus drill for strengthening Black-perspective board symmetry.',
    tierLabels: ['Guided', 'Timed', 'Blind'],
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 3,
    mastery: { minAccuracy: 0.85, unlockAccuracy: 0.75, description: '85%+ accuracy on 10 squares' },
  },
  'two-knights': {
    id: 'two-knights',
    stage: 2,
    stepCode: '2.3b',
    order: 93,
    prerequisites: ['shortest-path'],
    title: 'Two-Move Knight Reach',
    shortTitle: '2-Move Knight',
    summary: 'Judge instantly whether a knight can travel between two squares in exactly 2 moves.',
    whyItMatters: 'Now built directly into Step 2.3 Tier 3 and kept available standalone.',
    tierLabels: ['Guided', 'Timed', 'Blind'],
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 3,
    mastery: { minAccuracy: 0.85, unlockAccuracy: 0.75, description: '85%+ accuracy' },
  },
  'colliding-pieces': {
    id: 'colliding-pieces',
    stage: 2,
    stepCode: '2.4b',
    order: 94,
    prerequisites: ['shortest-path'],
    title: 'Colliding Pieces',
    shortTitle: 'Collisions',
    summary: 'Given two pieces on two squares, name a square both can legally reach in one move.',
    whyItMatters: 'Now built directly into Step 2.4 Tier 2 and kept available standalone.',
    tierLabels: ['Guided', 'Timed', 'Blind'],
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 4,
    mastery: { minAccuracy: 0.8, unlockAccuracy: 0.7, description: '80%+ intersection accuracy' },
  },
};

function startOfDayMs(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function sessionMeetsTierPass(
  drillId: DrillId,
  s: SessionRecord,
  tier: TierLevel,
): boolean {
  const def = DRILLS[drillId];
  const m = def.mastery;
  const threshold =
    tier === 3 || def.singleRung
      ? m.minAccuracy
      : m.unlockAccuracy ?? Math.max(0.68, m.minAccuracy - 0.1);

  if (s.accuracy < threshold) return false;
  if ((tier === 3 || def.singleRung) && m.maxAvgMs && s.avgResponseMs > m.maxAvgMs) {
    return false;
  }
  if (
    (tier === 3 || def.singleRung) &&
    m.minStreakOrDepth &&
    (s.maxBlindPlies ?? 0) < m.minStreakOrDepth
  ) {
    return false;
  }
  if (
    (tier === 3 || def.singleRung) &&
    m.maxPeeks !== undefined &&
    (s.peeksUsed ?? 0) > m.maxPeeks
  ) {
    return false;
  }
  return true;
}

export function sessionMeetsMastery(drillId: DrillId, s: SessionRecord): boolean {
  const def = DRILLS[drillId];
  const effectiveTier: TierLevel = s.tier ?? (def.singleRung ? 3 : 3);
  if (!def.singleRung && s.tier !== undefined && s.tier < 3) return false;
  return sessionMeetsTierPass(drillId, s, effectiveTier);
}

/**
 * Compute deterministic 3-Tier progression + Spaced Repetition (SRS) state for all drills
 * directly from chronological session history (backward-compatible with older sessions lacking `tier`).
 */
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
    const tiersCompleted = { 1: false, 2: false, 3: false };
    let bestAccuracy: number | null = null;
    let bestAvgMs: number | null = null;
    let lastPracticedAt: number | null = null;
    let practicedToday = false;
    let nextReviewAt: number | null = null;

    for (const s of history) {
      const sDay = startOfDayMs(s.completedAt);
      lastPracticedAt = s.completedAt;
      if (sDay >= todayStart) practicedToday = true;

      if (bestAccuracy === null || s.accuracy > bestAccuracy) {
        bestAccuracy = s.accuracy;
      }
      if (bestAvgMs === null || s.avgResponseMs < bestAvgMs) {
        bestAvgMs = s.avgResponseMs;
      }

      // Backward compatibility: legacy sessions without `tier` credit tiers up to their score
      if (def.singleRung) {
        if (sessionMeetsTierPass(id, s, 3)) {
          tiersCompleted[1] = true;
          tiersCompleted[2] = true;
          tiersCompleted[3] = true;
        }
      } else if (s.tier) {
        if (sessionMeetsTierPass(id, s, s.tier)) {
          tiersCompleted[s.tier] = true;
          if (s.tier >= 2) tiersCompleted[1] = true;
          if (s.tier === 3) tiersCompleted[2] = true;
        }
      } else {
        if (sessionMeetsTierPass(id, s, 3)) {
          tiersCompleted[1] = true;
          tiersCompleted[2] = true;
          tiersCompleted[3] = true;
        } else if (sessionMeetsTierPass(id, s, 2)) {
          tiersCompleted[1] = true;
          tiersCompleted[2] = true;
        } else if (s.accuracy >= 0.65) {
          tiersCompleted[1] = true;
        }
      }

      const metMastery = sessionMeetsMastery(id, s);
      const lapsed = s.accuracy < def.mastery.minAccuracy - 0.1;

      if (metMastery) {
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

    const highestTierCompleted: 0 | 1 | 2 | 3 = tiersCompleted[3]
      ? 3
      : tiersCompleted[2]
        ? 2
        : tiersCompleted[1]
          ? 1
          : 0;

    const recommendedTier: TierLevel = def.singleRung
      ? 3
      : highestTierCompleted === 0
        ? 1
        : highestTierCompleted === 1
          ? 2
          : 3;

    const passedUnlockGate = def.singleRung
      ? tiersCompleted[3]
      : tiersCompleted[2] || tiersCompleted[3];

    const intervalDays = SRS_INTERVALS_DAYS[box];
    const daysUntilDue =
      nextReviewAt !== null ? Math.ceil((nextReviewAt - todayStart) / DAY_MS) : null;
    const dueNow = box > 0 && nextReviewAt !== null && todayStart >= nextReviewAt;

    raw[id] = {
      drillId: id,
      status: 'locked',
      unlocked: false,
      tiersCompleted,
      highestTierCompleted,
      recommendedTier,
      passedUnlockGate,
      mastered: box >= 1,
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
      missingPrerequisites: [],
    };
  }

  // Second pass: resolve prerequisites & unlock states
  for (const id of allIds) {
    const def = DRILLS[id];
    const st = raw[id];

    const missing = def.prerequisites.filter((prereqId) => {
      const pState = raw[prereqId];
      if (!pState) return false;
      // Passing Tier 2 (or passing a Ring Capstone / single-rung milestone) unlocks the next step
      return !pState.passedUnlockGate;
    });

    st.missingPrerequisites = missing;
    st.unlocked = missing.length === 0 || st.sessionsCount > 0;

    if (st.box >= 1) {
      st.status = st.dueNow ? 'review-due' : 'scheduled';
    } else if (st.sessionsCount > 0) {
      st.status = 'learning';
    } else if (st.unlocked) {
      st.status = 'available';
    } else {
      st.status = 'locked';
    }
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
  let score = 0;
  for (const id of stage.drillIds) {
    const st = srs[id];
    if (!st) continue;
    if (st.mastered) score += 1;
    else if (st.highestTierCompleted === 2) score += 0.7;
    else if (st.highestTierCompleted === 1) score += 0.4;
    else if (st.sessionsCount > 0) score += 0.2;
  }
  return Math.min(1, score / stage.drillIds.length);
}

export function getActiveStage(sessions: SessionRecord[]): StageId {
  const srs = computeAllDrillSrs(sessions);
  for (const id of DRILL_ORDER) {
    const st = srs[id];
    if (!st.passedUnlockGate || !st.mastered) {
      // Advance active ring once a Ring's capstone is passed
      const stageDef = STAGES.find((s) => s.id === DRILLS[id].stage);
      if (stageDef?.capstoneId && srs[stageDef.capstoneId].mastered) continue;
      return DRILLS[id].stage;
    }
  }
  return 6;
}

/** Compute dated Ring Milestones (when each Ring's Capstone was first closed) for the 90-day blog log. */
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

/**
 * Progressive 3-Tier + Spaced Repetition Daily Ring builder:
 * 1. Surfaces due SRS reviews from already-absorbed skills first.
 * 2. Assigns ONLY earned, unlocked frontier steps with their exact recommended Tier (T1/T2/T3).
 * 3. Credits skills mastered earlier today.
 * 4. Shows at most one locked "Up next" preview so forward momentum is unmistakable.
 */
export function buildDailyRing(
  sessions: SessionRecord[],
  now = Date.now(),
): DailyRingBlock[] {
  const srsMap = computeAllDrillSrs(sessions, now);
  const blocks: DailyRingBlock[] = [];
  const used = new Set<DrillId>();

  // 1. Spaced Repetition Reviews Due (up to 2)
  const dueReviews = DRILL_ORDER.map((id) => srsMap[id])
    .filter((st) => st.dueNow)
    .sort((a, b) => {
      const dueDiff = (a.daysUntilDue ?? 0) - (b.daysUntilDue ?? 0);
      if (dueDiff !== 0) return dueDiff;
      return a.box - b.box;
    })
    .slice(0, 2);

  for (const st of dueReviews) {
    const def = DRILLS[st.drillId];
    const nextBox = Math.min(SRS_INTERVALS_DAYS.length - 1, st.box + 1);
    const nextInterval = SRS_INTERVALS_DAYS[nextBox];
    const overdueDays = Math.max(0, -(st.daysUntilDue ?? 0));
    blocks.push({
      kind: 'review',
      label: `Spaced review · ${SRS_BOX_LABELS[st.box]}`,
      reason:
        overdueDays > 0
          ? `Overdue by ${overdueDays}d — pass Tier 3 to move to a ${nextInterval}-day interval.`
          : `Due today — pass Tier 3 to extend retention to ${nextInterval} days.`,
      drillId: st.drillId,
      stage: def.stage,
      targetTier: 3,
      completed: false,
      srs: st,
    });
    used.add(st.drillId);
  }

  // 2. Active Unlocked Frontier Steps (earliest unmastered unlocked steps in strict DRILL_ORDER)
  const unlockedFrontier = DRILL_ORDER.map((id) => srsMap[id]).filter(
    (st) => st.unlocked && !st.mastered && !used.has(st.drillId),
  );

  for (const st of unlockedFrontier.slice(0, Math.max(1, 3 - blocks.length))) {
    const def = DRILLS[st.drillId];
    const tier = st.recommendedTier;
    const tierName = def.tierLabels[tier - 1];
    const nextIdx = DRILL_ORDER.indexOf(st.drillId) + 1;
    const nextDef = nextIdx < DRILL_ORDER.length ? DRILLS[DRILL_ORDER[nextIdx]] : null;

    let reason: string;
    if (def.singleRung) {
      reason = `${def.mastery.description}. ${def.whyItMatters}`;
    } else if (tier === 1) {
      reason = `Start with ${tierName}. ${def.whyItMatters}`;
    } else if (tier === 2) {
      reason = `Tier 1 done! Pass ${tierName}${nextDef ? ` to unlock ${nextDef.shortTitle}` : ''}.`;
    } else {
      reason = `Tier 2 passed! Complete ${tierName} to graduate this step into spaced repetition.`;
    }

    blocks.push({
      kind: blocks.length === dueReviews.length ? 'focus' : 'next',
      label: def.isCapstone
        ? `Ring ${def.stage} Capstone`
        : def.singleRung
          ? `Step ${def.stepCode} · Graduation`
          : `Step ${def.stepCode} · ${tierName}`,
      reason,
      drillId: st.drillId,
      stage: def.stage,
      targetTier: tier,
      completed: st.practicedToday && st.passedUnlockGate,
      srs: st,
    });
    used.add(st.drillId);
  }

  // 3. Credit skills absorbed earlier today
  const completedTodayMastered = DRILL_ORDER.map((id) => srsMap[id]).filter(
    (st) => st.practicedToday && st.mastered && !used.has(st.drillId),
  );
  for (const st of completedTodayMastered.slice(0, 2)) {
    const def = DRILLS[st.drillId];
    blocks.push({
      kind: 'review',
      label: `Absorbed today · ${SRS_BOX_LABELS[st.box]}`,
      reason: `Next spaced review in ${st.intervalDays} ${st.intervalDays === 1 ? 'day' : 'days'}.`,
      drillId: st.drillId,
      stage: def.stage,
      targetTier: 3,
      completed: true,
      srs: st,
    });
    used.add(st.drillId);
  }

  // 4. Show immediate next locked step so forward pull is clear
  if (blocks.length < 3) {
    const nextLocked = DRILL_ORDER.map((id) => srsMap[id]).find(
      (st) => !st.unlocked && !used.has(st.drillId),
    );
    if (nextLocked) {
      const def = DRILLS[nextLocked.drillId];
      const reqId = nextLocked.missingPrerequisites[0];
      const reqDef = reqId ? DRILLS[reqId] : null;
      blocks.push({
        kind: 'locked',
        label: def.isCapstone
          ? `Up next · Ring ${def.stage} Capstone`
          : `Up next · Step ${def.stepCode}`,
        reason: reqDef
          ? reqDef.singleRung
            ? `Unlocks once you complete ${reqDef.shortTitle}.`
            : `Unlocks once you pass Tier 2 of ${reqDef.shortTitle}.`
          : 'Unlocks as you progress.',
        drillId: nextLocked.drillId,
        stage: def.stage,
        targetTier: 1,
        completed: false,
        srs: nextLocked,
      });
    }
  }

  return blocks;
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
  if (!days.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (true) {
    const key = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
    if (!days.has(key)) break;
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
