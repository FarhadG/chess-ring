import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  ActiveGameSnapshot,
  DrillId,
  ExportBundle,
  ProgressCheckpoint,
  SessionRecord,
  SquareStat,
  StageId,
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
const MIRROR_KEY = 'chessring:mirror:v1';
const CHECKPOINTS_KEY = 'chessring:checkpoints:v1';
const ACTIVE_GAME_KEY = 'chessring:active-game:v1';

export function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const DEFAULT_SETTINGS: UserSettings = {
  audioEnabled: true,
  audioVolume: 1.6,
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

function safeStorageGet(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, value);
  } catch {
    // ignore quota / private mode failures
  }
}

function safeStorageRemove(key: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

/** Ask browser for durable persistent storage (helps prevent iOS/Safari eviction). */
export async function requestPersistentStorage(): Promise<boolean | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) return null;
    const already = await navigator.storage.persisted?.();
    if (already) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}

export function getMirrorTimestamp(): number | null {
  const raw = safeStorageGet(MIRROR_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ExportBundle;
    return parsed.exportedAt ? new Date(parsed.exportedAt).getTime() : null;
  } catch {
    return null;
  }
}

async function syncMirrorFromDb(): Promise<void> {
  try {
    const bundle = await exportAllData();
    safeStorageSet(MIRROR_KEY, JSON.stringify(bundle));
  } catch {
    // ignore mirror write failure
  }
}

/**
 * Ensure IndexedDB recovers automatically from the localStorage mirror
 * if IndexedDB was ever cleared while localStorage survived.
 */
export async function bootstrapDurableStorage(): Promise<void> {
  void requestPersistentStorage();
  try {
    const [sessions, squareStats] = await Promise.all([
      loadAllSessions(),
      loadSquareStats(),
    ]);
    if (sessions.length === 0 && Object.keys(squareStats).length === 0) {
      const mirrorRaw = safeStorageGet(MIRROR_KEY);
      if (mirrorRaw) {
        const bundle = JSON.parse(mirrorRaw) as ExportBundle;
        if (
          bundle?.version === 1 &&
          (bundle.sessions.length > 0 || Object.keys(bundle.squareStats ?? {}).length > 0)
        ) {
          await importAllData(bundle);
        }
      }
    } else {
      await syncMirrorFromDb();
    }
  } catch {
    // ignore recovery failure
  }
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
  await syncMirrorFromDb();
}

export async function saveSession(record: SessionRecord): Promise<void> {
  const db = await getDb();
  await db.put('sessions', record);
  await syncMirrorFromDb();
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
  await syncMirrorFromDb();
  return updated;
}

// --- Granular Reset & Redo Controls ---

export async function deleteSessionById(sessionId: string): Promise<void> {
  const db = await getDb();
  await db.delete('sessions', sessionId);
  await syncMirrorFromDb();
}

export async function resetTodaySessions(): Promise<number> {
  const db = await getDb();
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const all = await db.getAll('sessions');
  const todayIds = all.filter((s) => s.completedAt >= start.getTime()).map((s) => s.id);
  const tx = db.transaction('sessions', 'readwrite');
  for (const id of todayIds) await tx.store.delete(id);
  await tx.done;
  await syncMirrorFromDb();
  return todayIds.length;
}

export async function resetDrillProgress(drillId: DrillId): Promise<number> {
  const db = await getDb();
  const all = await db.getAll('sessions');
  const ids = all.filter((s) => s.drillId === drillId).map((s) => s.id);
  const tx = db.transaction('sessions', 'readwrite');
  for (const id of ids) await tx.store.delete(id);
  await tx.done;
  await syncMirrorFromDb();
  return ids.length;
}

export async function resetStageProgress(stageId: StageId): Promise<number> {
  const db = await getDb();
  const all = await db.getAll('sessions');
  const ids = all.filter((s) => s.stage === stageId).map((s) => s.id);
  const tx = db.transaction('sessions', 'readwrite');
  for (const id of ids) await tx.store.delete(id);
  await tx.done;
  await syncMirrorFromDb();
  return ids.length;
}

export async function resetSquareHeatmap(): Promise<void> {
  const db = await getDb();
  await db.clear('squareStats');
  await syncMirrorFromDb();
}

export async function restartDayOne(): Promise<UserSettings> {
  const current = await loadSettings();
  const updated: UserSettings = { ...current, startDateIso: getTodayIso() };
  await saveSettings(updated);
  return updated;
}

