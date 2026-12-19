export type Color = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export type VisibilityMode =
  | 'normal'
  | 'colored-tokens'
  | 'neutral-tokens'
  | 'fade-out'
  | 'blank';

export type StageId = 1 | 2 | 3 | 4 | 5 | 6;

export type DrillId =
  | 'coordinates'
  | 'color-map'
  | 'square-colors'
  | 'same-color'
  | 'same-diagonal'
  | 'sister-squares'
  | 'two-knights'
  | 'piece-walk'
  | 'shortest-path'
  | 'colliding-pieces'
  | 'safe-navigation'
  | 'mini-game'
  | 'token-game'
  | 'memory-tactics'
  | 'stepback-tactics'
  | 'master-miniatures'
  | 'blindfold-game';

export type NavTab = 'today' | 'stages' | 'play' | 'log';

export interface MasteryCriteria {
  minAccuracy: number; // 0..1
  unlockAccuracy?: number; // 0..1 solid grasp threshold to unlock next drill
  maxAvgMs?: number;
  minStreakOrDepth?: number;
  minSessions?: number;
  description: string;
}

export interface DrillDefinition {
  id: DrillId;
  stage: StageId;
  order: number;
  prerequisites: DrillId[];
  title: string;
  shortTitle: string;
  summary: string;
  supportsAudioOnly: boolean;
  supportsVoice: boolean;
  estimatedMinutes: number;
  mastery: MasteryCriteria;
}

export type SrsStatus = 'locked' | 'available' | 'learning' | 'review-due' | 'scheduled';

export interface DrillSrsState {
  drillId: DrillId;
  status: SrsStatus;
  unlocked: boolean;
  /** True once user passed the unlock threshold (enables downstream drills). */
  passedUnlockGate: boolean;
  /** True once user hit full mastery benchmark at least once and hasn't lapsed to Box 0. */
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
  missingPrerequisites: DrillId[];
}

export interface StageDefinition {
  id: StageId;
  title: string;
  weeksLabel: string;
  goal: string;
  drillIds: DrillId[];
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
  botElo?: number;
  visibilityMode?: VisibilityMode;
  result?: 'win' | 'loss' | 'draw' | 'completed';
  mistakeNotes?: string[];
  pgn?: string;
}

export interface UserSettings {
  audioEnabled: boolean;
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
  mode: 'mini-game' | 'token-game' | 'blindfold-game';
  setupId?: string;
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
  blindStreak: number;
  maxBlindStreak: number;
  mistakeNotes: string[];
  startedAt: number;
  updatedAt: number;
}
