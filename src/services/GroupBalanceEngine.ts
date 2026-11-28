/**
 * KhataCircle — Group Balance Calculation Engine
 * Aggregates all expenses within a cycle to determine each member's exact net standing.
 * Invariant: Sum of all member net balances === 0 paise strictly.
 */

import { GroupExpense, ExpenseParticipant } from '../types/index';
import { toPaise, toRupees, formatCurrency } from '../utils/money';

export interface MemberBalanceStanding {
  profileId: string;
  totalPaidPaise: number;
  totalSharePaise: number;
  netBalancePaise: number;
  totalPaidRupees: number;
  totalShareRupees: number;
  netBalanceRupees: number;
  status: 'creditor' | 'debtor' | 'settled';
  formattedLabel: string; // e.g. "You will receive ₹900" or "You need to pay ₹300"
}

export interface GroupCycleBalancesResult {
  cycleId: string;
  totalSpendingPaise: number;
  totalSpendingRupees: number;
  expenseCount: number;
  memberBalances: Map<string, MemberBalanceStanding>;
  memberList: MemberBalanceStanding[];
  isBalancedZeroSum: boolean;
}

export class GroupBalanceEngine {
  /**
   * Computes the balance standing for all members given a list of expenses and their participants.
   *
   * @param cycleId ID of the active cycle
   * @param memberProfileIds All members currently participating in the group
   * @param expenses All expenses belonging to this cycle
   * @param participants All participant share allocations for these expenses
   */
  static calculateCycleBalances(params: {
    cycleId: string;
    memberProfileIds: string[];
    expenses: GroupExpense[];
    participants: ExpenseParticipant[];
  }): GroupCycleBalancesResult {
    const { cycleId, memberProfileIds, expenses, participants } = params;

    const paidMap = new Map<string, number>();
    const shareMap = new Map<string, number>();

    // Initialize all known group members with 0
    for (const profileId of memberProfileIds) {
      paidMap.set(profileId, 0);
      shareMap.set(profileId, 0);
    }

    // Filter out reversed / soft-deleted expenses
    const activeExpenses = expenses.filter(exp => {
      const expRecord = exp as unknown as Record<string, unknown>;
      return !exp.isReversed && expRecord['is_reversed'] !== 1;
    });
    const activeExpenseIds = new Set(activeExpenses.map(e => e.id));
    const activeParticipants = participants.filter(p => {
      const pRecord = p as unknown as Record<string, unknown>;
      const expId = p.expenseId || (pRecord['expense_id'] as string);
      return activeExpenseIds.has(expId);
    });

    let totalSpendingPaise = 0;

    // 1. Accumulate total payments by payer
    for (const exp of activeExpenses) {
      const expRecord = exp as unknown as Record<string, unknown>;
      const amount = exp.totalAmount !== undefined ? exp.totalAmount : expRecord['total_amount'];
      const payerId = exp.payerProfileId || (expRecord['payer_profile_id'] as string);
      const amountPaise = toPaise(Number(amount));
      totalSpendingPaise += amountPaise;

      const currentPaid = paidMap.get(payerId) ?? 0;
      paidMap.set(payerId, currentPaid + amountPaise);
    }

    // 2. Accumulate shares consumed by participants
    for (const p of activeParticipants) {
      const pRecord = p as unknown as Record<string, unknown>;
      const share = p.allocatedShare !== undefined ? p.allocatedShare : pRecord['allocated_share'];
      const pProfileId = p.profileId || (pRecord['profile_id'] as string);
      const sharePaise = toPaise(Number(share));
      const currentShare = shareMap.get(pProfileId) ?? 0;
      shareMap.set(pProfileId, currentShare + sharePaise);
    }

    // 3. Compute net balance for every member
    const memberBalances = new Map<string, MemberBalanceStanding>();
    const memberList: MemberBalanceStanding[] = [];
    let netCheckSumPaise = 0;

    for (const profileId of memberProfileIds) {
      const totalPaidPaise = paidMap.get(profileId) ?? 0;
      const totalSharePaise = shareMap.get(profileId) ?? 0;
      const netBalancePaise = totalPaidPaise - totalSharePaise;

      netCheckSumPaise += netBalancePaise;

      const netBalanceRupees = toRupees(netBalancePaise);
      let status: MemberBalanceStanding['status'] = 'settled';
      let formattedLabel = 'Settled up';

      if (netBalancePaise > 0) {
        status = 'creditor';
        formattedLabel = `Will receive ${formatCurrency(netBalanceRupees)}`;
      } else if (netBalancePaise < 0) {
        status = 'debtor';
        formattedLabel = `Needs to pay ${formatCurrency(Math.abs(netBalanceRupees))}`;
      }

      const standing: MemberBalanceStanding = {
        profileId,
        totalPaidPaise,
        totalSharePaise,
        netBalancePaise,
        totalPaidRupees: toRupees(totalPaidPaise),
        totalShareRupees: toRupees(totalSharePaise),
        netBalanceRupees,
        status,
        formattedLabel
      };

      memberBalances.set(profileId, standing);
      memberList.push(standing);
    }

    // Invariant verification: Zero-sum balance check
    const isBalancedZeroSum = netCheckSumPaise === 0;
    if (!isBalancedZeroSum) {
      throw new Error(`Group balance integrity violation: net sum is ${netCheckSumPaise} paise (expected 0)`);
    }

    return {
      cycleId,
      totalSpendingPaise,
      totalSpendingRupees: toRupees(totalSpendingPaise),
      expenseCount: expenses.length,
      memberBalances,
      memberList,
      isBalancedZeroSum
    };
  }
}
