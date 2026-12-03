/**
 * KhataCircle — Shared Customer Transaction Filter & Analytics Utility
 * Supports filtering ledgers and statements by:
 * - All transactions ('all')
 * - After Prev Tag ('prev_calculated')
 * - Specific Month ('month', YYYY-MM)
 * - Custom Date Range ('date_range', YYYY-MM-DD to YYYY-MM-DD)
 * - Rolling presets ('this_month', '3_months', '6_months', 'this_year')
 */

import { PersonalTransaction, GroupExpense, GroupMember, ExpenseParticipant, SettlementEngineMode } from '../types/index';
import { CustomerAnalyticsSummary } from '../services/CustomerAnalyticsEngine';
import { CircleAnalyticsSummary } from '../services/CircleAnalyticsEngine';
import { GroupBalanceEngine } from '../services/GroupBalanceEngine';
import { SettlementEngine } from '../services/SettlementEngine';

export type StatementFilterMode =
  | 'all'
  | 'prev_calculated'
  | 'month'
  | 'date_range'
  | 'this_month'
  | '3_months'
  | '6_months'
  | 'this_year';

export interface StatementFilterState {
  mode: StatementFilterMode;
  selectedMonth?: string; // YYYY-MM
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
}

export function sortTransactionsNewestFirst(transactions: PersonalTransaction[]): PersonalTransaction[] {
  return [...transactions].sort((a, b) => {
    const dateDiff = new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime();
    if (dateDiff !== 0) return dateDiff;
    return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
  });
}

export function filterCustomerTransactions(
  transactions: PersonalTransaction[],
  filter: StatementFilterState
): PersonalTransaction[] {
  const sorted = sortTransactionsNewestFirst(transactions);

  if (filter.mode === 'all') {
    return sorted;
  }

  if (filter.mode === 'prev_calculated') {
    const latestCalcIndex = sorted.findIndex((t) => t.isCalculated);
    if (latestCalcIndex === -1) {
      return sorted;
    }
    return sorted.slice(0, latestCalcIndex);
  }

  if (filter.mode === 'month' && filter.selectedMonth) {
    return sorted.filter((t) => (t.transactionDate || '').startsWith(filter.selectedMonth!));
  }

  if (filter.mode === 'date_range' && filter.startDate && filter.endDate) {
    return sorted.filter((t) => {
      const d = (t.transactionDate || '').split('T')[0] || '';
      return Boolean(d && d >= filter.startDate! && d <= filter.endDate!);
    });
  }

  const now = new Date();
  let thresholdIso: string | null = null;
  if (filter.mode === 'this_month') {
    thresholdIso = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  } else if (filter.mode === '3_months') {
    thresholdIso = new Date(now.getFullYear(), now.getMonth() - 2, 1).toISOString();
  } else if (filter.mode === '6_months') {
    thresholdIso = new Date(now.getFullYear(), now.getMonth() - 5, 1).toISOString();
  } else if (filter.mode === 'this_year') {
    thresholdIso = new Date(now.getFullYear(), 0, 1).toISOString();
  }

  if (thresholdIso) {
    return sorted.filter((t) => (t.transactionDate || '') >= thresholdIso!);
  }

  return sorted;
}

export function computeAnalyticsFromTransactions(
  transactions: PersonalTransaction[]
): CustomerAnalyticsSummary {
  let totalGave = 0;
  let totalGot = 0;
  let gaveCount = 0;
  let gotCount = 0;
  let largest: { amount: number; type: 'gave' | 'got'; date: string } | null = null;
  let smallest: { amount: number; type: 'gave' | 'got'; date: string } | null = null;

  const monthlyMap = new Map<string, { gave: number; got: number }>();

  for (const r of transactions) {
    const amt = r.amount || 0;
    if (r.type === 'gave') {
      totalGave += amt;
      gaveCount++;
    } else {
      totalGot += amt;
      gotCount++;
    }

    if (!largest || amt > largest.amount) {
      largest = { amount: amt, type: r.type, date: r.transactionDate };
    }
    if (!smallest || amt < smallest.amount) {
      smallest = { amount: amt, type: r.type, date: r.transactionDate };
    }

    const monthKey = r.transactionDate ? r.transactionDate.slice(0, 7) : 'Unknown';
    const currentMonth = monthlyMap.get(monthKey) || { gave: 0, got: 0 };
    if (r.type === 'gave') {
      currentMonth.gave += amt;
    } else {
      currentMonth.got += amt;
    }
    monthlyMap.set(monthKey, currentMonth);
  }

  const netBalance = totalGave - totalGot;
  const count = transactions.length;
  const totalVolume = totalGave + totalGot;
  const average = count > 0 ? Math.round((totalVolume / count) * 100) / 100 : 0;

  const monthlyTrend = Array.from(monthlyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, data]) => ({
      month,
      gave: data.gave,
      got: data.got,
      net: data.gave - data.got,
    }));

  return {
    totalGave,
    totalGot,
    netBalance,
    transactionCount: count,
    gaveCount,
    gotCount,
    largestTransaction: largest,
    smallestTransaction: smallest,
    averageTransaction: average,
    monthlyTrend,
    typeDistribution: {
      gavePercent: totalVolume > 0 ? Math.round((totalGave / totalVolume) * 100) : 0,
      gotPercent: totalVolume > 0 ? Math.round((totalGot / totalVolume) * 100) : 0,
    },
  };
}

