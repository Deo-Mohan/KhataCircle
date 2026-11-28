/**
 * KhataCircle — Circle Analytics Engine
 * Comprehensive multi-dimensional metrics for shared expense groups:
 * 1. Total Spending, expense count, average/largest/smallest expense
 * 2. Member contribution (paid vs total)
 * 3. Member share vs paid (who paid vs actual debt share)
 * 4. Monthly spending trend
 * 5. Category distribution (Food, Travel, Stay, Shopping, Other)
 * 6. Settlement overview & cycle comparisons
 */

import { DatabaseAdapter } from '../database/DatabaseAdapter';
import { GroupBalanceEngine } from './GroupBalanceEngine';
import { SettlementEngine, SettlementInstruction } from './SettlementEngine';

export interface EnrichedSettlementInstruction extends SettlementInstruction {
  fromDisplayName?: string;
  toDisplayName?: string;
}

export interface CircleAnalyticsSummary {
  groupId: string;
  cycleId?: string;
  totalSpending: number;
  expenseCount: number;
  memberCount: number;
  averageExpense: number;
  largestExpense: { id: string; description: string; amount: number; date: string; payerName?: string } | null;
  smallestExpense: { id: string; description: string; amount: number; date: string; payerName?: string } | null;
  summary: {
    totalSpending: number;
    expenseCount: number;
    memberCount: number;
  };
  memberContributions: Array<{
    profileId: string;
    displayName: string;
    totalPaid: number;
    totalShare: number;
    netStanding: 'receive' | 'pay' | 'settled';
    percentage: number;
    expenseCount: number;
  }>;
  memberSharesVsPaid: Array<{
    profileId: string;
    displayName: string;
    totalPaid: number;
    actualShare: number;
    netStanding: number; // positive = should receive, negative = should pay
    status: 'receive' | 'pay' | 'settled';
  }>;
  monthlySpending: Array<{ month: string; amount: number; count: number }>;
  categoryDistribution: Array<{ category: string; amount: number; percentage: number }>;
  settlementOverview: {
    totalToReceive: number;
    totalToPay: number;
    membersReceiving: number;
    membersPaying: number;
    optimizedPayments: number;
    instructions: EnrichedSettlementInstruction[];
  };
  settlementPlan: EnrichedSettlementInstruction[];
}

export type CircleAnalyticsPeriod = 'current_cycle' | 'all_cycles' | 'specific_cycle';

export class CircleAnalyticsEngine {
  constructor(private db: DatabaseAdapter) {}

