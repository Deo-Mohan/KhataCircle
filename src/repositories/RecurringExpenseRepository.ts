/**
 * KhataCircle — Recurring Expense Repository
 * Manages scheduled recurring group expenses (House Rent, Wi-Fi, Maid salary, Newspaper)
 */

import { DatabaseAdapter } from '../database/DatabaseAdapter';
import { RecurringExpense, SplitType } from '../types/index';
import { generateUUID } from '../utils/crypto';
import { dataEventHub } from '../core/DataEventHub';

interface RecurringExpenseRow {
  id: string;
  group_id: string;
  title: string;
  amount: number;
  payer_profile_id: string;
  category: string;
  split_type: string;
  day_of_month: number;
  is_active: number;
  last_processed_month: string | null;
  last_processed_expense_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export class RecurringExpenseRepository {
  constructor(private db: DatabaseAdapter) {}

  private mapRowToEntity(row: RecurringExpenseRow): RecurringExpense {
    return {
      id: row.id,
      groupId: row.group_id,
      title: row.title,
      amount: row.amount,
      payerProfileId: row.payer_profile_id,
      category: row.category,
      splitType: (row.split_type as SplitType) || 'equal',
      dayOfMonth: row.day_of_month,
      isActive: Boolean(row.is_active),
      lastProcessedMonth: row.last_processed_month || undefined,
      lastProcessedExpenseId: row.last_processed_expense_id || undefined,
      notes: row.notes || undefined,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async createRecurringExpense(data: {
    groupId: string;
    title: string;
    amount: number;
    payerProfileId: string;
    category?: string;
    splitType?: SplitType;
    dayOfMonth?: number;
    notes?: string;
  }): Promise<RecurringExpense> {
    if (data.amount <= 0) {
      throw new Error('Amount must be greater than zero');
    }
    if (!data.title.trim()) {
      throw new Error('Title is required');
    }

    const id = generateUUID();
    const now = new Date().toISOString();
    const day = Math.min(31, Math.max(1, data.dayOfMonth || 1));
    const category = data.category || 'Other';
    const splitType = data.splitType || 'equal';

    await this.db.run(
      `INSERT INTO recurring_expenses (
        id, group_id, title, amount, payer_profile_id, category, split_type, day_of_month, is_active, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        data.groupId,
        data.title.trim(),
        data.amount,
        data.payerProfileId,
        category,
        splitType,
        day,
        1,
        data.notes || null,
        now,
        now,
      ]
    );

    const created: RecurringExpense = {
      id,
      groupId: data.groupId,
      title: data.title.trim(),
      amount: data.amount,
      payerProfileId: data.payerProfileId,
      category,
      splitType,
      dayOfMonth: day,
      isActive: true,
      notes: data.notes || undefined,
      createdAt: now,
      updatedAt: now,
    };

    dataEventHub.emit('group_updated', { groupId: data.groupId });
    return created;
  }

  async getRecurringExpenses(groupId: string): Promise<RecurringExpense[]> {
    const rows = await this.db.all<RecurringExpenseRow>(
      `SELECT * FROM recurring_expenses WHERE group_id = ? ORDER BY day_of_month ASC, created_at DESC`,
      [groupId]
    );
    return rows.map((r) => this.mapRowToEntity(r));
  }

  async getAllActiveRecurringExpenses(): Promise<RecurringExpense[]> {
    const rows = await this.db.all<RecurringExpenseRow>(
      `SELECT * FROM recurring_expenses WHERE is_active = 1 ORDER BY day_of_month ASC`
    );
    return rows.map((r) => this.mapRowToEntity(r));
  }

  async getRecurringExpenseById(id: string): Promise<RecurringExpense | null> {
    const row = await this.db.get<RecurringExpenseRow>(
      `SELECT * FROM recurring_expenses WHERE id = ?`,
      [id]
    );
    return row ? this.mapRowToEntity(row) : null;
  }

  async updateRecurringExpense(
    id: string,
    updates: {
      title?: string;
      amount?: number;
      payerProfileId?: string;
      category?: string;
      splitType?: SplitType;
      dayOfMonth?: number;
      notes?: string;
    }
  ): Promise<RecurringExpense> {
    const existing = await this.getRecurringExpenseById(id);
    if (!existing) {
      throw new Error(`Recurring expense ${id} not found`);
    }

    const now = new Date().toISOString();
    const title = updates.title !== undefined ? updates.title.trim() : existing.title;
    const amount = updates.amount !== undefined ? updates.amount : existing.amount;
    const payerProfileId = updates.payerProfileId || existing.payerProfileId;
    const category = updates.category || existing.category;
    const splitType = updates.splitType || existing.splitType;
    const dayOfMonth =
      updates.dayOfMonth !== undefined
        ? Math.min(31, Math.max(1, updates.dayOfMonth))
        : existing.dayOfMonth;
    const notes = updates.notes !== undefined ? updates.notes : existing.notes;

    if (amount <= 0) {
      throw new Error('Amount must be greater than zero');
    }

    await this.db.run(
      `UPDATE recurring_expenses 
       SET title = ?, amount = ?, payer_profile_id = ?, category = ?, split_type = ?, day_of_month = ?, notes = ?, updated_at = ?
       WHERE id = ?`,
      [title, amount, payerProfileId, category, splitType, dayOfMonth, notes || null, now, id]
    );

    const updated = await this.getRecurringExpenseById(id);
    dataEventHub.emit('group_updated', { groupId: existing.groupId });
    return updated!;
  }

  async toggleActive(id: string, isActive: boolean): Promise<void> {
    const existing = await this.getRecurringExpenseById(id);
    if (!existing) return;

    const now = new Date().toISOString();
    await this.db.run(
      `UPDATE recurring_expenses SET is_active = ?, updated_at = ? WHERE id = ?`,
      [isActive ? 1 : 0, now, id]
    );

    dataEventHub.emit('group_updated', { groupId: existing.groupId });
  }

  async markProcessed(id: string, monthStr: string, expenseId: string): Promise<void> {
    const now = new Date().toISOString();
    await this.db.run(
      `UPDATE recurring_expenses SET last_processed_month = ?, last_processed_expense_id = ?, updated_at = ? WHERE id = ?`,
      [monthStr, expenseId, now, id]
    );
  }

  async deleteRecurringExpense(id: string): Promise<void> {
    const existing = await this.getRecurringExpenseById(id);
    if (!existing) return;

    await this.db.run(`DELETE FROM recurring_expenses WHERE id = ?`, [id]);
    dataEventHub.emit('group_updated', { groupId: existing.groupId });
  }
}
