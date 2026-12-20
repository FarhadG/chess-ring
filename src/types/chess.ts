export type Color = 'w' | 'b';
export type PerspectiveMode = 'w' | 'b' | 'random';
export type PerspectivePolicy =
  | 'white-only'
  | 'intro-flip'
  | 'guided-both'
  | 'balanced-random'
  | 'smart-game';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type TierLevel = 1 | 2 | 3;

export type VisibilityMode =
  | 'normal'
  | 'colored-tokens'
  | 'neutral-tokens'
  | 'fade-out'
  | 'blank';

export type StageId = 1 | 2 | 3 | 4 | 5 | 6;

export type DrillId =
  // Stage 1: The Board (Full-Board Notation -> Quadrant Visual & Blind Traces -> Full Board)
  | 'board-notation'
  | 'q1-board'
  | 'q1-blind'
  | 'q2-board'
  | 'half-blind'
  | 'q3-board'
  | 'q3-blind'
  | 'q4-board'
  | 'upper-half-blind'
  | 'full-board'
  | 'full-blind'
  // Stage 2: Piece Vision (Rook -> Bishop -> Knight -> Safe Rays)
  | 'rook-vision'
  | 'bishop-vision'
  | 'knight-vision'
  | 'safe-navigation'
  // Stage 3: Holding Positions (3p -> 6p -> 32p Short -> Full Token Game)
  | 'mini-game'
  | 'snapshot-memory'
  | 'opening-sprint'
  | 'token-game'
  // Stage 4: Calculation (0 -> 1-2 -> 3-4 plies, Frozen -> Blank)
  | 'memory-tactics'
  | 'stepback-tactics'
  | 'deep-stepback'
  // Stage 5: Master Games (Short -> Mid -> Opera, Sheet -> Audio)
  | 'short-miniatures'
  | 'mid-miniatures'
  | 'master-miniatures'
  // Stage 6: Full Blindfold Play (Auto-Reveal -> Token Flash -> Pure 0-Peek)
  | 'blindfold-rung-1'
  | 'blindfold-rung-2'
  | 'blindfold-game'
  // Legacy IDs kept compatible for existing logs
  | 'coords-guided'
  | 'coordinates'
  | 'color-map'
  | 'square-colors'
  | 'same-diagonal'
  | 'piece-footprints'
  | 'piece-walk'
  | 'shortest-path'
  | 'ring-1-capstone'
  | 'ring-2-capstone'
  | 'ring-3-capstone'
  | 'ring-4-capstone'
  | 'audio-miniatures'
  | 'ring-5-capstone'
  | 'blindfold-rung-3'
  | 'same-color'
  | 'sister-squares'
  | 'two-knights'
  | 'colliding-pieces';

export type NavTab = 'path' | 'log';

export interface MasteryCriteria {
  minAccuracy: number; // 0..1
  unlockAccuracy?: number; // 0..1 threshold for Tier 1/2 completion
  maxAvgMs?: number;
  minStreakOrDepth?: number;
  maxPeeks?: number;
  minSessions?: number;
  description: string;
}

export type DrillFormatTag = 'Visual' | 'Audio' | 'Game';

export interface DrillDefinition {
  id: DrillId;
  stage: StageId;
  stepCode: string; // e.g. '1'..'28'
  order: number;
  isCapstone?: boolean;
  /** Single-rung milestones (Capstones & Ring 6 graduation rungs) don't need 3 separate tiers. */
  singleRung?: boolean;
  prerequisites: DrillId[];
  title: string;
  shortTitle: string;
  formatTag: DrillFormatTag;
  /** Optional compact scope cue (e.g. 'a1–d4', '1–2 moves', '33 plies'). */
  scopeLabel?: string;
  summary: string;
  whyItMatters: string;
  tierLabels: [string, string, string];
  supportsAudioOnly: boolean;
  supportsVoice: boolean;
  perspectivePolicy: PerspectivePolicy;
  estimatedMinutes: number;
  mastery: MasteryCriteria;
}

export interface StageDefinition {
  id: StageId;
  ringName: string; // e.g. 'The Board'
  title: string;
  weeksLabel: string;
  goal: string;
  capstoneId?: DrillId;
  drillIds: DrillId[];
}

