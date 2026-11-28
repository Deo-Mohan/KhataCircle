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
  withTransactionAsync<T>(task: () => Promise<T>): Promise<T>;
  closeAsync(): Promise<void>;
}

export class ExpoSQLiteAdapter implements DatabaseAdapter {
  private db: ExpoSQLiteDatabase;

  constructor(db: ExpoSQLiteDatabase) {
    this.db = db;
  }

  async exec(sql: string): Promise<void> {
    await this.db.execAsync(sql);
  }

  async run(sql: string, params: unknown[] = []): Promise<{ changes: number; lastInsertRowId: number }> {
    return this.db.runAsync(sql, ...params);
  }

  async get<T>(sql: string, params: unknown[] = []): Promise<T | null> {
    return this.db.getFirstAsync<T>(sql, ...params);
  }

  async all<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    return this.db.getAllAsync<T>(sql, ...params);
  }

  async transaction<T>(action: (tx: DatabaseAdapter) => Promise<T>): Promise<T> {
    return this.db.withTransactionAsync(async () => {
      return action(this);
    });
  }

  async close(): Promise<void> {
    await this.db.closeAsync();
  }
}

