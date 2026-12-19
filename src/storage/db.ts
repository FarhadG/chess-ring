import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  ExportBundle,
  SessionRecord,
  SquareStat,
  UserSettings,
} from '../types/chess';

interface ChessRingDB extends DBSchema {
  sessions: {
    key: string;
    value: SessionRecord;
    indexes: { 'by-date': number; 'by-drill': string };
  };
  squareStats: {
    key: string;
    value: SquareStat;
  };
  meta: {
    key: string;
    value: unknown;
  };
}

const DB_NAME = 'chessring-db';
const DB_VERSION = 1;

export function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const DEFAULT_SETTINGS: UserSettings = {
  audioEnabled: true,
  soundEffectsEnabled: true,
  voiceInputEnabled: true,
  speechRate: 1.0,
  defaultPerspective: 'w',
  showCoordinates: true,
  preferredBotElo: 700,
  startDateIso: getTodayIso(),
  dailyTargetMinutes: 15,
};

let dbPromise: Promise<IDBPDatabase<ChessRingDB>> | null = null;

function getDb(): Promise<IDBPDatabase<ChessRingDB>> {
  if (!dbPromise) {
    dbPromise = openDB<ChessRingDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('sessions')) {
          const store = db.createObjectStore('sessions', { keyPath: 'id' });
          store.createIndex('by-date', 'completedAt');
          store.createIndex('by-drill', 'drillId');
        }
        if (!db.objectStoreNames.contains('squareStats')) {
          db.createObjectStore('squareStats', { keyPath: 'square' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta');
        }
      },
    });
  }
  return dbPromise;
}

export async function loadSettings(): Promise<UserSettings> {
  try {
    const db = await getDb();
    const saved = (await db.get('meta', 'settings')) as Partial<UserSettings> | undefined;
    return { ...DEFAULT_SETTINGS, ...(saved ?? {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(settings: UserSettings): Promise<void> {
  const db = await getDb();
  await db.put('meta', settings, 'settings');
}

export async function saveSession(record: SessionRecord): Promise<void> {
  const db = await getDb();
  await db.put('sessions', record);
}

export async function loadAllSessions(): Promise<SessionRecord[]> {
  try {
    const db = await getDb();
    const all = await db.getAllFromIndex('sessions', 'by-date');
    return all.sort((a, b) => b.completedAt - a.completedAt);
  } catch {
    return [];
  }
}

export async function loadSquareStats(): Promise<Record<string, SquareStat>> {
  try {
    const db = await getDb();
    const rows = await db.getAll('squareStats');
    const map: Record<string, SquareStat> = {};
    for (const row of rows) map[row.square] = row;
    return map;
  } catch {
    return {};
  }
}

export async function recordSquareAttempt(
  square: string,
  correct: boolean,
  responseMs: number,
): Promise<SquareStat> {
  const db = await getDb();
  const existing = await db.get('squareStats', square);
  const clampedMs = Math.min(12000, Math.max(120, responseMs));
  const updated: SquareStat = {
    square,
    attempts: (existing?.attempts ?? 0) + 1,
    correct: (existing?.correct ?? 0) + (correct ? 1 : 0),
    totalMs: (existing?.totalMs ?? 0) + clampedMs,
    lastPracticedAt: Date.now(),
  };
  await db.put('squareStats', updated);
  return updated;
}

export async function exportAllData(): Promise<ExportBundle> {
  const [settings, sessions, squareStats] = await Promise.all([
    loadSettings(),
    loadAllSessions(),
    loadSquareStats(),
  ]);
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings,
    sessions,
    squareStats,
  };
}

export async function importAllData(bundle: ExportBundle): Promise<void> {
  if (!bundle || bundle.version !== 1 || !Array.isArray(bundle.sessions)) {
    throw new Error('Invalid ChessRing backup file.');
  }
  const db = await getDb();
  const tx = db.transaction(['sessions', 'squareStats', 'meta'], 'readwrite');
  await tx.objectStore('meta').put({ ...DEFAULT_SETTINGS, ...bundle.settings }, 'settings');
  for (const s of bundle.sessions) {
    await tx.objectStore('sessions',).put(s);
  }
  if (bundle.squareStats) {
    for (const st of Object.values(bundle.squareStats)) {
      await tx.objectStore('squareStats').put(st);
    }
  }
  await tx.done;
}

export async function clearAllData(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['sessions', 'squareStats', 'meta'], 'readwrite');
  await tx.objectStore('sessions').clear();
  await tx.objectStore('squareStats').clear();
  await tx.objectStore('meta').clear();
  await tx.done;
}
