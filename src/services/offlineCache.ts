import * as SQLite from 'expo-sqlite';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('beyounge_ios_offline.db');
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS kv_cache (
          cache_key TEXT PRIMARY KEY NOT NULL,
          payload TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS pending_sync_ops (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          op_type TEXT NOT NULL,
          payload TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
      `);
      return db;
    })().catch((error) => {
      // A transient open failure must not disable caching for the whole session.
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

export const OfflineCache = {
  async setJson(key: string, value: unknown): Promise<void> {
    try {
      const db = await getDb();
      await db.runAsync(
        `INSERT INTO kv_cache (cache_key, payload, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(cache_key) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
        [key, JSON.stringify(value), Date.now()]
      );
    } catch {
      // Non-fatal cache write
    }
  },

  async getJson<T>(key: string): Promise<T | null> {
    try {
      const db = await getDb();
      const row = await db.getFirstAsync<{ payload: string }>(
        'SELECT payload FROM kv_cache WHERE cache_key = ?',
        [key]
      );
      if (!row?.payload) return null;
      return JSON.parse(row.payload) as T;
    } catch {
      return null;
    }
  },

  async enqueueSyncOp(opType: string, payload: unknown): Promise<void> {
    try {
      const db = await getDb();
      await db.runAsync(
        'INSERT INTO pending_sync_ops (op_type, payload, created_at) VALUES (?, ?, ?)',
        [opType, JSON.stringify(payload), Date.now()]
      );
    } catch {
      // Ignore SQLite queue failure
    }
  },

  async drainSyncOps(
    executor: (opType: string, payload: Record<string, unknown>) => Promise<void>
  ): Promise<number> {
    try {
      const db = await getDb();
      const rows = await db.getAllAsync<{ id: number; op_type: string; payload: string }>(
        'SELECT id, op_type, payload FROM pending_sync_ops ORDER BY id ASC LIMIT 25'
      );
      let drained = 0;
      for (const row of rows) {
        try {
          const parsed = JSON.parse(row.payload) as Record<string, unknown>;
          await executor(row.op_type, parsed);
          await db.runAsync('DELETE FROM pending_sync_ops WHERE id = ?', [row.id]);
          drained++;
        } catch {
          break;
        }
      }
      return drained;
    } catch {
      return 0;
    }
  },
};
