import type {
  DailyRingBlock,
  DrillDefinition,
  DrillId,
  DrillSrsState,
  SessionRecord,
  StageDefinition,
  StageId,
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
    title: 'Board Map & Geometry',
    weeksLabel: 'Weeks 1–2',
    goal: 'Locate squares, map colors visually, and trace diagonals and mirrored coordinates without hesitation.',
    drillIds: [
      'coordinates',
      'color-map',
      'square-colors',
      'same-color',
      'same-diagonal',
      'sister-squares',
    ],
  },
  {
    id: 2,
    title: 'Piece Movement & Rays',
    weeksLabel: 'Weeks 3–4',
    goal: 'Track single-piece paths, knight orbits, intersections, and enemy attack rays.',
    drillIds: ['piece-walk', 'shortest-path', 'two-knights', 'colliding-pieces', 'safe-navigation'],
  },
  {
    id: 3,
    title: 'Reduced-Piece & Token Play',
    weeksLabel: 'Weeks 5–6',
    goal: 'Hold piece identities using colored tokens, neutral tokens, and small endgames.',
    drillIds: ['mini-game', 'token-game'],
  },
  {
    id: 4,
    title: 'Blindfold Tactics & Stepback',
    weeksLabel: 'Weeks 7–8',
    goal: 'Memorize small positions, update them mentally by 1–4 moves, and spot forcing tactics.',
    drillIds: ['memory-tactics', 'stepback-tactics'],
  },
  {
    id: 5,
    title: 'Master Game Following',
    weeksLabel: 'Weeks 9–10',
    goal: 'Follow forcing classical miniatures blind for growing ply windows and verify honestly.',
    drillIds: ['master-miniatures'],
  },
  {
    id: 6,
    title: 'Incremental Blindfold Play',
    weeksLabel: 'Weeks 11–12',
    goal: 'Play full games against a scaled bot, stepping down peeks until the board stays blank.',
    drillIds: ['blindfold-game'],
  },
];

export const DRILL_ORDER: DrillId[] = [
  'coordinates',
  'color-map',
  'square-colors',
  'same-color',
  'same-diagonal',
  'sister-squares',
  'piece-walk',
  'shortest-path',
  'two-knights',
  'colliding-pieces',
  'safe-navigation',
  'mini-game',
  'token-game',
  'memory-tactics',
  'stepback-tactics',
  'master-miniatures',
  'blindfold-game',
];

/** Stage-entry drills require their prerequisites to be fully mastered before unlocking automatically. */
const STAGE_GATE_DRILLS = new Set<DrillId>([
  'piece-walk',
  'mini-game',
  'memory-tactics',
  'master-miniatures',
  'blindfold-game',
]);