  async getCircleAnalytics(
    groupId: string,
    periodOrCycleId: CircleAnalyticsPeriod | string = 'current_cycle',
    specificCycleId?: string
  ): Promise<CircleAnalyticsSummary> {
    let period: CircleAnalyticsPeriod = 'current_cycle';
    let targetCycleId = specificCycleId;

    if (periodOrCycleId === 'all_cycles' || periodOrCycleId === 'current_cycle' || periodOrCycleId === 'specific_cycle') {
      period = periodOrCycleId;
    } else if (periodOrCycleId) {
      period = 'specific_cycle';
      targetCycleId = periodOrCycleId;
    }

    // 1. Determine targeted cycle(s)
    let targetCycles: Array<{ id: string }> = [];

    if (period === 'specific_cycle' && targetCycleId) {
      targetCycles = [{ id: targetCycleId }];
    } else if (period === 'all_cycles') {
      targetCycles = await this.db.all<{ id: string }>(
        `SELECT id FROM expense_cycles WHERE group_id = ?`,
        [groupId]
      );
    } else {
      const activeCycle = await this.db.get<{ id: string }>(
        `SELECT id FROM expense_cycles WHERE group_id = ? AND status = 'active' ORDER BY cycle_number DESC LIMIT 1`,
        [groupId]
      );
      if (activeCycle) {
        targetCycles = [activeCycle];
      }
    }

    // 2. Fetch all non-deleted, non-reversed expenses for target period
    const expenses: Array<{
      id: string;
      cycle_id: string;
      payer_profile_id: string;
      total_amount: number;
      description: string;
      expense_date: string;
      split_type: string;
      category?: string;
      group_id: string;
    }> = [];

    for (const cyc of targetCycles) {
      const rows = await this.db.all<{
        id: string;
        cycle_id: string;
        payer_profile_id: string;
        total_amount: number;
        description: string;
        expense_date: string;
        split_type: string;
        category?: string;
      }>(
        `SELECT * FROM expenses WHERE cycle_id = ? AND (is_deleted IS NULL OR is_deleted = 0) AND (is_reversed IS NULL OR is_reversed = 0) ORDER BY expense_date ASC`,
        [cyc.id]
      );
      expenses.push(...rows.map((r) => ({ ...r, group_id: groupId })));
    }

    // 3. Fetch group members
    const members = await this.db.all<{
      profile_id: string;
      user_id: string;
      display_name: string;
      user_email: string;
      status: string;
    }>(
      `SELECT * FROM group_members WHERE group_id = ? AND status = 'accepted'`,
      [groupId]
    );

    const memberNameMap = new Map<string, string>();
    for (const m of members) {
      const id = m.profile_id || m.user_id || m.user_email || (m as any).id || Math.random().toString(36);
      memberNameMap.set(id, m.display_name || m.user_email || 'Member');
    }

    // 4. Calculate expense aggregations
    let totalSpending = 0;
    let largest: CircleAnalyticsSummary['largestExpense'] = null;
    let smallest: CircleAnalyticsSummary['smallestExpense'] = null;

    const payerMap = new Map<string, { totalPaid: number; count: number }>();
    const categoryMap = new Map<string, number>();
    const monthlyMap = new Map<string, { amount: number; count: number }>();

    for (const exp of expenses) {
      const amt = exp.total_amount || 0;
      totalSpending += amt;

      const payerName = memberNameMap.get(exp.payer_profile_id) || 'Member';

      if (!largest || amt > largest.amount) {
        largest = {
          id: exp.id,
          description: exp.description,
          amount: amt,
          date: exp.expense_date,
          payerName,
        };
      }

      if (!smallest || amt < smallest.amount) {
        smallest = {
          id: exp.id,
          description: exp.description,
          amount: amt,
          date: exp.expense_date,
          payerName,
        };
      }

      // Payer contribution
      const currentPayer = payerMap.get(exp.payer_profile_id) || { totalPaid: 0, count: 0 };
      currentPayer.totalPaid += amt;
      currentPayer.count++;
      payerMap.set(exp.payer_profile_id, currentPayer);

      // Category
      const cat = exp.category || 'Other';
      categoryMap.set(cat, (categoryMap.get(cat) || 0) + amt);

      // Monthly
      const monthKey = exp.expense_date ? exp.expense_date.slice(0, 7) : 'Unknown';
      const mData = monthlyMap.get(monthKey) || { amount: 0, count: 0 };
      mData.amount += amt;
      mData.count++;
      monthlyMap.set(monthKey, mData);
    }

    // 5. Member Contributions Array
    const memberContributions = Array.from(memberNameMap.entries()).map(([profileId, displayName]) => {
      const paidData = payerMap.get(profileId) || { totalPaid: 0, count: 0 };
      const percentage = totalSpending > 0 ? Math.round((paidData.totalPaid / totalSpending) * 100) : 0;
      return {
        profileId,
        displayName,
        totalPaid: paidData.totalPaid,
        percentage,
        expenseCount: paidData.count,
      };
    }).sort((a, b) => b.totalPaid - a.totalPaid);

    // 6. Fetch participants allocations to calculate actual shares vs paid
    const expenseIds = expenses.map((e) => e.id);
    let participants: Array<{ id: string; expense_id: string; profile_id: string; allocated_share: number }> = [];

    if (expenseIds.length > 0) {
      const pRows = await this.db.all<{
        id: string;
        expense_id: string;
        profile_id: string;
        allocated_share: number;
      }>(
        `SELECT id, expense_id, profile_id, allocated_share FROM expense_participants WHERE expense_id IN (${expenseIds.map(() => '?').join(',')})`,
        expenseIds
      );
      participants = pRows;
    }

    const shareMap = new Map<string, number>();
    for (const p of participants) {
      shareMap.set(p.profile_id, (shareMap.get(p.profile_id) || 0) + (p.allocated_share || 0));
    }

    // 7. Member Share vs Paid
    const memberSharesVsPaid = Array.from(memberNameMap.entries()).map(([profileId, displayName]) => {
      const paid = payerMap.get(profileId)?.totalPaid || 0;
      const share = shareMap.get(profileId) || 0;
      const diff = paid - share;
      const status: 'receive' | 'pay' | 'settled' =
        diff > 0.01 ? 'receive' : diff < -0.01 ? 'pay' : 'settled';

      return {
        profileId,
        displayName,
        totalPaid: paid,
        actualShare: share,
        netStanding: diff,
        status,
      };
    }).sort((a, b) => b.netStanding - a.netStanding);

    // Enriched member contributions
    const enrichedMemberContributions = memberContributions.map((m) => {
      const share = shareMap.get(m.profileId) || 0;
      const diff = m.totalPaid - share;
      const netStanding: 'receive' | 'pay' | 'settled' =
        diff > 0.01 ? 'receive' : diff < -0.01 ? 'pay' : 'settled';
      return {
        ...m,
        totalShare: share,
        netStanding,
      };
    });

    // 8. Settlement Overview from GroupBalanceEngine & SettlementEngine
    const cycleBalances = GroupBalanceEngine.calculateCycleBalances({
      cycleId: specificCycleId || 'all',
      memberProfileIds: Array.from(memberNameMap.keys()),
      expenses: expenses.map((e: any) => ({
        id: e.id,
        groupId: e.group_id || groupId,
        cycleId: e.cycle_id,
        payerProfileId: e.payer_profile_id,
        totalAmount: e.total_amount,
        description: e.description,
        expenseDate: e.expense_date,
        splitType: e.split_type,
        isReversed: !!e.is_reversed,
        isDeleted: !!e.is_deleted,
      })) as any,
      participants: participants.map((p) => ({
        id: p.id,
        expenseId: p.expense_id,
        profileId: p.profile_id,
        allocatedShare: p.allocated_share,
      })) as any,
    });

    const rawInstructions = SettlementEngine.calculateSettlementInstructions(cycleBalances.memberList);
    const instructions: EnrichedSettlementInstruction[] = rawInstructions.map((ins) => ({
      ...ins,
      fromDisplayName: memberNameMap.get(ins.fromProfileId) || ins.fromProfileId,
      toDisplayName: memberNameMap.get(ins.toProfileId) || ins.toProfileId,
    }));

    let totalToReceive = 0;
    let totalToPay = 0;
    let membersReceiving = 0;
    let membersPaying = 0;

    for (const s of cycleBalances.memberList) {
      if (s.netBalanceRupees > 0) {
        totalToReceive += s.netBalanceRupees;
        membersReceiving++;
      } else if (s.netBalanceRupees < 0) {
        totalToPay += Math.abs(s.netBalanceRupees);
        membersPaying++;
      }
    }

    const monthlySpending = Array.from(monthlyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, data]) => ({
        month,
        amount: data.amount,
        count: data.count,
      }));

    const categoryDistribution = Array.from(categoryMap.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        percentage: totalSpending > 0 ? Math.round((amount / totalSpending) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    return {
      groupId,
      cycleId: specificCycleId,
      totalSpending,
      expenseCount: expenses.length,
      memberCount: members.length,
      averageExpense: expenses.length > 0 ? Math.round((totalSpending / expenses.length) * 100) / 100 : 0,
      largestExpense: largest,
      smallestExpense: smallest,
      summary: {
        totalSpending,
        expenseCount: expenses.length,
        memberCount: members.length,
      },
      memberContributions: enrichedMemberContributions,
      memberSharesVsPaid,
      monthlySpending,
      categoryDistribution,
      settlementOverview: {
        totalToReceive,
        totalToPay,
        membersReceiving,
        membersPaying,
        optimizedPayments: instructions.length,
        instructions,
      },
      settlementPlan: instructions,
    };
  }
}
