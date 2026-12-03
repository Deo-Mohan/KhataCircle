/**
 * KhataCircle — In-Memory Database Adapter
 * Used for automated unit testing, CI, and fallback runtime simulation.
 * Implements full DatabaseAdapter interface with transactional consistency.
 */

import { DatabaseAdapter } from './DatabaseAdapter';

interface TableRow {
  [column: string]: unknown;
}

export class MemoryDatabaseAdapter implements DatabaseAdapter {
  private tables: Map<string, TableRow[]> = new Map();
  private inTransaction = false;
  private transactionSnapshot: Map<string, string> | null = null;
  private isTest = typeof process !== 'undefined' && process.env?.NODE_ENV === 'test';

  constructor() {
    if (!this.isTest) {
      const g = globalThis as any;
      if (!g.__khatacircle_global_tables) {
        g.__khatacircle_global_tables = new Map<string, TableRow[]>();
      }
      this.tables = g.__khatacircle_global_tables;
      this.loadFromStorage();
    }
  }

  private loadFromStorage(): void {
    if (this.isTest) return;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem('khatacircle_db_tables');
        if (raw) {
          const parsed = JSON.parse(raw);
          for (const [k, v] of Object.entries(parsed)) {
            if (Array.isArray(v) && (!this.tables.has(k) || this.tables.get(k)!.length === 0)) {
              this.tables.set(k.toLowerCase(), v);
            }
          }
        }
      }
    } catch {
      // ignore
    }
  }

  private persistToStorage(): void {
    if (this.isTest) return;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const obj: Record<string, TableRow[]> = {};
        for (const [k, v] of this.tables.entries()) {
          obj[k] = v;
        }
        window.localStorage.setItem('khatacircle_db_tables', JSON.stringify(obj));
      }
    } catch {
      // ignore
    }
  }

  async exec(sql: string): Promise<void> {
    const statements = sql
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0);

    for (const statement of statements) {
      if (statement.toUpperCase().startsWith('CREATE TABLE')) {
        const match = statement.match(/CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+([a-zA-Z0-9_]+)/i);
        if (match && match[1]) {
          const tableName = match[1].toLowerCase();
          if (!this.tables.has(tableName)) {
            this.tables.set(tableName, []);
          }
        }
      }
    }
  }

  async run(sql: string, params: unknown[] = []): Promise<{ changes: number; lastInsertRowId: number }> {
    const cleanSql = sql.trim();
    const upperSql = cleanSql.toUpperCase();

    // INSERT INTO table (col1, col2) VALUES (?, ?)
    if (upperSql.startsWith('INSERT INTO') || upperSql.startsWith('INSERT OR REPLACE INTO')) {
      const match = cleanSql.match(/INSERT(?:\s+OR\s+REPLACE)?\s+INTO\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)/i);
      if (match && match[1] && match[2]) {
        const tableName = match[1].toLowerCase();
        const columns = match[2].split(',').map(c => c.trim().toLowerCase());
        const rawValues = match[3] ? match[3].split(',').map(v => v.trim()) : [];
        const table = this.tables.get(tableName) || [];

        const row: TableRow = {};
        let pIdx = 0;
        columns.forEach((col, idx) => {
          const valExpr = rawValues[idx];
          if (valExpr === '?') {
            row[col] = params[pIdx++];
          } else if (valExpr && valExpr.startsWith("'") && valExpr.endsWith("'")) {
            row[col] = valExpr.slice(1, -1);
          } else if (valExpr && !isNaN(Number(valExpr))) {
            row[col] = Number(valExpr);
          } else {
            row[col] = params[pIdx++];
          }
        });

        // Check if row with primary key 'id' already exists (for INSERT OR REPLACE or UPSERT)
        if (row['id']) {
          const existingIdx = table.findIndex(r => r['id'] === row['id']);
          if (existingIdx >= 0) {
            table[existingIdx] = { ...table[existingIdx], ...row };
          } else {
            table.push(row);
          }
        } else {
          table.push(row);
        }

        this.tables.set(tableName, table);
        this.persistToStorage();
        return { changes: 1, lastInsertRowId: table.length };
      }
    }

    // UPDATE table SET col1 = ?, col2 = 'val' WHERE id = ?
    if (upperSql.startsWith('UPDATE')) {
      const match = cleanSql.match(/UPDATE\s+([a-zA-Z0-9_]+)\s+SET\s+([\s\S]+?)(?:\s+WHERE\s+([\s\S]+))?$/i);
      if (match && match[1] && match[2]) {
        const tableName = match[1].toLowerCase();
        const setClause = match[2];
        const whereClause = match[3];
        const table = this.tables.get(tableName) || [];

        const setAssignments = setClause.split(/,(?![^(]*\))/).map(s => s.trim());
        let changes = 0;

        const updateData: TableRow = {};
        let paramIdx = 0;

        for (const assignment of setAssignments) {
          const parts = assignment.split('=');
          const colName = parts[0]?.trim().toLowerCase();
          const expr = parts[1]?.trim();
          if (!colName || !expr) continue;

          if (expr === '?') {
            updateData[colName] = params[paramIdx++];
          } else if (expr.toLowerCase().startsWith('coalesce(')) {
            // COALESCE(?, col_name)
            const paramVal = params[paramIdx++];
            updateData[colName] = { __coalesce: true, val: paramVal !== null ? paramVal : undefined };
          } else if (expr.toUpperCase() === 'NULL') {
            updateData[colName] = null;
          } else if (expr.startsWith("'") && expr.endsWith("'")) {
            updateData[colName] = expr.slice(1, -1);
          } else if (!isNaN(Number(expr))) {
            updateData[colName] = Number(expr);
          } else {
            updateData[colName] = expr;
          }
        }

        for (let i = 0; i < table.length; i++) {
          const row = table[i];
          if (!row) continue;
          let matches = true;

          if (whereClause) {
            const whereColMatch = whereClause.match(/([a-zA-Z0-9_]+)\s*=\s*\?/i);
            if (whereColMatch && whereColMatch[1]) {
              const whereCol = whereColMatch[1].toLowerCase();
              const whereVal = params[paramIdx];
              matches = row[whereCol] === whereVal;
            }
          }

          if (matches) {
            const finalUpdate: TableRow = {};
            for (const [k, v] of Object.entries(updateData)) {
              if (v && typeof v === 'object' && '__coalesce' in (v as Record<string, unknown>)) {
                const coalesceVal = (v as Record<string, unknown>)['val'];
                finalUpdate[k] = coalesceVal !== null && coalesceVal !== undefined ? coalesceVal : row[k];
              } else {
                finalUpdate[k] = v;
              }
            }
            table[i] = { ...row, ...finalUpdate };
            changes++;
          }
        }

        this.tables.set(tableName, table);
        this.persistToStorage();
        return { changes, lastInsertRowId: 0 };
      }
    }

    // DELETE FROM table WHERE col = ?
    if (upperSql.startsWith('DELETE FROM')) {
      const match = cleanSql.match(/DELETE\s+FROM\s+([a-zA-Z0-9_]+)(?:\s+WHERE\s+(.+))?$/i);
      if (match && match[1]) {
        const tableName = match[1].toLowerCase();
        const whereClause = match[2];
        const table = this.tables.get(tableName) || [];
        const initialLen = table.length;

        if (!whereClause) {
          this.tables.set(tableName, []);
          this.persistToStorage();
          return { changes: initialLen, lastInsertRowId: 0 };
        }

        const whereColMatch = whereClause.match(/([a-zA-Z0-9_]+)\s*=\s*\?/i);
        if (whereColMatch && whereColMatch[1]) {
          const whereCol = whereColMatch[1].toLowerCase();
          const whereVal = params[0];
          const filtered = table.filter(r => r[whereCol] !== whereVal);
          this.tables.set(tableName, filtered);
          this.persistToStorage();
          return { changes: initialLen - filtered.length, lastInsertRowId: 0 };
        }
      }
    }

    return { changes: 0, lastInsertRowId: 0 };
  }

  async get<T>(sql: string, params: unknown[] = []): Promise<T | null> {
    const results = await this.all<T>(sql, params);
    return results.length > 0 && results[0] !== undefined ? results[0] : null;
  }

  async all<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const cleanSql = sql.trim();
    const match = cleanSql.match(
      /SELECT\s+([\s\S]+?)\s+FROM\s+([a-zA-Z0-9_]+)(?:\s+(?:AS\s+)?([a-zA-Z0-9_]+))?(?:\s+WHERE\s+([\s\S]+?))?(?:\s+ORDER\s+BY\s+([\s\S]+?))?(?:\s+LIMIT\s+(\d+|\?))?$/i
    );

    if (!match || !match[2]) {
      return [];
    }

    const tableName = match[2].toLowerCase();
    const whereClause = match[4];
    const orderByClause = match[5];
    const limitClause = match[6];
    const table = this.tables.get(tableName) || [];

    let filtered = [...table];
    let pIdx = 0;

    if (whereClause) {
      // Support basic WHERE col1 = ? AND col2 = ?
      const conditions = whereClause.split(/\s+AND\s+/i);

      for (const cond of conditions) {
        const condMatch = cond.match(/([a-zA-Z0-9_]+)\s*(=|!=|<|>)\s*(\?|'[^']*'|\d+)/i);
        if (condMatch && condMatch[1] && condMatch[2]) {
          const col = condMatch[1].toLowerCase();
          const op = condMatch[2];
          const rawVal = condMatch[3];
          let val: unknown;

          if (rawVal === '?') {
            val = params[pIdx++];
          } else if (rawVal && rawVal.startsWith("'") && rawVal.endsWith("'")) {
            val = rawVal.slice(1, -1);
          } else {
            val = Number(rawVal);
          }

          filtered = filtered.filter(row => {
            const cellVal = row[col];
            if (op === '=') {
              if (Number(val) === 0) {
                return !cellVal || Number(cellVal) === 0 || cellVal === false;
              }
              if (Number(val) === 1) {
                return Number(cellVal) === 1 || cellVal === true;
              }
              return cellVal === val;
            }
            if (op === '!=') return cellVal !== val;
            if (op === '>') return Number(cellVal) > Number(val);
            if (op === '<') return Number(cellVal) < Number(val);
            return true;
          });
        }
      }
    }

    if (orderByClause) {
      const orderSpecs = orderByClause
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
        .map(part => {
          const tokens = part.split(/\s+/);
          return {
            col: (tokens[0] || '').toLowerCase(),
            isDesc: tokens[1]?.toUpperCase() === 'DESC',
          };
        })
        .filter(spec => spec.col.length > 0);

      if (orderSpecs.length > 0) {
        filtered.sort((a, b) => {
          for (const spec of orderSpecs) {
            const valA = a[spec.col];
            const valB = b[spec.col];
            if (valA === valB) continue;
            if (valA === undefined || valA === null) return 1;
            if (valB === undefined || valB === null) return -1;
            if (typeof valA === 'string' && typeof valB === 'string') {
              const cmp = spec.isDesc ? valB.localeCompare(valA) : valA.localeCompare(valB);
              if (cmp !== 0) return cmp;
            } else {
              const cmp = spec.isDesc
                ? Number(valB) - Number(valA)
                : Number(valA) - Number(valB);
              if (cmp !== 0) return cmp;
            }
          }
          return 0;
        });
      }
    }

    let limit: number | undefined;
    if (limitClause) {
      if (limitClause === '?') {
        limit = params[pIdx++] as number;
      } else {
        limit = parseInt(limitClause, 10);
      }
    }

    if (limit !== undefined && !isNaN(limit)) {
      filtered = filtered.slice(0, limit);
    }

    return filtered as unknown as T[];
  }

  async transaction<T>(action: (tx: DatabaseAdapter) => Promise<T>): Promise<T> {
    if (this.inTransaction) {
      return action(this);
    }

    this.inTransaction = true;
    this.transactionSnapshot = new Map();
    for (const [key, val] of this.tables.entries()) {
      this.transactionSnapshot.set(key, JSON.stringify(val));
    }

    try {
      const result = await action(this);
      this.inTransaction = false;
      this.transactionSnapshot = null;
      return result;
    } catch (err) {
      // Rollback
      if (this.transactionSnapshot) {
        this.tables.clear();
        for (const [key, val] of this.transactionSnapshot.entries()) {
          this.tables.set(key, JSON.parse(val));
        }
      }
      this.inTransaction = false;
      this.transactionSnapshot = null;
      throw err;
    }
  }

  async close(): Promise<void> {
    this.tables.clear();
  }
}
