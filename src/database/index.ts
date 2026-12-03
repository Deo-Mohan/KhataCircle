/**
 * KhataCircle — Database Initialization & Lifecycle
 */

import { DatabaseAdapter } from './DatabaseAdapter';
import { ExpoSQLiteAdapter, ExpoSQLiteDatabase } from './ExpoSQLiteAdapter';
import { MemoryDatabaseAdapter } from './MemoryDatabaseAdapter';
import { CREATE_TABLES_SQL } from './schema';

let defaultDatabase: DatabaseAdapter | null = null;

async function openPlatformDatabase(): Promise<DatabaseAdapter> {
  const isWebBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';

  // On native mobile (Android / iOS), persist directly in on-device SQLite via expo-sqlite
  if (!isWebBrowser) {
    try {
      const SQLite = await import('expo-sqlite');
      if (typeof SQLite.openDatabaseAsync === 'function') {
        const nativeDb = await SQLite.openDatabaseAsync('khatacircle.db');
        try {
          await nativeDb.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
        } catch {
          // Optional PRAGMA tuning
        }
        return new ExpoSQLiteAdapter(nativeDb as unknown as ExpoSQLiteDatabase);
      }
    } catch (err) {
      console.warn('expo-sqlite unavailable, falling back to MemoryDatabaseAdapter:', err);
    }
  }

  return new MemoryDatabaseAdapter();
}

export async function initializeDatabase(customAdapter?: DatabaseAdapter): Promise<DatabaseAdapter> {
  const isTest = typeof process !== 'undefined' && process.env?.NODE_ENV === 'test';
  const g = globalThis as any;
  if (!customAdapter && !isTest && (defaultDatabase || g.__khatacircle_db)) {
    return defaultDatabase || g.__khatacircle_db;
  }

  const db = customAdapter || (isTest ? new MemoryDatabaseAdapter() : await openPlatformDatabase());
  await db.exec(CREATE_TABLES_SQL);

  // Safe additive migrations for existing tables
  try {
    await db.run(`ALTER TABLE local_profiles ADD COLUMN short_id TEXT;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE local_profiles ADD COLUMN profile_type TEXT DEFAULT 'PERSONAL';`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE local_profiles ADD COLUMN device_id TEXT;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE local_profiles ADD COLUMN settlement_engine TEXT DEFAULT 'classic';`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE local_profiles ADD COLUMN default_split_method TEXT DEFAULT 'equal';`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE local_profiles ADD COLUMN currency TEXT DEFAULT 'INR';`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE local_profiles ADD COLUMN currency_symbol TEXT DEFAULT '₹';`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE groups ADD COLUMN open_join_enabled INTEGER DEFAULT 0;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE groups ADD COLUMN is_deleted INTEGER DEFAULT 0;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE groups ADD COLUMN cycle_budget REAL;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE personal_transactions ADD COLUMN is_deleted INTEGER DEFAULT 0;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE personal_transactions ADD COLUMN deleted_at TEXT;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE personal_transactions ADD COLUMN deleted_by TEXT;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE personal_transactions ADD COLUMN deletion_reason TEXT;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE expenses ADD COLUMN is_deleted INTEGER DEFAULT 0;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE expenses ADD COLUMN deleted_at TEXT;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE expenses ADD COLUMN deleted_by TEXT;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE expenses ADD COLUMN deletion_reason TEXT;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE expenses ADD COLUMN category TEXT DEFAULT 'Other';`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE expenses ADD COLUMN is_edited INTEGER DEFAULT 0;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE personal_transactions ADD COLUMN is_edited INTEGER DEFAULT 0;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE personal_transactions ADD COLUMN is_calculated INTEGER DEFAULT 0;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE personal_transactions ADD COLUMN calculated_at TEXT;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE customers ADD COLUMN is_pinned INTEGER DEFAULT 0;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE customers ADD COLUMN avatar_url TEXT;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE local_profiles ADD COLUMN avatar_url TEXT;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE customers ADD COLUMN pinned_at TEXT;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE groups ADD COLUMN is_pinned INTEGER DEFAULT 0;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`ALTER TABLE groups ADD COLUMN pinned_at TEXT;`);
  } catch {
    // Column already exists
  }
  try {
    await db.run(`CREATE TABLE IF NOT EXISTS transaction_edits (
      id TEXT PRIMARY KEY NOT NULL,
      transaction_id TEXT NOT NULL,
      previous_amount REAL NOT NULL,
      previous_type TEXT NOT NULL,
      previous_date TEXT NOT NULL,
      previous_note TEXT,
      edited_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (transaction_id) REFERENCES personal_transactions(id) ON DELETE CASCADE
    );`);
  } catch {
    // Table already exists
  }

  if (!customAdapter && !isTest) {
    defaultDatabase = db;
    g.__khatacircle_db = db;
  }
  return db;
}

export function getDatabase(): DatabaseAdapter {
  if (!defaultDatabase) {
    throw new Error('Database not initialized. Call initializeDatabase() first.');
  }
  return defaultDatabase;
}