export type SrsStatus = 'locked' | 'available' | 'learning' | 'review-due' | 'scheduled';

export interface DrillSrsState {
  drillId: DrillId;
  status: SrsStatus;
  unlocked: boolean;
  tiersCompleted: { 1: boolean; 2: boolean; 3: boolean };
  highestTierCompleted: 0 | 1 | 2 | 3;
  recommendedTier: TierLevel;
  /** True once user passed Tier 2 (or passed a single-rung milestone), unlocking downstream steps. */
  passedUnlockGate: boolean;
  /** True once user passed Tier 3 mastery (or single-rung milestone) and entered SRS. */
  mastered: boolean;
  /** SRS Box: 0 = learning, 1 = 1d, 2 = 3d, 3 = 7d, 4 = 14d, 5 = 30d. */
  box: number;
  intervalDays: number;
  nextReviewAt: number | null;
  daysUntilDue: number | null;
  dueNow: boolean;
  sessionsCount: number;
  bestAccuracy: number | null;
  bestAvgMs: number | null;
  lastPracticedAt: number | null;
  practicedToday: boolean;
  sidesMastered: { w: boolean; b: boolean };
  missingPrerequisites: DrillId[];
}

export interface RingMilestone {
  stage: StageId;
  ringName: string;
  closed: boolean;
  closedAt: number | null;
  dayClosed: number | null;
}

export interface SquareStat {
  square: string;
  attempts: number;
  correct: number;
  totalMs: number;
  lastPracticedAt: number;
}

export interface SessionRecord {
  id: string;
  drillId: DrillId;
  stage: StageId;
  tier?: TierLevel;
  startedAt: number;
  completedAt: number;
  durationSec: number;
  attempts: number;
  correct: number;
  accuracy: number; // 0..1
  avgResponseMs: number;
  maxBlindPlies?: number;
  peeksUsed?: number;
  illegalAttempts?: number;
  firstPeekMove?: number;
  firstIllegalMove?: number;
  botElo?: number;
  visibilityMode?: VisibilityMode;
  perspective?: 'w' | 'b' | 'mixed';
  result?: 'win' | 'loss' | 'draw' | 'completed';
  mistakeNotes?: string[];
  pgn?: string;
}

export interface UserSettings {
  audioEnabled: boolean;
  audioVolume?: number; // 0.2..2.5 gain boost (default 1.6)
  soundEffectsEnabled: boolean;
  voiceInputEnabled: boolean;
  speechRate: number;
  defaultPerspective: 'w' | 'b' | 'random';
  showCoordinates: boolean;
  preferredBotElo: number;
  startDateIso: string; // YYYY-MM-DD for 90-day journey
  dailyTargetMinutes: number;
}

export interface DailyRingBlock {
  kind: 'review' | 'focus' | 'next' | 'locked';
  label: string;
  reason: string;
  drillId: DrillId;
  stage: StageId;
  targetTier: TierLevel;
  completed: boolean;
  srs: DrillSrsState;
}

export interface ExportBundle {
  version: 1;
  exportedAt: string;
  settings: UserSettings;
  sessions: SessionRecord[];
  squareStats: Record<string, SquareStat>;
}

export interface ProgressCheckpoint {
  id: string;
  name: string;
  createdAt: number;
  sessionsCount: number;
  bundle: ExportBundle;
}

export interface ActiveGameSnapshot {
  mode:
    | 'mini-game'
    | 'opening-sprint'
    | 'token-game'
    | 'ring-3-capstone'
    | 'blindfold-rung-1'
    | 'blindfold-rung-2'
    | 'blindfold-rung-3'
    | 'blindfold-game';
  tier?: TierLevel;
  setupId?: string;
  targetMoves?: number;
  fen: string;
  pgn: string;
  history: string[];
  lastMovedPlyBySquare: Record<string, number>;
  lastMove: { from: string; to: string } | null;
  visibility: VisibilityMode;
  playerColor: Color;
  botElo: number;
  peekBudget: number;
  autoRevealEvery: number;
  peeksUsed: number;
  illegalAttempts: number;
  firstPeekMove?: number;
  firstIllegalMove?: number;
  blindStreak: number;
  maxBlindStreak: number;
  mistakeNotes: string[];
  startedAt: number;
  updatedAt: number;
}
