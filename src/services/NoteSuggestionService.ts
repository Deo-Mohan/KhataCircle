/**
 * KhataCircle — Frequent Note Suggestion Service
 * Tracks user-entered transaction/expense notes and returns up to 3 top suggestions.
 * Rule: A suggestion only appears once that same note has been added MORE than 5 times (> 5, i.e. >= 6).
 */

import { DatabaseAdapter } from '../database/DatabaseAdapter';

export interface FrequentNoteSuggestion {
  note: string;
  count: number;
  lastUsedAt: string;
}

export interface RawNoteRecord {
  note?: string | null;
  usedAt?: string | null;
}

export interface FrequentAmountSuggestion {
  amount: number;
  count: number;
  lastUsedAt: string;
}

export interface RawAmountRecord {
  amount?: number | null;
  usedAt?: string | null;
}

export const FREQUENT_NOTE_MIN_EXCLUSIVE = 5; // Must be strictly > 5 (6+ times)
export const FREQUENT_NOTE_MAX_SUGGESTIONS = 3;
export const FREQUENT_AMOUNT_MIN_EXCLUSIVE = 1; // Appears once added 2+ times
export const FREQUENT_AMOUNT_MAX_SUGGESTIONS = 3;

export class NoteSuggestionService {
  constructor(private db: DatabaseAdapter) {}

