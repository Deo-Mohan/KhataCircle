/**
 * KhataCircle — Expense Repository (Phase 4 Multi-User & Social Edition)
 * Deterministic multi-participant splits, cycle aggregation, controlled edits, and soft reversals.
 */

import { DatabaseAdapter } from '../database/DatabaseAdapter';
import { GroupExpense, ExpenseParticipant, SplitType, SyncStatus, ExpenseEdit } from '../types/index';
import { generateUUID } from '../utils/crypto';
import { SyncQueueRepository } from './SyncQueueRepository';
import { dataEventHub } from '../core/DataEventHub';

export class ExpenseRepository {
  constructor(
    private db: DatabaseAdapter,
    private syncQueue?: SyncQueueRepository
  ) {}

  async createExpense(data: {
    cycleId: string;
    payerProfileId: string;
    totalAmount: number;
    description: string;
    expenseDate?: string;
    shopBusinessName?: string;
    locationAddress?: string;
    splitType?: SplitType;
    category?: string;
    participantProfileIds?: string[];
    participantsWithShares?: Array<{ profileId: string; allocatedShare: number; isManualOverride?: boolean }>;
    originDeviceId?: string;
  }): Promise<{ expense: GroupExpense; participants: ExpenseParticipant[] }> {
    if (data.totalAmount <= 0) {
      throw new Error('Total amount must be greater than zero');
    }

    // Check that cycle is active (immutable closed cycle protection)
    const cycle = await this.db.get<{ group_id: string; status: string; total_spending: number }>(
      `SELECT group_id, status, total_spending FROM expense_cycles WHERE id = ?`,
      [data.cycleId]
    );
    if (!cycle) {
      throw new Error(`Cycle ${data.cycleId} not found`);
    }
    if (cycle.status === 'archived') {
      throw new Error('Cannot add expenses to an archived/closed cycle. Historical cycles are immutable.');
    }

    const now = new Date().toISOString();
    const expenseId = generateUUID();
    const splitType = data.splitType || 'equal';

    let participants: ExpenseParticipant[] = [];

    if (data.participantsWithShares && data.participantsWithShares.length > 0) {
      participants = data.participantsWithShares.map(p => ({
        id: generateUUID(),
        expenseId,
        profileId: p.profileId,
        allocatedShare: p.allocatedShare,
        isManualOverride: p.isManualOverride || false,
        createdAt: now,
        updatedAt: now
      }));
    } else if (data.participantProfileIds && data.participantProfileIds.length > 0) {
      const count = data.participantProfileIds.length;
      const baseShare = Math.floor((data.totalAmount * 100) / count) / 100;
      let remainderPaisa = Math.round((data.totalAmount - (baseShare * count)) * 100);

      participants = data.participantProfileIds.map((pId) => {
        let allocated = baseShare;
        if (remainderPaisa > 0) {
          allocated = Math.round((allocated + 0.01) * 100) / 100;
          remainderPaisa--;
        }

        return {
          id: generateUUID(),
          expenseId,
          profileId: pId,
          allocatedShare: allocated,
          isManualOverride: false,
          createdAt: now,
          updatedAt: now
        };
      });
    } else {
      throw new Error('At least one participant must be included in the expense');
    }

    const expense: GroupExpense = {
      id: expenseId,
      cycleId: data.cycleId,
      payerProfileId: data.payerProfileId,
      totalAmount: data.totalAmount,
      description: data.description.trim(),
      expenseDate: data.expenseDate || now,
      shopBusinessName: data.shopBusinessName?.trim(),
      locationAddress: data.locationAddress?.trim(),
      splitType,
      isReversed: false,
      version: 1,
      syncStatus: 'pending',
      originDeviceId: data.originDeviceId,
      createdAt: now,
      updatedAt: now
    };

    await this.db.transaction(async (adapter) => {
      // 1. Insert expense
      await adapter.run(
        `INSERT INTO expenses (id, cycle_id, payer_profile_id, total_amount, description, expense_date, shop_business_name, location_address, split_type, category, is_reversed, version, sync_status, origin_device_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          expense.id,
          expense.cycleId,
          expense.payerProfileId,
          expense.totalAmount,
          expense.description,
          expense.expenseDate,
          expense.shopBusinessName || null,
          expense.locationAddress || null,
          expense.splitType,
          expense.category || data.category || 'Other',
          0,
          expense.version,
          expense.syncStatus,
          expense.originDeviceId || null,
          expense.createdAt,
          expense.updatedAt
        ]
      );

      // 2. Insert participants
      for (const p of participants) {
        await adapter.run(
          `INSERT INTO expense_participants (id, expense_id, profile_id, allocated_share, is_manual_override, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [p.id, p.expenseId, p.profileId, p.allocatedShare, p.isManualOverride ? 1 : 0, p.createdAt, p.updatedAt]
        );
      }

      // 3. Update cycle total spending
      const newTotal = (cycle.total_spending || 0) + expense.totalAmount;
      await adapter.run(
        `UPDATE expense_cycles SET total_spending = ?, updated_at = ? WHERE id = ?`,
        [newTotal, now, expense.cycleId]
      );
    });

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'CREATE',
        entityType: 'expense',
        entityId: expense.id,
        payload: {
          ...expense,
          participants
        },
        version: expense.version
      });
    }

    dataEventHub.emit('expenses:changed', {
      groupId: cycle.group_id,
      cycleId: expense.cycleId,
      expenseId: expense.id
    });
    dataEventHub.emit('cycles:changed', {
      groupId: cycle.group_id,
      cycleId: expense.cycleId
    });

    return { expense, participants };
  }

  /**
   * Scoped lookup of expense participants for a given set of expense IDs,
   * avoiding full-table scans on expense_participants.
   */
  async getParticipantsForExpenses(expenseIds: string[]): Promise<ExpenseParticipant[]> {
    if (!expenseIds || expenseIds.length === 0) return [];
    const groups = await Promise.all(
      expenseIds.map((expId) =>
        this.db.all<any>(`SELECT * FROM expense_participants WHERE expense_id = ?`, [expId])
      )
    );
    return groups.flat().map((p) => ({
      id: p.id,
      expenseId: p.expenseId || p.expense_id,
      profileId: p.profileId || p.profile_id,
      allocatedShare: Number(p.allocatedShare !== undefined ? p.allocatedShare : p.allocated_share) || 0,
      isManualOverride: p.isManualOverride !== undefined ? p.isManualOverride : p.is_manual_override === 1,
      createdAt: p.createdAt || p.created_at || '',
      updatedAt: p.updatedAt || p.updated_at || '',
    }));
  }

  async getExpenseById(id: string): Promise<{ expense: GroupExpense; participants: ExpenseParticipant[] } | null> {
    const r = await this.db.get<{
      id: string;
      cycle_id: string;
      payer_profile_id: string;
      total_amount: number;
      description: string;
      expense_date: string;
      shop_business_name?: string;
      location_address?: string;
      split_type: SplitType;
      is_reversed: number;
      reversed_at?: string;
      reversed_by?: string;
      reversal_reason?: string;
      version: number;
      sync_status: SyncStatus;
      origin_device_id?: string;
      created_at: string;
      updated_at: string;
    }>(`SELECT * FROM expenses WHERE id = ?`, [id]);

    if (!r) return null;

    const expense: GroupExpense = {
      id: r.id,
      cycleId: r.cycle_id,
      payerProfileId: r.payer_profile_id,
      totalAmount: r.total_amount,
      description: r.description,
      expenseDate: r.expense_date,
      shopBusinessName: r.shop_business_name,
      locationAddress: r.location_address,
      splitType: r.split_type,
      isEdited: (r as any).is_edited === 1,
      isReversed: r.is_reversed === 1,
      reversedAt: r.reversed_at,
      reversedBy: r.reversed_by,
      reversalReason: r.reversal_reason,
      version: r.version,
      syncStatus: r.sync_status,
      originDeviceId: r.origin_device_id,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };

    const pRows = await this.db.all<{
      id: string;
      expense_id: string;
      profile_id: string;
      allocated_share: number;
      is_manual_override: number;
      created_at: string;
      updated_at: string;
    }>(`SELECT * FROM expense_participants WHERE expense_id = ?`, [id]);

    const participants: ExpenseParticipant[] = pRows.map(p => ({
      id: p.id,
      expenseId: p.expense_id,
      profileId: p.profile_id,
      allocatedShare: p.allocated_share,
      isManualOverride: p.is_manual_override === 1,
      createdAt: p.created_at,
      updatedAt: p.updated_at
    }));

    return { expense, participants };
  }

  async getExpensesByCycle(cycleId: string, includeReversed = false): Promise<GroupExpense[]> {
    let sql = `SELECT * FROM expenses WHERE cycle_id = ? AND (is_deleted IS NULL OR is_deleted = 0)`;
    if (!includeReversed) {
      sql += ` AND is_reversed = 0`;
    }
    sql += ` ORDER BY expense_date DESC, created_at DESC`;

    const rows = await this.db.all<{
      id: string;
      cycle_id: string;
      payer_profile_id: string;
      total_amount: number;
      description: string;
      expense_date: string;
      shop_business_name?: string;
      location_address?: string;
      split_type: SplitType;
      category?: string;
      is_reversed: number;
      reversed_at?: string;
      reversed_by?: string;
      reversal_reason?: string;
      version: number;
      sync_status: SyncStatus;
      origin_device_id?: string;
      created_at: string;
      updated_at: string;
    }>(sql, [cycleId]);

    const expenses = rows.map(r => ({
      id: r.id,
      cycleId: r.cycle_id,
      payerProfileId: r.payer_profile_id,
      totalAmount: r.total_amount,
      description: r.description,
      expenseDate: r.expense_date,
      shopBusinessName: r.shop_business_name,
      locationAddress: r.location_address,
      splitType: r.split_type,
      category: r.category || (r as any).category,
      isEdited: (r as any).is_edited === 1,
      isReversed: r.is_reversed === 1,
      reversedAt: r.reversed_at,
      reversedBy: r.reversed_by,
      reversalReason: r.reversal_reason,
      version: r.version,
      syncStatus: r.sync_status,
      originDeviceId: r.origin_device_id,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    }));

    return expenses.sort((a, b) => {
      const dateDiff = new Date(b.expenseDate).getTime() - new Date(a.expenseDate).getTime();
      if (dateDiff !== 0) return dateDiff;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
  }

  async updateExpense(
    arg1: string | {
      id: string;
      totalAmount?: number;
      description?: string;
      expenseDate?: string;
      payerProfileId?: string;
      shopBusinessName?: string;
      participantProfileIds?: string[];
      participantsWithShares?: Array<{ profileId: string; allocatedShare: number }>;
      updatedByProfileId?: string;
      billsDeleted?: boolean;
    },
    arg2?: {
      totalAmount?: number;
      description?: string;
      expenseDate?: string;
      payerProfileId?: string;
      shopBusinessName?: string;
      participantProfileIds?: string[];
      participantsWithShares?: Array<{ profileId: string; allocatedShare: number }>;
      updatedByProfileId?: string;
      billsDeleted?: boolean;
    }
  ): Promise<{ expense: GroupExpense; participants: ExpenseParticipant[] }> {
    const id = typeof arg1 === 'string' ? arg1 : arg1.id;
    const updates = typeof arg1 === 'string' ? (arg2 || {}) : arg1;

    const existing = await this.getExpenseById(id);
    if (!existing) throw new Error(`Expense ${id} not found`);

    // Verify cycle is active
    const cycle = await this.db.get<{ group_id: string; status: string; total_spending: number }>(
      `SELECT group_id, status, total_spending FROM expense_cycles WHERE id = ?`,
      [existing.expense.cycleId]
    );
    if (!cycle || cycle.status === 'archived') {
      throw new Error('Cannot edit an expense in an archived/closed cycle. Historical cycles are immutable.');
    }

    const now = new Date().toISOString();
    const newAmount = updates.totalAmount !== undefined ? updates.totalAmount : existing.expense.totalAmount;
    const newDescription = updates.description !== undefined ? updates.description.trim() : existing.expense.description;
    const newPayer = updates.payerProfileId !== undefined ? updates.payerProfileId : existing.expense.payerProfileId;
    const newDate = updates.expenseDate !== undefined ? updates.expenseDate : existing.expense.expenseDate;
    const newShop = updates.shopBusinessName !== undefined ? updates.shopBusinessName : existing.expense.shopBusinessName;

    const participantsChanged = Boolean(
      updates.participantsWithShares ||
        (updates.participantProfileIds &&
          updates.participantProfileIds.slice().sort().join(',') !==
            existing.participants.map((p) => p.profileId).sort().join(','))
    );

    const hasChanged =
      newAmount !== existing.expense.totalAmount ||
      newDescription !== existing.expense.description ||
      newDate !== existing.expense.expenseDate ||
      newPayer !== existing.expense.payerProfileId ||
      (newShop || '') !== (existing.expense.shopBusinessName || '') ||
      participantsChanged ||
      Boolean(updates.billsDeleted);

    const newVersion = existing.expense.version + 1;
    const amountDifference = newAmount - existing.expense.totalAmount;

    let newParticipants = existing.participants;
    if (updates.participantsWithShares) {
      newParticipants = updates.participantsWithShares.map(p => ({
        id: generateUUID(),
        expenseId: id,
        profileId: p.profileId,
        allocatedShare: p.allocatedShare,
        isManualOverride: false,
        createdAt: now,
        updatedAt: now
      }));
    } else if (updates.participantProfileIds && updates.participantProfileIds.length > 0) {
      const count = updates.participantProfileIds.length;
      const baseShare = Math.floor((newAmount * 100) / count) / 100;
      let remainderPaisa = Math.round((newAmount - (baseShare * count)) * 100);

      newParticipants = updates.participantProfileIds.map((pId) => {
        let allocated = baseShare;
        if (remainderPaisa > 0) {
          allocated = Math.round((allocated + 0.01) * 100) / 100;
          remainderPaisa--;
        }
        return {
          id: generateUUID(),
          expenseId: id,
          profileId: pId,
          allocatedShare: allocated,
          isManualOverride: false,
          createdAt: now,
          updatedAt: now
        };
      });
    }

    await this.db.transaction(async (adapter) => {
      // 1. If fields or receipts changed, record previous snapshot in expense_edits audit table
      if (hasChanged) {
        await adapter.run(
          `INSERT INTO expense_edits (id, expense_id, previous_amount, previous_date, previous_note, bills_deleted, edited_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            generateUUID(),
            id,
            existing.expense.totalAmount,
            existing.expense.expenseDate,
            existing.expense.description,
            updates.billsDeleted ? 1 : 0,
            now,
            now,
          ]
        );
      }

      // 2. Update expense row with is_edited = 1
      await adapter.run(
        `UPDATE expenses 
         SET total_amount = ?, description = ?, payer_profile_id = ?, expense_date = ?, shop_business_name = ?, is_edited = ?, version = ?, updated_at = ?, sync_status = 'pending'
         WHERE id = ?`,
        [newAmount, newDescription, newPayer, newDate, newShop || null, hasChanged || existing.expense.isEdited ? 1 : 0, newVersion, now, id]
      );

      // 3. If participants changed, replace them
      if (updates.participantsWithShares || updates.participantProfileIds) {
        await adapter.run(`DELETE FROM expense_participants WHERE expense_id = ?`, [id]);
        for (const p of newParticipants) {
          await adapter.run(
            `INSERT INTO expense_participants (id, expense_id, profile_id, allocated_share, is_manual_override, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [p.id, p.expenseId, p.profileId, p.allocatedShare, 0, now, now]
          );
        }
      }

      // 4. Update cycle total spending
      if (amountDifference !== 0) {
        const newCycleTotal = (cycle.total_spending || 0) + amountDifference;
        await adapter.run(
          `UPDATE expense_cycles SET total_spending = ?, updated_at = ? WHERE id = ?`,
          [newCycleTotal, now, existing.expense.cycleId]
        );
      }
    });

    const updated = await this.getExpenseById(id);
    if (!updated) throw new Error('Expense update failed');

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'UPDATE',
        entityType: 'expense',
        entityId: id,
        payload: {
          expense: updated.expense,
          participants: updated.participants
        },
        version: newVersion
      });
    }

    dataEventHub.emit('expenses:changed', {
      groupId: cycle.group_id,
      cycleId: existing.expense.cycleId,
      expenseId: id
    });
    dataEventHub.emit('cycles:changed', {
      groupId: cycle.group_id,
      cycleId: existing.expense.cycleId
    });

    return updated;
  }

  async getExpenseEdits(expenseId: string, limit = 2): Promise<ExpenseEdit[]> {
    const rows = await this.db.all<{
      id: string;
      expense_id: string;
      previous_amount: number;
      previous_date: string;
      previous_note: string;
      bills_deleted: number;
      edited_at: string;
      created_at: string;
    }>(
      `SELECT * FROM expense_edits WHERE expense_id = ? ORDER BY created_at DESC LIMIT ?`,
      [expenseId, limit]
    );

    return rows.map((r) => ({
      id: r.id,
      expenseId: r.expense_id,
      previousAmount: r.previous_amount,
      previousDate: r.previous_date,
      previousNote: r.previous_note,
      billsDeleted: r.bills_deleted === 1,
      editedAt: r.edited_at,
      createdAt: r.created_at,
    }));
  }

  async reverseExpense(
    arg1: string | { id: string; reversedByProfileId?: string; reversedByUserId?: string; reversalReason?: string; reason?: string },
    arg2?: string,
    arg3 = 'Expense cancelled'
  ): Promise<GroupExpense> {
    const id = typeof arg1 === 'string' ? arg1 : arg1.id;
    const reversedByUserId = typeof arg1 === 'string' ? (arg2 || '') : (arg1.reversedByProfileId || arg1.reversedByUserId || '');
    const reason = typeof arg1 === 'string' ? arg3 : (arg1.reversalReason || arg1.reason || 'Expense cancelled');

    const existing = await this.getExpenseById(id);
    if (!existing) throw new Error(`Expense ${id} not found`);
    if (existing.expense.isReversed) {
      return existing.expense;
    }

    // Verify cycle is active
    const cycle = await this.db.get<{ group_id: string; status: string; total_spending: number }>(
      `SELECT group_id, status, total_spending FROM expense_cycles WHERE id = ?`,
      [existing.expense.cycleId]
    );
    if (!cycle || cycle.status === 'archived') {
      throw new Error('Cannot reverse an expense in an archived/closed cycle. Historical cycles are immutable.');
    }

    const now = new Date().toISOString();
    const newVersion = existing.expense.version + 1;
    const newCycleTotal = Math.max(0, (cycle.total_spending || 0) - existing.expense.totalAmount);

    await this.db.transaction(async (adapter) => {
      // Soft-delete reversal
      await adapter.run(
        `UPDATE expenses 
         SET is_reversed = 1, reversed_at = ?, reversed_by = ?, reversal_reason = ?, version = ?, updated_at = ?, sync_status = 'pending'
         WHERE id = ?`,
        [now, reversedByUserId, reason, newVersion, now, id]
      );

      // Deduct from cycle total spending
      await adapter.run(
        `UPDATE expense_cycles SET total_spending = ?, updated_at = ? WHERE id = ?`,
        [newCycleTotal, now, existing.expense.cycleId]
      );
    });

    const updated = await this.getExpenseById(id);
    if (!updated) throw new Error('Expense reversal failed');

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'UPDATE',
        entityType: 'expense',
        entityId: id,
        payload: {
          expense: updated.expense,
          isReversal: true
        },
        version: newVersion
      });
    }

    dataEventHub.emit('expenses:changed', {
      groupId: cycle.group_id,
      cycleId: existing.expense.cycleId,
      expenseId: id
    });
    dataEventHub.emit('cycles:changed', {
      groupId: cycle.group_id,
      cycleId: existing.expense.cycleId
    });

    return updated.expense;
  }

  /**
   * Circle Recycle Bin: Get soft-deleted expenses for a group
   */
  async getDeletedExpensesByGroup(groupId: string): Promise<GroupExpense[]> {
    const cycles = await this.db.all<{ id: string }>(
      `SELECT id FROM expense_cycles WHERE group_id = ?`,
      [groupId]
    );
    if (cycles.length === 0) return [];

    const allDeleted: GroupExpense[] = [];
    for (const cycle of cycles) {
      const rows = await this.db.all<{
        id: string;
        cycle_id: string;
        payer_profile_id: string;
        total_amount: number;
        description: string;
        expense_date: string;
        shop_business_name?: string;
        location_address?: string;
        split_type: SplitType;
        category?: string;
        is_reversed: number;
        reversed_at?: string;
        reversed_by?: string;
        reversal_reason?: string;
        is_deleted: number;
        deleted_at?: string;
        deleted_by?: string;
        deletion_reason?: string;
        version: number;
        sync_status: SyncStatus;
        origin_device_id?: string;
        created_at: string;
        updated_at: string;
      }>(
        `SELECT * FROM expenses WHERE cycle_id = ? AND is_deleted = 1 ORDER BY deleted_at DESC`,
        [cycle.id]
      );

      allDeleted.push(
        ...rows.map((r) => ({
          id: r.id,
          cycleId: r.cycle_id,
          payerProfileId: r.payer_profile_id,
          totalAmount: r.total_amount,
          description: r.description,
          expenseDate: r.expense_date,
          shopBusinessName: r.shop_business_name,
          locationAddress: r.location_address,
          splitType: r.split_type,
          category: r.category || 'Other',
          isReversed: r.is_reversed === 1,
          reversedAt: r.reversed_at,
          reversedBy: r.reversed_by,
          reversalReason: r.reversal_reason,
          isDeleted: true,
          deletedAt: r.deleted_at,
          deletedBy: r.deleted_by,
          deletionReason: r.deletion_reason,
          version: r.version,
          syncStatus: r.sync_status,
          originDeviceId: r.origin_device_id,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }))
      );
    }

    return allDeleted;
  }

  /**
   * Move Expense to Circle Recycle Bin (Soft Delete)
   * Deducts from cycle spending and recalculates settlements immediately.
   */
  async softDeleteExpense(id: string, deletedBy?: string, reason?: string): Promise<GroupExpense> {
    const existing = await this.getExpenseById(id);
    if (!existing) throw new Error(`Expense ${id} not found`);

    const cycle = await this.db.get<{ group_id: string; status: string; total_spending: number }>(
      `SELECT group_id, status, total_spending FROM expense_cycles WHERE id = ?`,
      [existing.expense.cycleId]
    );
    if (!cycle || cycle.status === 'archived') {
      throw new Error('Cannot delete an expense in an archived/closed cycle. Historical cycles are immutable.');
    }

    const now = new Date().toISOString();
    const newVersion = existing.expense.version + 1;
    const newCycleTotal = Math.max(0, (cycle.total_spending || 0) - existing.expense.totalAmount);

    await this.db.transaction(async (adapter) => {
      await adapter.run(
        `UPDATE expenses 
         SET is_deleted = 1, deleted_at = ?, deleted_by = ?, deletion_reason = ?, version = ?, updated_at = ?, sync_status = 'pending'
         WHERE id = ?`,
        [now, deletedBy || 'user', reason || null, newVersion, now, id]
      );

      await adapter.run(
        `UPDATE expense_cycles SET total_spending = ?, updated_at = ? WHERE id = ?`,
        [newCycleTotal, now, existing.expense.cycleId]
      );
    });

    const updated = await this.getExpenseById(id);
    if (!updated) throw new Error('Expense soft-delete failed');

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'UPDATE',
        entityType: 'expense',
        entityId: id,
        payload: { expense: updated.expense, isDeleted: true },
        version: newVersion
      });
    }

    dataEventHub.emit('expenses:changed', {
      groupId: cycle.group_id,
      cycleId: existing.expense.cycleId,
      expenseId: id
    });
    dataEventHub.emit('cycles:changed', {
      groupId: cycle.group_id,
      cycleId: existing.expense.cycleId
    });

    return updated.expense;
  }

  /**
   * Restore Expense from Circle Recycle Bin
   * Restores to active cycle and reapplies cycle spending and settlements immediately.
   */
  async restoreExpense(id: string): Promise<GroupExpense> {
    const existing = await this.getExpenseById(id);
    if (!existing) throw new Error(`Expense ${id} not found`);

    const cycle = await this.db.get<{ group_id: string; status: string; total_spending: number }>(
      `SELECT group_id, status, total_spending FROM expense_cycles WHERE id = ?`,
      [existing.expense.cycleId]
    );
    if (!cycle || cycle.status === 'archived') {
      throw new Error('Cannot restore an expense into an archived/closed cycle.');
    }

    const now = new Date().toISOString();
    const newVersion = existing.expense.version + 1;
    const newCycleTotal = (cycle.total_spending || 0) + existing.expense.totalAmount;

    await this.db.transaction(async (adapter) => {
      await adapter.run(
        `UPDATE expenses 
         SET is_deleted = 0, deleted_at = NULL, deleted_by = NULL, deletion_reason = NULL, version = ?, updated_at = ?, sync_status = 'pending'
         WHERE id = ?`,
        [newVersion, now, id]
      );

      await adapter.run(
        `UPDATE expense_cycles SET total_spending = ?, updated_at = ? WHERE id = ?`,
        [newCycleTotal, now, existing.expense.cycleId]
      );
    });

    const updated = await this.getExpenseById(id);
    if (!updated) throw new Error('Expense restore failed');

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'UPDATE',
        entityType: 'expense',
        entityId: id,
        payload: { expense: updated.expense, isRestored: true },
        version: newVersion
      });
    }

    dataEventHub.emit('expenses:changed', {
      groupId: cycle.group_id,
      cycleId: existing.expense.cycleId,
      expenseId: id
    });
    dataEventHub.emit('cycles:changed', {
      groupId: cycle.group_id,
      cycleId: existing.expense.cycleId
    });

    return updated.expense;
  }

  /**
   * Permanently Delete Expense from Recycle Bin
   */
  async permanentDeleteExpense(id: string): Promise<void> {
    const existing = await this.getExpenseById(id);
    if (!existing) return;

    const cycle = await this.db.get<{ group_id: string; status: string; total_spending: number }>(
      `SELECT group_id, status, total_spending FROM expense_cycles WHERE id = ?`,
      [existing.expense.cycleId]
    );

    // If it wasn't soft-deleted before permanent delete, adjust cycle total
    const isAlreadySoftDeleted = existing.expense.isDeleted;
    const newCycleTotal = isAlreadySoftDeleted || !cycle
      ? cycle?.total_spending || 0
      : Math.max(0, (cycle.total_spending || 0) - existing.expense.totalAmount);

    const now = new Date().toISOString();

    await this.db.transaction(async (adapter) => {
      await adapter.run(`DELETE FROM expense_participants WHERE expense_id = ?`, [id]);
      await adapter.run(`DELETE FROM expenses WHERE id = ?`, [id]);

      if (!isAlreadySoftDeleted && cycle) {
        await adapter.run(
          `UPDATE expense_cycles SET total_spending = ?, updated_at = ? WHERE id = ?`,
          [newCycleTotal, now, existing.expense.cycleId]
        );
      }
    });

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'DELETE',
        entityType: 'expense',
        entityId: id,
        payload: { id, cycleId: existing.expense.cycleId },
        version: existing.expense.version + 1
      });
    }

    if (cycle) {
      dataEventHub.emit('expenses:changed', {
        groupId: cycle.group_id,
        cycleId: existing.expense.cycleId,
        expenseId: id
      });
      dataEventHub.emit('cycles:changed', {
        groupId: cycle.group_id,
        cycleId: existing.expense.cycleId
      });
    }
  }

  /**
   * Empty Circle Recycle Bin
   */
  async emptyCircleRecycleBin(groupId: string): Promise<number> {
    const deletedExpenses = await this.getDeletedExpensesByGroup(groupId);
    if (deletedExpenses.length === 0) return 0;

    for (const exp of deletedExpenses) {
      await this.permanentDeleteExpense(exp.id);
    }

    return deletedExpenses.length;
  }
}