export function formatStatementPeriodLabel(
  filter: StatementFilterState,
  latestCalculatedTx?: PersonalTransaction | null
): string {
  switch (filter.mode) {
    case 'prev_calculated': {
      if (latestCalculatedTx?.transactionDate) {
        const d = new Date(latestCalculatedTx.transactionDate).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
        return `After Prev Tag (${d})`;
      }
      return 'After Prev Tag';
    }
    case 'month': {
      if (filter.selectedMonth) {
        const [y, m] = filter.selectedMonth.split('-');
        const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const idx = parseInt(m || '1', 10) - 1;
        return `${names[idx] || m} ${y}`;
      }
      return 'Selected Month';
    }
    case 'date_range':
      return `${filter.startDate || ''} to ${filter.endDate || ''}`;
    case 'this_month':
      return 'This Month';
    case '3_months':
      return 'Last 3 Months';
    case '6_months':
      return 'Last 6 Months';
    case 'this_year':
      return 'This Year';
    default:
      return 'All Time';
  }
}

export type CircleStatementFilterMode = 'all' | 'month' | 'date_range';

export interface CircleStatementFilterState {
  mode: CircleStatementFilterMode;
  selectedMonth?: string; // YYYY-MM
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
}

export function sortCircleExpensesNewestFirst(expenses: GroupExpense[]): GroupExpense[] {
  return [...expenses].sort((a, b) => {
    const dateDiff = new Date(b.expenseDate).getTime() - new Date(a.expenseDate).getTime();
    if (dateDiff !== 0) return dateDiff;
    return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
  });
}

export function filterCircleExpenses(
  expenses: GroupExpense[],
  filter: CircleStatementFilterState
): GroupExpense[] {
  const active = sortCircleExpensesNewestFirst(
    expenses.filter((e) => !e.isDeleted && !e.isReversed)
  );

  if (filter.mode === 'month' && filter.selectedMonth) {
    return active.filter((e) => (e.expenseDate || '').startsWith(filter.selectedMonth!));
  }

  if (filter.mode === 'date_range' && filter.startDate && filter.endDate) {
    return active.filter((e) => {
      const d = (e.expenseDate || '').split('T')[0] || '';
      return Boolean(d && d >= filter.startDate! && d <= filter.endDate!);
    });
  }

  return active;
}

export function formatCirclePeriodLabel(
  filter: CircleStatementFilterState,
  defaultLabel = 'Active Cycle'
): string {
  if (filter.mode === 'month' && filter.selectedMonth) {
    const [y, m] = filter.selectedMonth.split('-');
    const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const idx = parseInt(m || '1', 10) - 1;
    return `${names[idx] || m} ${y}`;
  }
  if (filter.mode === 'date_range') {
    return `${filter.startDate || ''} to ${filter.endDate || ''}`;
  }
  return defaultLabel;
}

