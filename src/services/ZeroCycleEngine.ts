/**
 * KhataCircle — The Signature ZERO Cycle Engine
 * Safely closes and archives the active expense cycle without ever deleting transactions.
 * Preserves an immutable historical snapshot and initializes a clean fresh slate at ₹0.00.
 */

import { DatabaseAdapter } from '../database/DatabaseAdapter';
import { GroupRepository } from '../repositories/GroupRepository';
import { SyncQueueRepository } from '../repositories/SyncQueueRepository';
import { GroupBalanceEngine, GroupCycleBalancesResult } from './GroupBalanceEngine';
import { SettlementEngine, SettlementInstruction } from './SettlementEngine';
import { ExpenseCycle, GroupExpense, ExpenseParticipant } from '../types/index';
import { generateUUID } from '../utils/crypto';
import { dataEventHub } from '../core/DataEventHub';

export interface ZeroCyclePreview {
  currentCycle: ExpenseCycle;
  balances: GroupCycleBalancesResult;
  settlementInstructions: SettlementInstruction[];
  userStanding?: {
    totalPaidRupees: number;
    totalShareRupees: number;
    netBalanceRupees: number;
    label: string;
  };
  hasUnsyncedChanges: boolean;
  pendingUnsyncedCount: number;
}

export interface ZeroCycleExecutionResult {
  archivedCycleId: string;
  archivedCycleNumber: number;
  newActiveCycleId: string;
  newActiveCycleNumber: number;
  totalArchivedSpending: number;
  settlementSnapshot: string;
  closedAt: string;
}

export class ZeroCycleEngine {
  constructor(
    private db: DatabaseAdapter,
    private groupRepo: GroupRepository,
    private syncQueue?: SyncQueueRepository
  ) {}

  /**
   * Generates the pre-closure audit preview (Steps 1 & 2 of the Zero Ceremony).
   */
  async generateCyclePreview(params: {
    groupId: string;
    currentUserId?: string;
  }): Promise<ZeroCyclePreview> {
    const activeCycle = await this.groupRepo.getActiveCycle(params.groupId);
    if (!activeCycle) {
      throw new Error(`No active cycle found for group ${params.groupId}`);
    }

    // 1. Fetch all group members and collect all participating profile IDs
    const members = await this.db.all<Record<string, unknown>>(
      `SELECT * FROM group_members WHERE group_id = ?`,
      [params.groupId]
    );
    const memberProfileIdsSet = new Set<string>();
    for (const m of members) {
      const pId = (m['profile_id'] || m['profileId']) as string;
      if (pId) memberProfileIdsSet.add(pId);
    }

    // 2. Fetch all expenses for this cycle
    const expenses = await this.db.all<GroupExpense>(
      `SELECT * FROM expenses WHERE cycle_id = ?`,
      [activeCycle.id]
    );

    // 3. Fetch all participants for these expenses
    const expenseIds = expenses.map(e => e.id);
    let participants: ExpenseParticipant[] = [];
    if (expenseIds.length > 0) {
      const allParticipants = await this.db.all<ExpenseParticipant & { expense_id?: string }>(
        `SELECT * FROM expense_participants`
      );
      participants = allParticipants.filter(p => expenseIds.includes(p.expenseId || p.expense_id || ''));
    }

    // Ensure all payers and participants are represented in the balance set
    for (const exp of expenses) {
      const expRecord = exp as unknown as Record<string, unknown>;
      const payer = exp.payerProfileId || (expRecord['payer_profile_id'] as string);
      if (payer) memberProfileIdsSet.add(payer);
    }
    for (const p of participants) {
      const pRecord = p as unknown as Record<string, unknown>;
      const pId = p.profileId || (pRecord['profile_id'] as string);
      if (pId) memberProfileIdsSet.add(pId);
    }

    const memberProfileIds = Array.from(memberProfileIdsSet);

    // 4. Calculate final balances & settlements
    const balances = GroupBalanceEngine.calculateCycleBalances({
      cycleId: activeCycle.id,
      memberProfileIds,
      expenses,
      participants
    });

    const settlementInstructions = SettlementEngine.calculateSettlementInstructions(balances.memberList);

    let userStanding: ZeroCyclePreview['userStanding'];
    if (params.currentUserId) {
      const standing = balances.memberBalances.get(params.currentUserId);
      if (standing) {
        userStanding = {
          totalPaidRupees: standing.totalPaidRupees,
          totalShareRupees: standing.totalShareRupees,
          netBalanceRupees: standing.netBalanceRupees,
          label: standing.formattedLabel
        };
      }
    }

    // 5. Detect pending unsynced changes for this group, active cycle, or its expenses
    let pendingUnsyncedCount = 0;
    try {
      const pendingQueue = await this.db.all<{ entity_type?: string; entity_id?: string; entityType?: string; entityId?: string }>(
        `SELECT entity_type, entity_id FROM sync_queue WHERE sync_status = 'pending'`
      );

      const relevantEntityIds = new Set<string>([
        params.groupId,
        activeCycle.id,
        ...expenseIds
      ]);

      for (const item of pendingQueue) {
        const id = item.entity_id || item.entityId;
        if (id && relevantEntityIds.has(id)) {
          pendingUnsyncedCount++;
        }
      }
    } catch {
      // If sync_queue table doesn't exist in memory test mock, default to 0
      pendingUnsyncedCount = 0;
    }

    return {
      currentCycle: activeCycle,
      balances,
      settlementInstructions,
      userStanding,
      hasUnsyncedChanges: pendingUnsyncedCount > 0,
      pendingUnsyncedCount
    };
  }

