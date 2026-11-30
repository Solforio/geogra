import { openDB, type IDBPDatabase } from 'idb';
import { migrateRecord } from '../core/stats/codec';
import type { SessionRecord } from '../core/stats/record';

const DB_NAME = 'geogra';
const DB_VERSION = 1;
const STORE = 'sessions';

let dbPromise: Promise<IDBPDatabase> | null = null;

/** One shared connection; a failed open is not cached, so a later call can retry. */
function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    const reset = () => {
      dbPromise = null;
    };
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      },
      blocking() {
        void dbPromise?.then((db) => db.close());
        reset();
      },
      terminated: reset,
    }).catch((e: unknown) => {
      reset();
      throw e;
    });
  }
  return dbPromise;
}

/** Drops the cached connection (tests simulate a page reload with this). */
export function resetHistoryForTests(): void {
  const open = dbPromise;
  dbPromise = null;
  void open?.then((db) => db.close()).catch(() => {});
}

/** Finished sessions, oldest first. `ok` is false when the storage cannot be used at all. */
export async function listSessions(): Promise<{ ok: boolean; sessions: SessionRecord[] }> {
  try {
    const rows: unknown[] = await (await getDb()).getAll(STORE);
    const sessions = rows
      .map(migrateRecord)
      .filter((r): r is SessionRecord => r !== null)
      .sort((a, b) => a.finishedAt - b.finishedAt);
    return { ok: true, sessions };
  } catch {
    return { ok: false, sessions: [] };
  }
}

export async function saveSession(r: SessionRecord): Promise<boolean> {
  try {
    await (await getDb()).put(STORE, r);
    return true;
  } catch {
    return false;
  }
}

/** Adds records whose id is not stored yet; `added` counts only those. */
export async function saveMany(rs: SessionRecord[]): Promise<{ added: number; ok: boolean }> {
  try {
    const db = await getDb();
    const tx = db.transaction(STORE, 'readwrite');
    let added = 0;
    for (const r of rs) {
      if ((await tx.store.getKey(r.id)) === undefined) {
        await tx.store.put(r);
        added++;
      }
    }
    await tx.done;
    return { added, ok: true };
  } catch {
    return { added: 0, ok: false };
  }
}

export async function clearHistory(): Promise<boolean> {
  try {
    await (await getDb()).clear(STORE);
    return true;
  } catch {
    return false;
  }
}
