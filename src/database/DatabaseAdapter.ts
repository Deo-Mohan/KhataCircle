/**
 * KhataCircle — Database Adapter Interface
 * Decouples the application and repositories from physical database drivers.
 * Allows seamless switching between Expo SQLite, SQLite on Android/iOS, and test in-memory databases.
 */

export interface DatabaseAdapter {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: unknown[]): Promise<{ changes: number; lastInsertRowId: number }>;
  get<T>(sql: string, params?: unknown[]): Promise<T | null>;
  all<T>(sql: string, params?: unknown[]): Promise<T[]>;
  transaction<T>(action: (tx: DatabaseAdapter) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

