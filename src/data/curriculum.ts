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
    goal: 'Learn square addresses, map dark/light colors visually, and see bishop diagonals effortlessly.',
    capstoneId: 'same-diagonal',
    drillIds: [
      'coords-guided',
      'coordinates',
      'color-map',
      'square-colors',
      'same-diagonal',
    ],
  },
  {
    id: 2,
    ringName: 'Piece Vision',
    title: 'Stage 2: Piece Vision',
    weeksLabel: 'Weeks 3–4',
    goal: 'Feel every piece’s attack footprint, move pieces mentally by direction, and avoid enemy rays.',
    capstoneId: 'safe-navigation',
    drillIds: [
      'piece-footprints',
      'piece-walk',
      'shortest-path',
      'safe-navigation',
    ],
  },
  {
    id: 3,
    ringName: 'Holding Positions',
    title: 'Stage 3: Holding Positions',
    weeksLabel: 'Weeks 5–6',
    goal: 'Scale memory from 5 frozen pieces to mini-endgames, opening sprints, and full token games.',
    capstoneId: 'token-game',
    drillIds: [
      'snapshot-memory',
      'mini-game',
      'opening-sprint',
      'token-game',
    ],
  },
  {
    id: 4,
    ringName: 'Calculation',
    title: 'Stage 4: Blindfold Calculation',
    weeksLabel: 'Weeks 7–8',
    goal: 'Mentally update positions 1 to 4 moves ahead and still spot checkmates and forks.',
    capstoneId: 'deep-stepback',
    drillIds: ['memory-tactics', 'stepback-tactics', 'deep-stepback'],
  },
  {
    id: 5,
    ringName: 'Master Games',
    title: 'Stage 5: Master Games',
    weeksLabel: 'Weeks 9–10',
    goal: 'Follow real forcing games as a continuous story—ending with Morphy’s 33-ply Opera Game.',
    capstoneId: 'master-miniatures',
    drillIds: ['short-miniatures', 'master-miniatures'],
  },
  {
    id: 6,
    ringName: 'Full Blindfold Play',
    title: 'Stage 6: Full Blindfold Play',
    weeksLabel: 'Weeks 11–12',
    goal: 'Step off training wheels into your first full 0-peek blindfold game against offline Stockfish.',
    capstoneId: 'blindfold-game',
    drillIds: ['blindfold-rung-1', 'blindfold-game'],
  },
];

/** Canonical 20-step vertical progression path. */
export const DRILL_ORDER: DrillId[] = STAGES.flatMap((s) => s.drillIds);

const makeDef = (
  base: Omit<DrillDefinition, 'singleRung' | 'tierLabels'> & {
    singleRung?: boolean;
    tierLabels?: [string, string, string];
  },
): DrillDefinition => ({
  singleRung: true,
  tierLabels: ['Practice', 'Practice', 'Mastered'],
  ...base,
});