// --- Export / Import / Clipboard Sync Codes ---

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

export async function importAllData(
  bundle: ExportBundle,
  replaceExisting = false,
): Promise<void> {
  if (!bundle || bundle.version !== 1 || !Array.isArray(bundle.sessions)) {
    throw new Error('Invalid ChessRing backup file.');
  }
  const db = await getDb();
  const tx = db.transaction(['sessions', 'squareStats', 'meta'], 'readwrite');
  if (replaceExisting) {
    await tx.objectStore('sessions').clear();
    await tx.objectStore('squareStats').clear();
  }
  await tx
    .objectStore('meta')
    .put({ ...DEFAULT_SETTINGS, ...bundle.settings }, 'settings');
  for (const s of bundle.sessions) {
    await tx.objectStore('sessions').put(s);
  }
  if (bundle.squareStats) {
    for (const st of Object.values(bundle.squareStats)) {
      await tx.objectStore('squareStats').put(st);
    }
  }
  await tx.done;
  await syncMirrorFromDb();
}

export function encodeSyncCode(bundle: ExportBundle): string {
  const json = JSON.stringify(bundle);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return `CR1:${btoa(binary)}`;
}

export function decodeSyncCode(raw: string): ExportBundle {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as ExportBundle;
    if (parsed.version !== 1 || !Array.isArray(parsed.sessions)) {
      throw new Error('Invalid JSON backup.');
    }
    return parsed;
  }
  if (!trimmed.startsWith('CR1:')) {
    throw new Error('Sync code must start with CR1: or be a JSON backup.');
  }
  const binary = atob(trimmed.slice(4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const json = new TextDecoder().decode(bytes);
  const parsed = JSON.parse(json) as ExportBundle;
  if (parsed.version !== 1 || !Array.isArray(parsed.sessions)) {
    throw new Error('Corrupted sync code.');
  }
  return parsed;
}

export async function clearAllData(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['sessions', 'squareStats', 'meta'], 'readwrite');
  await tx.objectStore('sessions').clear();
  await tx.objectStore('squareStats').clear();
  await tx.objectStore('meta').clear();
  await tx.done;
  safeStorageRemove(MIRROR_KEY);
  clearActiveGame();
}

// --- Named Local Checkpoints (survive full resets for safe testing & redo) ---

export function loadCheckpoints(): ProgressCheckpoint[] {
  const raw = safeStorageGet(CHECKPOINTS_KEY);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as ProgressCheckpoint[];
    return Array.isArray(list) ? list.sort((a, b) => b.createdAt - a.createdAt) : [];
  } catch {
    return [];
  }
}

export async function saveCheckpoint(name: string): Promise<ProgressCheckpoint> {
  const bundle = await exportAllData();
  const cp: ProgressCheckpoint = {
    id: crypto.randomUUID(),
    name: name.trim() || `Checkpoint ${new Date().toLocaleDateString()}`,
    createdAt: Date.now(),
    sessionsCount: bundle.sessions.length,
    bundle,
  };
  const existing = loadCheckpoints();
  const next = [cp, ...existing].slice(0, 12);
  safeStorageSet(CHECKPOINTS_KEY, JSON.stringify(next));
  return cp;
}

export async function restoreCheckpoint(id: string): Promise<ProgressCheckpoint | null> {
  const cp = loadCheckpoints().find((c) => c.id === id);
  if (!cp) return null;
  await importAllData(cp.bundle, true);
  clearActiveGame();
  return cp;
}

export function deleteCheckpoint(id: string): void {
  const next = loadCheckpoints().filter((c) => c.id !== id);
  safeStorageSet(CHECKPOINTS_KEY, JSON.stringify(next));
}

// --- Active In-Progress Game Auto-Save & Resume ---

export function saveActiveGame(snapshot: ActiveGameSnapshot): void {
  safeStorageSet(ACTIVE_GAME_KEY, JSON.stringify(snapshot));
}

export function loadActiveGame(): ActiveGameSnapshot | null {
  const raw = safeStorageGet(ACTIVE_GAME_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ActiveGameSnapshot;
    return parsed && parsed.fen && parsed.mode ? parsed : null;
  } catch {
    return null;
  }
}

export function clearActiveGame(): void {
  safeStorageRemove(ACTIVE_GAME_KEY);
}