  /**
   * Pure aggregation helper: normalizes whitespace & casing while preserving most recent casing.
   * Returns top `limit` (default 3) notes whose count is strictly greater than `minExclusive` (default 5).
   */
  static computeFrequentNotes(
    records: RawNoteRecord[],
    options?: { minExclusive?: number; limit?: number }
  ): FrequentNoteSuggestion[] {
    const minExclusive = options?.minExclusive ?? FREQUENT_NOTE_MIN_EXCLUSIVE;
    const limit = options?.limit ?? FREQUENT_NOTE_MAX_SUGGESTIONS;

    const buckets = new Map<
      string,
      { note: string; count: number; lastUsedAt: string; lastUsedMs: number }
    >();

    for (const rec of records) {
      const cleaned = (rec.note || '').trim().replace(/\s+/g, ' ');
      if (!cleaned) continue;

      const key = cleaned.toLowerCase();
      const usedAt = rec.usedAt || '';
      const usedMs = usedAt ? new Date(usedAt).getTime() || 0 : 0;

      const existing = buckets.get(key);
      if (!existing) {
        buckets.set(key, {
          note: cleaned,
          count: 1,
          lastUsedAt: usedAt,
          lastUsedMs: usedMs,
        });
      } else {
        existing.count += 1;
        if (usedMs >= existing.lastUsedMs) {
          existing.lastUsedMs = usedMs;
          existing.lastUsedAt = usedAt;
          existing.note = cleaned; // keep latest formatting
        }
      }
    }

    return Array.from(buckets.values())
      .filter((entry) => entry.count > minExclusive)
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return b.lastUsedMs - a.lastUsedMs;
      })
      .slice(0, limit)
      .map(({ note, count, lastUsedAt }) => ({ note, count, lastUsedAt }));
  }

  /**
   * Top 3 frequent notes from active Personal Khata transactions (added > 5 times)
   */
  async getPersonalNoteSuggestions(limit = FREQUENT_NOTE_MAX_SUGGESTIONS): Promise<FrequentNoteSuggestion[]> {
    const rows = await this.db.all<{ note?: string | null; transaction_date?: string | null; created_at?: string | null }>(
      `SELECT note, transaction_date, created_at FROM personal_transactions WHERE (is_deleted IS NULL OR is_deleted = 0)`
    );

    return NoteSuggestionService.computeFrequentNotes(
      rows.map((r) => ({
        note: r.note,
        usedAt: r.created_at || r.transaction_date || '',
      })),
      { minExclusive: FREQUENT_NOTE_MIN_EXCLUSIVE, limit }
    );
  }

  /**
   * Top 3 frequent notes/descriptions from active Circle group expenses (added > 5 times)
   */
  async getGroupNoteSuggestions(limit = FREQUENT_NOTE_MAX_SUGGESTIONS): Promise<FrequentNoteSuggestion[]> {
    const rows = await this.db.all<{ description?: string | null; expense_date?: string | null; created_at?: string | null }>(
      `SELECT description, expense_date, created_at FROM expenses WHERE (is_deleted IS NULL OR is_deleted = 0) AND (is_reversed IS NULL OR is_reversed = 0)`
    );

    return NoteSuggestionService.computeFrequentNotes(
      rows.map((r) => ({
        note: r.description,
        usedAt: r.created_at || r.expense_date || '',
      })),
      { minExclusive: FREQUENT_NOTE_MIN_EXCLUSIVE, limit }
    );
  }

  /**
   * Pure aggregation helper for frequently logged money amounts.
   * Returns top `limit` (default 3) positive amounts whose count > `minExclusive` (default 1, i.e. 2+ times).
   */
  static computeFrequentAmounts(
    records: RawAmountRecord[],
    options?: { minExclusive?: number; limit?: number }
  ): FrequentAmountSuggestion[] {
    const minExclusive = options?.minExclusive ?? FREQUENT_AMOUNT_MIN_EXCLUSIVE;
    const limit = options?.limit ?? FREQUENT_AMOUNT_MAX_SUGGESTIONS;

    const buckets = new Map<
      number,
      { amount: number; count: number; lastUsedAt: string; lastUsedMs: number }
    >();

    for (const rec of records) {
      const raw = Number(rec.amount);
      if (!Number.isFinite(raw) || raw <= 0) continue;

      const paiseKey = Math.round(raw * 100);
      if (paiseKey <= 0) continue;
      const normalizedAmount = paiseKey / 100;

      const usedAt = rec.usedAt || '';
      const usedMs = usedAt ? new Date(usedAt).getTime() || 0 : 0;

      const existing = buckets.get(paiseKey);
      if (!existing) {
        buckets.set(paiseKey, {
          amount: normalizedAmount,
          count: 1,
          lastUsedAt: usedAt,
          lastUsedMs: usedMs,
        });
      } else {
        existing.count += 1;
        if (usedMs >= existing.lastUsedMs) {
          existing.lastUsedMs = usedMs;
          existing.lastUsedAt = usedAt;
        }
      }
    }

    return Array.from(buckets.values())
      .filter((entry) => entry.count > minExclusive)
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return b.lastUsedMs - a.lastUsedMs;
      })
      .slice(0, limit)
      .map(({ amount, count, lastUsedAt }) => ({ amount, count, lastUsedAt }));
  }

  /**
   * Top 3 frequent amounts from active Personal Khata transactions
   */
  async getPersonalAmountSuggestions(
    limit = FREQUENT_AMOUNT_MAX_SUGGESTIONS
  ): Promise<FrequentAmountSuggestion[]> {
    const rows = await this.db.all<{
      amount?: number | null;
      transaction_date?: string | null;
      created_at?: string | null;
    }>(
      `SELECT amount, transaction_date, created_at FROM personal_transactions WHERE (is_deleted IS NULL OR is_deleted = 0)`
    );

    return NoteSuggestionService.computeFrequentAmounts(
      rows.map((r) => ({
        amount: r.amount,
        usedAt: r.created_at || r.transaction_date || '',
      })),
      { minExclusive: FREQUENT_AMOUNT_MIN_EXCLUSIVE, limit }
    );
  }

  /**
   * Top 3 frequent amounts from active Circle group expenses
   */
  async getGroupAmountSuggestions(
    limit = FREQUENT_AMOUNT_MAX_SUGGESTIONS
  ): Promise<FrequentAmountSuggestion[]> {
    const rows = await this.db.all<{
      total_amount?: number | null;
      expense_date?: string | null;
      created_at?: string | null;
    }>(
      `SELECT total_amount, expense_date, created_at FROM expenses WHERE (is_deleted IS NULL OR is_deleted = 0) AND (is_reversed IS NULL OR is_reversed = 0)`
    );

    return NoteSuggestionService.computeFrequentAmounts(
      rows.map((r) => ({
        amount: r.total_amount,
        usedAt: r.created_at || r.expense_date || '',
      })),
      { minExclusive: FREQUENT_AMOUNT_MIN_EXCLUSIVE, limit }
    );
  }
}