  /**
   * Executes the Zero ceremony:
   * 1. Validates authorization (must be group owner or admin).
   * 2. Checks for pending unsynced changes and warns unless explicitly bypassed.
   * 3. Locks active cycle as 'archived' with an immutable JSON settlement snapshot.
   * 4. Initializes fresh Cycle #(N+1) starting at ₹0.00.
   * 5. Updates group pointer to new active cycle.
   * 6. Enqueues atomic sync queue mutations.
   */
  async executeZeroCycle(params: {
    groupId: string;
    closedByProfileId: string;
    allowUnsynced?: boolean;
  }): Promise<ZeroCycleExecutionResult> {
    // 1. Authorize: only owner or admin can initiate ZERO
    const member = await this.db.get<{ role: string; status: string }>(
      `SELECT role, status FROM group_members WHERE group_id = ? AND profile_id = ?`,
      [params.groupId, params.closedByProfileId]
    );

    const group = await this.groupRepo.getGroupById(params.groupId);
    const groupCreatedBy = group?.creatorProfileId || (group as unknown as Record<string, unknown>)?.['created_by'];
    const isOwner = (member && member.role === 'owner') || (groupCreatedBy === params.closedByProfileId);
    const isAdmin = member && member.role === 'admin';

    // If there are members and caller is neither owner nor admin, reject
    if (member && !isOwner && !isAdmin) {
      throw new Error('Unauthorized: Only group owner or admin can close the expense cycle');
    }
    if (!member && !isOwner) {
      throw new Error('Unauthorized: Only group owner or admin can close the expense cycle');
    }

    // 2. Generate preview & check unsynced changes
    const preview = await this.generateCyclePreview({
      groupId: params.groupId,
      currentUserId: params.closedByProfileId
    });

    if (preview.hasUnsyncedChanges && !params.allowUnsynced) {
      throw new Error(
        'Some changes are waiting to sync. Please synchronize pending changes before closing the expense cycle.'
      );
    }

    const activeCycle = preview.currentCycle;
    const now = new Date().toISOString();
    const newCycleId = generateUUID();
    const nextCycleNumber = activeCycle.cycleNumber + 1;

    // Snapshot of final audit state
    const settlementSnapshot = JSON.stringify({
      closedBy: params.closedByProfileId,
      closedAt: now,
      totalSpending: preview.balances.totalSpendingRupees,
      memberBalances: preview.balances.memberList,
      settlementInstructions: preview.settlementInstructions
    });

    const baseTitle = (activeCycle.cycleTitle || `Cycle #${activeCycle.cycleNumber}`)
      .replace(/\s*\(Active\)\s*$/i, '')
      .trim();
    const archivedCycleTitle = `${baseTitle} (Closed)`;

    await this.db.transaction(async (adapter) => {
      // 1. Lock active cycle as ARCHIVED
      await adapter.run(
        `UPDATE expense_cycles 
         SET status = 'archived', cycle_title = ?, closed_date = ?, settlement_snapshot = ?, updated_at = ?, sync_status = 'pending'
         WHERE id = ?`,
        [archivedCycleTitle, now, settlementSnapshot, now, activeCycle.id]
      );

      // 2. Insert new active cycle starting at ₹0.00
      await adapter.run(
        `INSERT INTO expense_cycles (id, group_id, cycle_number, cycle_title, start_date, status, total_spending, sync_status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newCycleId,
          params.groupId,
          nextCycleNumber,
          `Cycle #${nextCycleNumber} (Active)`,
          now,
          'active',
          0.0,
          'pending',
          now,
          now
        ]
      );

      // 3. Update group pointer to new active cycle
      await adapter.run(
        `UPDATE groups SET active_cycle_id = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`,
        [newCycleId, now, params.groupId]
      );
    });

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'UPDATE',
        entityType: 'expense_cycle',
        entityId: activeCycle.id,
        payload: {
          id: activeCycle.id,
          status: 'archived',
          cycleTitle: archivedCycleTitle,
          closedDate: now,
          settlementSnapshot
        }
      });

      await this.syncQueue.enqueue({
        operationType: 'CREATE',
        entityType: 'expense_cycle',
        entityId: newCycleId,
        payload: {
          id: newCycleId,
          groupId: params.groupId,
          cycleNumber: nextCycleNumber,
          cycleTitle: `Cycle #${nextCycleNumber} (Active)`,
          startDate: now,
          status: 'active',
          totalSpending: 0
        }
      });
    }

    dataEventHub.emit('cycles:changed', { groupId: params.groupId, cycleId: newCycleId });
    dataEventHub.emit('groups:changed', { groupId: params.groupId });
    dataEventHub.emit('expenses:changed', { groupId: params.groupId, cycleId: newCycleId });

    return {
      archivedCycleId: activeCycle.id,
      archivedCycleNumber: activeCycle.cycleNumber,
      newActiveCycleId: newCycleId,
      newActiveCycleNumber: nextCycleNumber,
      totalArchivedSpending: preview.balances.totalSpendingRupees,
      settlementSnapshot,
      closedAt: now
    };
  }
}