export const DRILLS: Record<DrillId, DrillDefinition> = {
  // === STAGE 1: THE BOARD ===
  'coords-guided': makeDef({
    id: 'coords-guided',
    stage: 1,
    stepCode: '1',
    order: 1,
    prerequisites: [],
    title: 'Find Squares (With Labels)',
    shortTitle: 'Squares (Labels)',
    summary: 'Tap 20 spoken coordinates with a–h and 1–8 labels visible while Color Echo quietly teaches each square’s color.',
    whyItMatters: 'Builds fast spatial reflexes without early guessing friction.',
    supportsAudioOnly: false,
    supportsVoice: false,
    estimatedMinutes: 2,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.85,
      minSessions: 1,
      description: '85%+ accuracy on 20 squares',
    },
  }),
  coordinates: makeDef({
    id: 'coordinates',
    stage: 1,
    stepCode: '2',
    order: 2,
    prerequisites: ['coords-guided'],
    title: 'Find Squares (No Labels)',
    shortTitle: 'Squares (Blind Labels)',
    summary: 'Tap 20 coordinates with edge labels hidden (switch White/Black view anytime in the bar).',
    whyItMatters: 'Removes reliance on edge letters so you read the board automatically.',
    supportsAudioOnly: false,
    supportsVoice: false,
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.85,
      minSessions: 1,
      description: '85%+ accuracy with labels hidden',
    },
  }),
  'color-map': makeDef({
    id: 'color-map',
    stage: 1,
    stepCode: '3',
    order: 3,
    prerequisites: ['coordinates'],
    title: 'Color Map (4×4 Wireframe)',
    shortTitle: 'Color Map',
    summary: 'See the target square on a colorless 4×4 quadrant, call Dark or Light, and watch the quadrant paint in true color with landmarks.',
    whyItMatters: 'Bridges spatial location to square color visually instead of slow odd/even math.',
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.85,
      minSessions: 1,
      description: '85%+ accuracy on wireframe quadrant',
    },
  }),
  'square-colors': makeDef({
    id: 'square-colors',
    stage: 1,
    stepCode: '4',
    order: 4,
    prerequisites: ['color-map'],
    title: 'Blind Square Colors',
    shortTitle: 'Blind Colors',
    summary: 'Hear a coordinate with no board and call Dark or Light (includes visual reveal and Eyes-Closed commute mode).',
    whyItMatters: 'Locks square colors into subconscious memory for blindfold play.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.85,
      minSessions: 1,
      description: '85%+ accuracy with no board',
    },
  }),
  'same-diagonal': makeDef({
    id: 'same-diagonal',
    stage: 1,
    stepCode: '5',
    order: 5,
    prerequisites: ['square-colors'],
    title: 'Diagonal Sight',
    shortTitle: 'Diagonals',
    summary: 'Trace a diagonal ray to the board edge on a wireframe grid, then judge blind whether two squares share a bishop diagonal.',
    whyItMatters: 'Prevents blindfold bishop blunders across long diagonals.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.8,
      unlockAccuracy: 0.8,
      minSessions: 1,
      description: '80%+ diagonal accuracy closes Stage 1',
    },
  }),

  // === STAGE 2: PIECE VISION ===
  'piece-footprints': makeDef({
    id: 'piece-footprints',
    stage: 2,
    stepCode: '6',
    order: 6,
    prerequisites: ['same-diagonal'],
    title: 'Piece Footprints',
    shortTitle: 'Footprints',
    summary: 'Paint every square a Knight, Bishop, or Rook controls on a wireframe grid so each piece feels like a live force field.',
    whyItMatters: 'Makes 1-move attack reach instantaneous from any square.',
    supportsAudioOnly: false,
    supportsVoice: false,
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.8,
      unlockAccuracy: 0.8,
      minSessions: 1,
      description: '80%+ footprint accuracy',
    },
  }),
  'piece-walk': makeDef({
    id: 'piece-walk',
    stage: 2,
    stepCode: '7',
    order: 7,
    prerequisites: ['piece-footprints'],
    title: 'Directional Piece Walk',
    shortTitle: 'Piece Walk',
    summary: 'Follow spoken relative moves (“2 squares up”, “up 2, left 1”) and tap where the piece actually lands.',
    whyItMatters: 'Trains genuine mental piece movement across the board.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 4,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: '75%+ landing accuracy',
    },
  }),
  'shortest-path': makeDef({
    id: 'shortest-path',
    stage: 2,
    stepCode: '8',
    order: 8,
    prerequisites: ['piece-walk'],
    title: 'Shortest Path',
    shortTitle: 'Shortest Path',
    summary: 'Guide a Knight or Bishop to the target square in minimum moves (switch between Wireframe and Blank board anytime).',
    whyItMatters: 'Builds multi-move maneuvering and knight-fork vision.',
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 4,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: '75%+ optimal paths solved',
    },
  }),
  'safe-navigation': makeDef({
    id: 'safe-navigation',
    stage: 2,
    stepCode: '9',
    order: 9,
    prerequisites: ['shortest-path'],
    title: 'Safe Navigation (Hidden Enemy)',
    shortTitle: 'Safe Path',
    summary: 'Memorize a 3-second flashed enemy piece, then move your piece to the target without crossing its attack rays.',
    whyItMatters: 'Teaches your brain to track enemy attack lines while moving.',
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 4,
    mastery: {
      minAccuracy: 0.7,
      unlockAccuracy: 0.7,
      minSessions: 1,
      description: '70%+ clean routes closes Stage 2',
    },
  }),

  // === STAGE 3: HOLDING POSITIONS ===
  'snapshot-memory': makeDef({
    id: 'snapshot-memory',
    stage: 3,
    stepCode: '10',
    order: 10,
    prerequisites: ['safe-navigation'],
    title: 'Snapshot Memory (5 Pieces)',
    shortTitle: 'Snapshots',
    summary: 'Memorize 5 frozen pieces for 8 seconds, switch to Colored Tokens or Blank, and answer 3 quick position checks.',
    whyItMatters: 'Builds multi-piece chunking before playing live games.',
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 4,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: '75%+ recall probes correct',
    },
  }),
  'mini-game': makeDef({
    id: 'mini-game',
    stage: 3,
    stepCode: '11',
    order: 11,
    prerequisites: ['snapshot-memory'],
    title: 'Mini-Endgame (3–6 Pieces)',
    shortTitle: 'Mini-Endgame',
    summary: 'Play K+R vs K (or K+Q / Rook endgame) with Colored Tokens or Blank board—deliver your first blindfold checkmate.',
    whyItMatters: 'Transitions from static snapshots to live moving pieces with low load.',
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 6,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: 'Complete a mini-endgame at 75%+ legal moves',
    },
  }),
  'opening-sprint': makeDef({
    id: 'opening-sprint',
    stage: 3,
    stepCode: '12',
    order: 12,
    prerequisites: ['mini-game'],
    title: 'Opening Sprint (First 6 Moves)',
    shortTitle: 'Opening Sprint',
    summary: 'Play the first 6 moves from the starting position using Colored Tokens or Fade-Out pieces, then verify the board.',
    whyItMatters: 'Makes the full 32-piece starting position feel natural and calm.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 5,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: 'Complete 6 moves at 75%+ legality',
    },
  }),
  'token-game': makeDef({
    id: 'token-game',
    stage: 3,
    stepCode: '13',
    order: 13,
    prerequisites: ['opening-sprint'],
    title: 'Full Token Game',
    shortTitle: 'Token Game',
    summary: 'Play a full game against Stockfish where piece icons are replaced by Colored Tokens, identical Neutral Tokens, or Fade-Out.',
    whyItMatters: 'Builds full-game tracking without leaning on visual piece icons.',
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 10,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: 'Play a token game at 75%+ legality closes Stage 3',
    },
  }),

  // === STAGE 4: CALCULATION ===
  'memory-tactics': makeDef({
    id: 'memory-tactics',
    stage: 4,
    stepCode: '14',
    order: 14,
    prerequisites: ['token-game'],
    title: 'Blind Tactics (0-Ply)',
    shortTitle: 'Blind Tactics',
    summary: 'Memorize a 4–6 piece tactical position, hide the board, and play the winning checkmate or fork.',
    whyItMatters: 'Keeps tactical pattern recognition sharp with an empty board.',
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 5,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: '75%+ blind tactics solved',
    },
  }),
  'stepback-tactics': makeDef({
    id: 'stepback-tactics',
    stage: 4,
    stepCode: '15',
    order: 15,
    prerequisites: ['memory-tactics'],
    title: 'Stepback Tactics (1–2 Plies)',
    shortTitle: '1–2 Ply Stepback',
    summary: 'Study a frozen board, tap through 1 or 2 moves in your head at your own pace, and find the tactic.',
    whyItMatters: 'Trains the exact mental update cycle needed after every move.',
    supportsAudioOnly: false,
    supportsVoice: true,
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
    stepCode: '16',
    order: 16,
    prerequisites: ['stepback-tactics'],
    title: 'Deep Stepback (3–4 Plies)',
    shortTitle: '3–4 Ply Stepback',
    summary: 'Hold a 3 to 4 half-move tactical exchange chain mentally before playing the winning finish.',
    whyItMatters: 'Prevents board collapse during forcing capture sequences.',
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 6,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: '75%+ deep stepbacks solved closes Stage 4',
    },
  }),

  // === STAGE 5: MASTER GAMES ===
  'short-miniatures': makeDef({
    id: 'short-miniatures',
    stage: 5,
    stepCode: '17',
    order: 17,
    prerequisites: ['deep-stepback'],
    title: 'Short Classical Traps (8–14 Plies)',
    shortTitle: 'Short Traps',
    summary: 'Follow short forcing games blind with active verification checks every few moves before revealing the board.',
    whyItMatters: 'Shifts your brain from static memory to narrative move-by-move flow.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 6,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: '75%+ active checks on a short miniature',
    },
  }),
  'master-miniatures': makeDef({
    id: 'master-miniatures',
    stage: 5,
    stepCode: '18',
    order: 18,
    prerequisites: ['short-miniatures'],
    title: 'Morphy’s Opera Game (33 Plies)',
    shortTitle: 'Opera Game',
    summary: 'Follow Paul Morphy’s complete 1858 miniature blindfolded (with fading move sheet) and deliver 17. Rd8#.',
    whyItMatters: 'Classic benchmark proving your visualization holds all the way to mate.',
    supportsAudioOnly: true,
    supportsVoice: true,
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
    stepCode: '19',
    order: 19,
    prerequisites: ['master-miniatures'],
    title: 'Assisted Blindfold Game',
    shortTitle: 'Assisted Blindfold',
    summary: 'Full game vs 550 Elo Stockfish on a Blank Board that auto-reveals every 4 moves, with Verbal Anchor and 2s Token Flash.',
    whyItMatters: 'Builds full-game blindfold confidence while keeping a gentle safety net.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 10,
    mastery: {
      minAccuracy: 0.8,
      unlockAccuracy: 0.8,
      minStreakOrDepth: 14,
      minSessions: 1,
      description: 'Play 14+ plies at 80%+ legal moves',
    },
  }),
  'blindfold-game': makeDef({
    id: 'blindfold-game',
    stage: 6,
    stepCode: '20',
    order: 20,
    isCapstone: true,
    prerequisites: ['blindfold-rung-1'],
    title: 'Pure Blindfold Game (0 Peeks)',
    shortTitle: 'Pure Blindfold',
    summary: 'Full game vs offline Stockfish (700–1800 Elo) on a Blank Board with 0 peeks, keypad or voice, and Post-Game Drift Report.',
    whyItMatters: 'Your 90-day goal: playing a complete chess game without seeing the board once.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 15,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.85,
      minStreakOrDepth: 20,
      maxPeeks: 0,
      minSessions: 1,
      description: 'Play 20+ blind plies (or finish game) with 0 peeks & 85%+ legality',
    },
  }),

  // === LEGACY COMPATIBILITY DEFINITIONS (for any earlier saved sessions) ===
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
  'blindfold-rung-2': makeDef({
    id: 'blindfold-rung-2', stage: 6, stepCode: '6B', order: 96, prerequisites: [],
    title: 'Token-Recovery Blindfold', shortTitle: 'Token Recovery', summary: 'Legacy rung.', whyItMatters: '',
    supportsAudioOnly: true, supportsVoice: true, estimatedMinutes: 12,
    mastery: { minAccuracy: 0.8, description: '80%+' },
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

/**
 * Compute deterministic progression + Spaced Repetition (SRS) state for all steps
 * directly from chronological session history.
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
    let bestAccuracy: number | null = null;
    let bestAvgMs: number | null = null;
    let lastPracticedAt: number | null = null;
    let practicedToday = false;
    let nextReviewAt: number | null = null;

    for (const s of history) {
      const sDay = startOfDayMs(s.completedAt);
      lastPracticedAt = s.completedAt;
      if (sDay >= todayStart) practicedToday = true;

      if (bestAccuracy === null || s.accuracy > bestAccuracy) bestAccuracy = s.accuracy;
      if (bestAvgMs === null || s.avgResponseMs < bestAvgMs) bestAvgMs = s.avgResponseMs;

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

/** Due spaced-repetition reviews across the 20-step path, sorted most-overdue first. */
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

/** Kept cleanly for tests and summaries: returns due reviews + active step + next locked preview. */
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
