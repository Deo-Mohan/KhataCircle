/**
 * KhataCircle — Expo SQLite Database Adapter
 * Bridges with native Expo SQLite (expo-sqlite) when running on mobile devices.
 */

import { DatabaseAdapter } from './DatabaseAdapter';

export interface ExpoSQLiteDatabase {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...params: unknown[]): Promise<{ changes: number; lastInsertRowId: number }>;
  getFirstAsync<T>(sql: string, ...params: unknown[]): Promise<T | null>;
  getAllAsync<T>(sql: string, ...params: unknown[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
  closeAsync(): Promise<void>;
}

function sanitizeParams(params: unknown[]): unknown[] {
  return params.map((p) => (p === undefined ? null : p));
}

export class ExpoSQLiteAdapter implements DatabaseAdapter {
  private db: ExpoSQLiteDatabase;
  private inTransaction = false;

  constructor(db: ExpoSQLiteDatabase) {
    this.db = db;
  }

  async exec(sql: string): Promise<void> {
    await this.db.execAsync(sql);
  }

  async run(sql: string, params: unknown[] = []): Promise<{ changes: number; lastInsertRowId: number }> {
    return this.db.runAsync(sql, ...sanitizeParams(params));
  }

  async get<T>(sql: string, params: unknown[] = []): Promise<T | null> {
    return this.db.getFirstAsync<T>(sql, ...sanitizeParams(params));
  }

  async all<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    return this.db.getAllAsync<T>(sql, ...sanitizeParams(params));
  }

  async transaction<T>(action: (tx: DatabaseAdapter) => Promise<T>): Promise<T> {
    if (this.inTransaction) {
      return action(this);
    }

    this.inTransaction = true;
    try {
      let result!: T;
      await this.db.withTransactionAsync(async () => {
        result = await action(this);
      });
      return result;
    } finally {
      this.inTransaction = false;
    }
  }

  async close(): Promise<void> {
    await this.db.closeAsync();
  }
}