export function computeCircleAnalyticsFromExpenses(params: {
  groupId: string;
  cycleId?: string;
  expenses: GroupExpense[];
  members: GroupMember[];
  participants: ExpenseParticipant[];
  settlementEngine?: SettlementEngineMode;
}): CircleAnalyticsSummary {
  const { groupId, cycleId = '', expenses, members, participants, settlementEngine = 'classic' } = params;
  const memberNameMap = new Map<string, string>();
  const memberIds: string[] = [];

  for (const m of members) {
    if (m.status !== 'accepted') continue;
    const id = m.userId || (m as any).profileId || m.userEmail || m.id;
    memberIds.push(id);
    memberNameMap.set(id, m.displayName || m.userEmail || 'Member');
  }

  let totalSpending = 0;
  let largest: CircleAnalyticsSummary['largestExpense'] = null;
  let smallest: CircleAnalyticsSummary['smallestExpense'] = null;

  const payerMap = new Map<string, { totalPaid: number; count: number }>();
  const categoryMap = new Map<string, number>();
  const monthlyMap = new Map<string, { amount: number; count: number }>();

  for (const exp of expenses) {
    const amt = exp.totalAmount || 0;
    totalSpending += amt;
    const payerName = memberNameMap.get(exp.payerProfileId) || 'Member';

    if (!largest || amt > largest.amount) {
      largest = { id: exp.id, description: exp.description, amount: amt, date: exp.expenseDate, payerName };
    }
    if (!smallest || amt < smallest.amount) {
      smallest = { id: exp.id, description: exp.description, amount: amt, date: exp.expenseDate, payerName };
    }

    const pData = payerMap.get(exp.payerProfileId) || { totalPaid: 0, count: 0 };
    pData.totalPaid += amt;
    pData.count++;
    payerMap.set(exp.payerProfileId, pData);

    const cat = exp.category || 'Other';
    categoryMap.set(cat, (categoryMap.get(cat) || 0) + amt);

    const monthKey = exp.expenseDate ? exp.expenseDate.slice(0, 7) : 'Unknown';
    const mData = monthlyMap.get(monthKey) || { amount: 0, count: 0 };
    mData.amount += amt;
    mData.count++;
    monthlyMap.set(monthKey, mData);
  }

  const expenseIds = new Set(expenses.map((e) => e.id));
  const filteredParticipants = participants.filter((p) => expenseIds.has(p.expenseId));

  const shareMap = new Map<string, number>();
  for (const p of filteredParticipants) {
    shareMap.set(p.profileId, (shareMap.get(p.profileId) || 0) + (p.allocatedShare || 0));
  }

  const memberSharesVsPaid = Array.from(memberNameMap.entries())
    .map(([profileId, displayName]) => {
      const paid = payerMap.get(profileId)?.totalPaid || 0;
      const share = shareMap.get(profileId) || 0;
      const diff = paid - share;
      const status: 'receive' | 'pay' | 'settled' =
        diff > 0.01 ? 'receive' : diff < -0.01 ? 'pay' : 'settled';
      return { profileId, displayName, totalPaid: paid, actualShare: share, netStanding: diff, status };
    })
    .sort((a, b) => b.netStanding - a.netStanding);

  const memberContributions = Array.from(memberNameMap.entries())
    .map(([profileId, displayName]) => {
      const paidData = payerMap.get(profileId) || { totalPaid: 0, count: 0 };
      const percentage = totalSpending > 0 ? Math.round((paidData.totalPaid / totalSpending) * 100) : 0;
      const standing = memberSharesVsPaid.find((s) => s.profileId === profileId);
      return {
        profileId,
        displayName,
        totalPaid: paidData.totalPaid,
        totalShare: standing?.actualShare || 0,
        netStanding: standing?.status || ('settled' as const),
        percentage,
        expenseCount: paidData.count,
      };
    })
    .sort((a, b) => b.totalPaid - a.totalPaid);

  const cycleBalances = GroupBalanceEngine.calculateCycleBalances({
    cycleId,
    memberProfileIds: memberIds,
    expenses,
    participants: filteredParticipants,
  });

  const rawInstructions = SettlementEngine.computeSettlements({
    mode: settlementEngine,
    expenses,
    participants: filteredParticipants,
    standings: cycleBalances.memberList,
  });

  const instructions = rawInstructions.map((ins) => ({
    ...ins,
    fromDisplayName: memberNameMap.get(ins.fromProfileId) || ins.fromProfileId,
    toDisplayName: memberNameMap.get(ins.toProfileId) || ins.toProfileId,
  }));

  const categoryDistribution = Array.from(categoryMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([category, amount]) => ({
      category,
      amount,
      percentage: totalSpending > 0 ? Math.round((amount / totalSpending) * 100) : 0,
    }));

  const monthlySpending = Array.from(monthlyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, d]) => ({ month, amount: d.amount, count: d.count }));

  let totalToReceive = 0;
  let totalToPay = 0;
  let membersReceiving = 0;
  let membersPaying = 0;
  for (const s of memberSharesVsPaid) {
    if (s.netStanding > 0.01) {
      totalToReceive += s.netStanding;
      membersReceiving++;
    } else if (s.netStanding < -0.01) {
      totalToPay += Math.abs(s.netStanding);
      membersPaying++;
    }
  }

  return {
    groupId,
    cycleId,
    totalSpending,
    expenseCount: expenses.length,
    memberCount: memberIds.length,
    averageExpense: expenses.length > 0 ? Math.round((totalSpending / expenses.length) * 100) / 100 : 0,
    largestExpense: largest,
    smallestExpense: smallest,
    summary: {
      totalSpending,
      expenseCount: expenses.length,
      memberCount: memberIds.length,
    },
    memberContributions,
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
