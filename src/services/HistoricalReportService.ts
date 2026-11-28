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

  /**
   * Lists all archived historical cycles for a group in descending chronological order.
   */
  async getArchivedCycles(groupId: string): Promise<ExpenseCycle[]> {
    const rows = await this.db.all<{
      id: string;
      group_id: string;
      cycle_number: number;
      cycle_title: string;
      start_date: string;
      closed_date?: string;
      status: string;
      total_spending: number;
      settlement_snapshot?: string;
      sync_status: string;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT * FROM expense_cycles WHERE group_id = ? AND status = 'archived' ORDER BY cycle_number DESC`,
      [groupId]
    );

    return rows.map(r => ({
      id: r.id,
      groupId: r.group_id,
      cycleNumber: r.cycle_number,
      cycleTitle: r.cycle_title,
      startDate: r.start_date,
      closedDate: r.closed_date,
      status: 'archived',
      totalSpending: r.total_spending,
      settlementSnapshot: r.settlement_snapshot,
      syncStatus: r.sync_status as ExpenseCycle['syncStatus'],
      createdAt: r.created_at,
      updatedAt: r.updated_at
    }));
  }

  /**
   * Retrieves full immutable certified audit report for an archived cycle.
   */
  async getCycleReport(cycleId: string): Promise<HistoricalCycleReport | null> {
    const cycle = await this.db.get<ExpenseCycle>(
      `SELECT * FROM expense_cycles WHERE id = ?`,
      [cycleId]
    );

    if (!cycle) return null;

    let snapshotData: HistoricalCycleReport['snapshotData'];
    const cycleRecord = cycle as unknown as Record<string, unknown>;
    const rawSnapshot = cycle.settlementSnapshot || (cycleRecord['settlement_snapshot'] as string);
    if (rawSnapshot) {
      try {
        snapshotData = JSON.parse(rawSnapshot);
      } catch (e) {
        console.error('Failed to parse settlement snapshot JSON:', e);
      }
    }

    const expenses = await this.db.all<GroupExpense>(
      `SELECT * FROM expenses WHERE cycle_id = ? ORDER BY expense_date ASC`,
      [cycleId]
    );

    return {
      cycle,
      snapshotData,
      expenses
    };
  }
}