export const DRILLS: Record<DrillId, DrillDefinition> = {
  coordinates: {
    id: 'coordinates',
    stage: 1,
    order: 1,
    prerequisites: [],
    title: 'Coordinate Reflex',
    shortTitle: 'Coordinates',
    summary: 'Tap spoken or shown coordinates from White or Black view with adaptive slow-square focus.',
    supportsAudioOnly: false,
    supportsVoice: false,
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.92,
      unlockAccuracy: 0.8,
      maxAvgMs: 1800,
      minSessions: 1,
      description: '92%+ accuracy under 1.8s average',
    },
  },
  'color-map': {
    id: 'color-map',
    stage: 1,
    order: 2,
    prerequisites: ['coordinates'],
    title: 'Color Map Bridge',
    shortTitle: 'Color Map',
    summary: 'Bridge from visible board to blind colors using a colorless wireframe grid, 4×4 quadrants, active painting, and fading landmarks.',
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.88,
      unlockAccuracy: 0.78,
      minSessions: 1,
      description: '88%+ accuracy mapping colors on wireframe or quadrant',
    },
  },
  'square-colors': {
    id: 'square-colors',
    stage: 1,
    order: 3,
    prerequisites: ['color-map'],
    title: 'Square Colors (Blind)',
    shortTitle: 'Square Colors',
    summary: 'Hear or read a coordinate with no board and call Light or Dark. Includes eyes-closed commute mode.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.92,
      unlockAccuracy: 0.8,
      maxAvgMs: 1600,
      minSessions: 1,
      description: '92%+ accuracy under 1.6s average',
    },
  },
  'same-color': {
    id: 'same-color',
    stage: 1,
    order: 4,
    prerequisites: ['square-colors'],
    title: 'Same Color Pair',
    shortTitle: 'Same Color',
    summary: 'Decide if two named squares share the same color without looking at a board.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.9,
      unlockAccuracy: 0.8,
      maxAvgMs: 2400,
      minSessions: 1,
      description: '90%+ accuracy under 2.4s average',
    },
  },
  'same-diagonal': {
    id: 'same-diagonal',
    stage: 1,
    order: 5,
    prerequisites: ['same-color'],
    title: 'Same Diagonal',
    shortTitle: 'Same Diagonal',
    summary: 'Determine if a bishop can connect two squares in one move. Prevents blindfold bishop blunders.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.88,
      unlockAccuracy: 0.78,
      maxAvgMs: 2800,
      minSessions: 1,
      description: '88%+ accuracy under 2.8s average',
    },
  },
  'sister-squares': {
    id: 'sister-squares',
    stage: 1,
    order: 6,
    prerequisites: ['same-diagonal'],
    title: 'Sister Squares',
    shortTitle: 'Sister Squares',
    summary: 'Find the 180° mirrored square across the board center (a1↔h8, d4↔e5) for Black-side fluency.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: '85%+ accuracy on 10 squares',
    },
  },
  'piece-walk': {
    id: 'piece-walk',
    stage: 2,
    order: 7,
    prerequisites: ['coordinates', 'square-colors', 'same-diagonal'],
    title: 'Blind Piece Walk',
    shortTitle: 'Piece Walk',
    summary: 'Follow a single Rook, Bishop, Queen, or Knight across 2–6 hidden moves and locate its final square.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 4,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: '85%+ landing accuracy',
    },
  },
  'shortest-path': {
    id: 'shortest-path',
    stage: 2,
    order: 8,
    prerequisites: ['piece-walk'],
    title: 'Shortest Path',
    shortTitle: 'Shortest Path',
    summary: 'Move a piece to the target square in minimum moves, graduating from visible to blank board.',
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 5,
    mastery: {
      minAccuracy: 0.8,
      unlockAccuracy: 0.67,
      minSessions: 1,
      description: '80%+ optimal paths solved',
    },
  },
  'two-knights': {
    id: 'two-knights',
    stage: 2,
    order: 9,
    prerequisites: ['shortest-path'],
    title: 'Two-Move Knight Reach',
    shortTitle: '2-Move Knight',
    summary: 'Judge instantly whether a knight can travel between two squares in exactly 2 moves.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 3,
    mastery: {
      minAccuracy: 0.85,
      unlockAccuracy: 0.75,
      minSessions: 1,
      description: '85%+ accuracy',
    },
  },
  'colliding-pieces': {
    id: 'colliding-pieces',
    stage: 2,
    order: 10,
    prerequisites: ['two-knights'],
    title: 'Colliding Pieces',
    shortTitle: 'Collisions',
    summary: 'Given two pieces on two squares, name a square both can legally reach in one move.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 4,
    mastery: {
      minAccuracy: 0.8,
      unlockAccuracy: 0.7,
      minSessions: 1,
      description: '80%+ intersection accuracy',
    },
  },
  'safe-navigation': {
    id: 'safe-navigation',
    stage: 2,
    order: 11,
    prerequisites: ['colliding-pieces'],
    title: 'Safe Navigation',
    shortTitle: 'Safe Path',
    summary: 'Reach the target square without crossing squares attacked by enemy pieces (visible or hidden).',
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 5,
    mastery: {
      minAccuracy: 0.8,
      unlockAccuracy: 0.67,
      minSessions: 1,
      description: '80%+ clean routes without stepping into check',
    },
  },
  'mini-game': {
    id: 'mini-game',
    stage: 3,
    order: 12,
    prerequisites: ['piece-walk', 'safe-navigation'],
    title: 'Reduced-Piece Mini-Games',
    shortTitle: 'Mini-Games',
    summary: 'Play 4–8 piece endgames in Colored Tokens, Neutral Tokens, or Blank mode before scaling to 32 pieces.',
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 6,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.65,
      minSessions: 1,
      description: 'Complete a mini-game in token or blank mode at 75%+ legality',
    },
  },
  'token-game': {
    id: 'token-game',
    stage: 3,
    order: 13,
    prerequisites: ['mini-game'],
    title: 'Token Full Games',
    shortTitle: 'Token Play',
    summary: 'Play full games where pieces are Colored Tokens, identical Neutral Tokens, or Fade-Out after moving.',
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 10,
    mastery: {
      minAccuracy: 0.7,
      unlockAccuracy: 0.6,
      minSessions: 1,
      description: 'Complete a token game at 70%+ legality',
    },
  },
  'memory-tactics': {
    id: 'memory-tactics',
    stage: 4,
    order: 14,
    prerequisites: ['mini-game', 'token-game'],
    title: 'Memory & Textual Tactics',
    shortTitle: 'Memory Tactics',
    summary: 'Study a position visually or as text coordinates, switch to tokens or blank board, and find the winning move.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 5,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.65,
      minSessions: 1,
      description: '75%+ blind tactics solved',
    },
  },
  'stepback-tactics': {
    id: 'stepback-tactics',
    stage: 4,
    order: 15,
    prerequisites: ['memory-tactics'],
    title: 'Stepback Visualization',
    shortTitle: 'Stepback',
    summary: 'See a frozen position, hear 1–4 setup moves, and solve the resulting tactic in your head.',
    supportsAudioOnly: false,
    supportsVoice: true,
    estimatedMinutes: 6,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.65,
      minSessions: 1,
      description: '75%+ stepback puzzles solved',
    },
  },
  'master-miniatures': {
    id: 'master-miniatures',
    stage: 5,
    order: 16,
    prerequisites: ['stepback-tactics'],
    title: 'Master Game Following',
    shortTitle: 'Miniatures',
    summary: 'Follow classical games blind for K plies (2 → 4 → 8 → full) and answer active position checks before reveal.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 8,
    mastery: {
      minAccuracy: 0.75,
      unlockAccuracy: 0.65,
      minStreakOrDepth: 6,
      minSessions: 1,
      description: 'Follow 6+ blind plies with 75%+ check accuracy',
    },
  },
  'blindfold-game': {
    id: 'blindfold-game',
    stage: 6,
    order: 17,
    prerequisites: ['master-miniatures'],
    title: 'Incremental Blindfold Game',
    shortTitle: 'Blindfold Play',
    summary: 'Play a full game vs Stockfish (400–2000 Elo) with peek budgets, verbal anchors, keypad, and voice.',
    supportsAudioOnly: true,
    supportsVoice: true,
    estimatedMinutes: 12,
    mastery: {
      minAccuracy: 0.7,
      unlockAccuracy: 0.6,
      minStreakOrDepth: 20,
      minSessions: 1,
      description: 'Reach 20+ plies blindfolded with 70%+ clean moves',
    },
  },
};

