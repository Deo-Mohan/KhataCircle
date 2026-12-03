/**
 * KhataCircle — Historical Cycle Report Service
 * Reads immutable archived cycles and synthesizes certified financial reports.
 */

import { DatabaseAdapter } from '../database/DatabaseAdapter';
import { ExpenseCycle, GroupExpense, Attachment } from '../types/index';
import { MemberBalanceStanding } from './GroupBalanceEngine';
import { SettlementInstruction } from './SettlementEngine';

export interface HistoricalCycleReport {
  cycle: ExpenseCycle;
  snapshotData?: {
    closedBy: string;
    closedAt: string;
    totalSpending: number;
    memberBalances: MemberBalanceStanding[];
    settlementInstructions: SettlementInstruction[];
  };
  expenses: Array<GroupExpense & { attachments?: Attachment[] }>;
}

export class HistoricalReportService {
  constructor(private db: DatabaseAdapter) {}

  private mapCycleRow(r: Record<string, unknown>): ExpenseCycle {
    const status = (r.status === 'active' ? 'active' : 'archived') as ExpenseCycle['status'];
    const rawTitle = String(r.cycleTitle ?? r.cycle_title ?? 'Cycle');
    const cycleTitle =
      status === 'archived'
        ? rawTitle.replace(/\s*\(Active\)\s*$/i, ' (Closed)')
        : rawTitle;
    return {
      id: String(r.id ?? ''),
      groupId: String(r.groupId ?? r.group_id ?? ''),
      cycleNumber: Number(r.cycleNumber ?? r.cycle_number ?? 1),
      cycleTitle,
      startDate: String(r.startDate ?? r.start_date ?? ''),
      closedDate: (r.closedDate ?? r.closed_date) as string | undefined,
      status,
      totalSpending: Number(r.totalSpending ?? r.total_spending ?? 0),
      settlementSnapshot: (r.settlementSnapshot ?? r.settlement_snapshot) as string | undefined,
      syncStatus: String(r.syncStatus ?? r.sync_status ?? 'pending') as ExpenseCycle['syncStatus'],
      createdAt: String(r.createdAt ?? r.created_at ?? ''),
      updatedAt: String(r.updatedAt ?? r.updated_at ?? ''),
    };
  }

  private mapExpenseRow(r: Record<string, unknown>): GroupExpense {
    return {
      id: String(r.id ?? ''),
      cycleId: String(r.cycleId ?? r.cycle_id ?? ''),
      payerProfileId: String(r.payerProfileId ?? r.payer_profile_id ?? ''),
      totalAmount: Number(r.totalAmount ?? r.total_amount ?? 0),
      splitType: String(r.splitType ?? r.split_type ?? 'equal') as GroupExpense['splitType'],
      description: String(r.description ?? ''),
      category: (r.category as string | undefined) ?? undefined,
      expenseDate: String(r.expenseDate ?? r.expense_date ?? r.created_at ?? ''),
      shopBusinessName: (r.shopBusinessName ?? r.shop_business_name) as string | undefined,
      locationAddress: (r.locationAddress ?? r.location_address) as string | undefined,
      isEdited: Boolean(r.isEdited ?? r.is_edited ?? false),
      isReversed: Boolean(r.isReversed ?? r.is_reversed ?? false),
      isDeleted: Boolean(r.isDeleted ?? r.is_deleted ?? false),
      deletedAt: (r.deletedAt ?? r.deleted_at) as string | undefined,
      deletedBy: (r.deletedBy ?? r.deleted_by) as string | undefined,
      version: Number(r.version ?? 1),
      syncStatus: String(r.syncStatus ?? r.sync_status ?? 'pending') as GroupExpense['syncStatus'],
      createdAt: String(r.createdAt ?? r.created_at ?? ''),
      updatedAt: String(r.updatedAt ?? r.updated_at ?? ''),
    };
  }

  /**
   * Lists all archived historical cycles for a group in descending chronological order.
   */
  async getArchivedCycles(groupId: string): Promise<ExpenseCycle[]> {
    const rows = await this.db.all<Record<string, unknown>>(
      `SELECT * FROM expense_cycles WHERE group_id = ? AND status = 'archived' ORDER BY cycle_number DESC`,
      [groupId]
    );

    return rows.map((r) => this.mapCycleRow(r));
  }

  /**
   * Retrieves full immutable certified audit report for an archived cycle.
   */
  async getCycleReport(cycleId: string): Promise<HistoricalCycleReport | null> {
    const rawCycle = await this.db.get<Record<string, unknown>>(
      `SELECT * FROM expense_cycles WHERE id = ?`,
      [cycleId]
    );

    if (!rawCycle) return null;

    const cycle = this.mapCycleRow(rawCycle);

    let snapshotData: HistoricalCycleReport['snapshotData'];
    if (cycle.settlementSnapshot) {
      try {
        snapshotData = JSON.parse(cycle.settlementSnapshot);
      } catch (e) {
        console.error('Failed to parse settlement snapshot JSON:', e);
      }
    }

    const rawExpenses = await this.db.all<Record<string, unknown>>(
      `SELECT * FROM expenses WHERE cycle_id = ? AND (is_deleted = 0 OR is_deleted IS NULL) ORDER BY expense_date ASC`,
      [cycleId]
    );
    const expenses = rawExpenses.map((e) => this.mapExpenseRow(e));

    if (!cycle.totalSpending && snapshotData?.totalSpending) {
      cycle.totalSpending = Number(snapshotData.totalSpending) || 0;
    }

    return {
      cycle,
      snapshotData,
      expenses,
    };
  }
}