function startOfDayMs(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function sessionMeetsMastery(drillId: DrillId, s: SessionRecord): boolean {
  const m = DRILLS[drillId].mastery;
  if (s.accuracy < m.minAccuracy) return false;
  if (m.maxAvgMs && s.avgResponseMs > m.maxAvgMs) return false;
  if (m.minStreakOrDepth && (s.maxBlindPlies ?? 0) < m.minStreakOrDepth) return false;
  return true;
}

export function sessionMeetsUnlockGate(drillId: DrillId, s: SessionRecord): boolean {
  const m = DRILLS[drillId].mastery;
  const threshold = m.unlockAccuracy ?? Math.max(0.65, m.minAccuracy - 0.12);
  return s.accuracy >= threshold;
}

/**
 * Compute deterministic Spaced Repetition (SRS) + prerequisite state for all 16 drills
 * directly from chronological session history.
 */
export function computeAllDrillSrs(
  sessions: SessionRecord[],
  now = Date.now(),
): Record<DrillId, DrillSrsState> {
  const todayStart = startOfDayMs(now);
  const byDrill = new Map<DrillId, SessionRecord[]>();
  for (const id of DRILL_ORDER) byDrill.set(id, []);
  for (const s of sessions) {
    byDrill.get(s.drillId)?.push(s);
  }

  // First pass: evaluate raw performance & SRS box transitions per drill
  const raw = {} as Record<DrillId, DrillSrsState>;

  for (const id of DRILL_ORDER) {
    const history = [...(byDrill.get(id) ?? [])].sort(
      (a, b) => a.completedAt - b.completedAt,
    );
    const def = DRILLS[id];

    let box = 0;
    let lastBoxAdvanceDay = -1;
    let passedUnlockGate = false;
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
      if (sessionMeetsUnlockGate(id, s)) {
        passedUnlockGate = true;
      }

      const metMastery = sessionMeetsMastery(id, s);
      const lapsed = s.accuracy < def.mastery.minAccuracy - 0.1;

      if (metMastery) {
        if (box === 0) {
          box = 1;
          lastBoxAdvanceDay = sDay;
        } else if (sDay > lastBoxAdvanceDay && (!nextReviewAt || s.completedAt >= nextReviewAt - DAY_MS * 0.5)) {
          // Only advance spaced box on a subsequent day when due (true spaced repetition, not cramming!)
          box = Math.min(SRS_INTERVALS_DAYS.length - 1, box + 1);
          lastBoxAdvanceDay = sDay;
        }
        nextReviewAt = sDay + SRS_INTERVALS_DAYS[box] * DAY_MS;
      } else if (box > 0 && lapsed) {
        // Lapse: drop interval back to reinforce shaky retention
        box = Math.max(1, box - 2);
        lastBoxAdvanceDay = sDay;
        nextReviewAt = sDay + SRS_INTERVALS_DAYS[box] * DAY_MS;
      } else if (box > 0) {
        // Borderline review (not a lapse, not full mastery): keep current box, schedule tomorrow
        nextReviewAt = sDay + DAY_MS;
      }
    }

    const intervalDays = SRS_INTERVALS_DAYS[box];
    const daysUntilDue =
      nextReviewAt !== null ? Math.ceil((nextReviewAt - todayStart) / DAY_MS) : null;
    const dueNow = box > 0 && nextReviewAt !== null && todayStart >= nextReviewAt;

    raw[id] = {
      drillId: id,
      status: 'locked',
      unlocked: false,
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

  // Second pass: resolve prerequisites & final status in strict DRILL_ORDER
  for (const id of DRILL_ORDER) {
    const def = DRILLS[id];
    const st = raw[id];
    const requiresMastery = STAGE_GATE_DRILLS.has(id);

    const missing = def.prerequisites.filter((prereqId) => {
      const pState = raw[prereqId];
      return requiresMastery ? !pState.mastered : !pState.passedUnlockGate;
    });

    st.missingPrerequisites = missing;
    // Also unlocked if user already explicitly practiced it via Free Practice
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
  return computeAllDrillSrs(sessions)[drillId].mastered;
}

export function getStageProgress(stageId: StageId, sessions: SessionRecord[]): number {
  const stage = STAGES.find((s) => s.id === stageId);
  if (!stage) return 0;
  const srs = computeAllDrillSrs(sessions);
  let score = 0;
  for (const id of stage.drillIds) {
    const st = srs[id];
    if (st.mastered) {
      score += 1;
    } else if (st.passedUnlockGate) {
      score += 0.6;
    } else if (st.sessionsCount > 0) {
      score += 0.25;
    }
  }
  return Math.min(1, score / stage.drillIds.length);
}

export function getActiveStage(sessions: SessionRecord[]): StageId {
  const srs = computeAllDrillSrs(sessions);
  for (const id of DRILL_ORDER) {
    if (!srs[id].mastered) return DRILLS[id].stage;
  }
  return 6;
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
 * Progressive + Spaced Repetition Daily Ring builder:
 * 1. Surfaces due SRS reviews from already-mastered skills first (most overdue / lowest box first).
 * 2. Assigns ONLY unlocked frontier drills in strict prerequisite order — never jumps ahead.
 * 3. Shows at most one locked "Up next" preview when early in the ladder so the path is clear.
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
          ? `Overdue by ${overdueDays}d — pass to move to a ${nextInterval}-day interval.`
          : `Due today — pass to extend retention interval to ${nextInterval} days.`,
      drillId: st.drillId,
      stage: def.stage,
      completed: false,
      srs: st,
    });
    used.add(st.drillId);
  }

  // 2. Active Unlocked Frontier Drills (earliest unmastered drills whose prerequisites are met)
  const unlockedFrontier = DRILL_ORDER.map((id) => srsMap[id]).filter(
    (st) => st.unlocked && !st.mastered && !used.has(st.drillId),
  );

  for (const st of unlockedFrontier.slice(0, Math.max(1, 3 - blocks.length))) {
    const def = DRILLS[st.drillId];
    const bestPct = st.bestAccuracy !== null ? `${Math.round(st.bestAccuracy * 100)}%` : null;
    const bestSec = st.bestAvgMs !== null ? `${(st.bestAvgMs / 1000).toFixed(2)}s` : null;

    let reason: string;
    if (st.sessionsCount === 0) {
      reason = `Stage ${def.stage} step ${def.order} — start here to build the foundation (${def.mastery.description}).`;
    } else if (st.passedUnlockGate) {
      reason = `Best so far: ${bestPct}${bestSec ? ` / ${bestSec}` : ''}. Hit ${def.mastery.description} to graduate to spaced review.`;
    } else {
      const unlockPct = Math.round((def.mastery.unlockAccuracy ?? 0.75) * 100);
      reason = `Best so far: ${bestPct}${bestSec ? ` / ${bestSec}` : ''}. Reach ${unlockPct}%+ to unlock the next drill.`;
    }

    blocks.push({
      kind: blocks.length === dueReviews.length ? 'focus' : 'next',
      label:
        st.sessionsCount === 0
          ? `Stage ${def.stage} · Start next`
          : `Stage ${def.stage} · Active focus`,
      reason,
      drillId: st.drillId,
      stage: def.stage,
      completed: st.practicedToday && st.passedUnlockGate,
      srs: st,
    });
    used.add(st.drillId);
  }

  // 3. Also show drills reviewed/mastered earlier today so today's completed work is visibly credited!
  const completedTodayMastered = DRILL_ORDER.map((id) => srsMap[id]).filter(
    (st) => st.practicedToday && st.mastered && !used.has(st.drillId),
  );
  for (const st of completedTodayMastered.slice(0, 2)) {
    const def = DRILLS[st.drillId];
    blocks.push({
      kind: 'review',
      label: `Absorbed today · ${SRS_BOX_LABELS[st.box]}`,
      reason: `Next spaced review scheduled in ${st.intervalDays} ${st.intervalDays === 1 ? 'day' : 'days'}.`,
      drillId: st.drillId,
      stage: def.stage,
      completed: true,
      srs: st,
    });
    used.add(st.drillId);
  }

  // 4. If fewer than 3 blocks, show the immediate next locked step so progression stays transparent
  if (blocks.length < 3) {
    const nextLocked = DRILL_ORDER.map((id) => srsMap[id]).find(
      (st) => !st.unlocked && !used.has(st.drillId),
    );
    if (nextLocked) {
      const def = DRILLS[nextLocked.drillId];
      const reqNames = nextLocked.missingPrerequisites
        .map((id) => DRILLS[id].shortTitle)
        .join(' & ');
      const needsMastery = STAGE_GATE_DRILLS.has(nextLocked.drillId);
      blocks.push({
        kind: 'locked',
        label: `Up next · Stage ${def.stage}`,
        reason: needsMastery
          ? `Unlocks automatically once you master ${reqNames}.`
          : `Unlocks automatically once you pass ${reqNames} at ${Math.round(
              (DRILLS[nextLocked.missingPrerequisites[0]]?.mastery.unlockAccuracy ?? 0.8) * 100,
            )}%+.`,
        drillId: nextLocked.drillId,
        stage: def.stage,
        completed: false,
        srs: nextLocked,
      });
    }
  }

  return blocks;
}

/** Return upcoming scheduled SRS reviews (not due today yet), sorted soonest first. */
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
