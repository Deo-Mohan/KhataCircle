/**
 * KhataCircle — Debt Settlement Engine (Greedy Heap Optimization)
 * Minimizes peer-to-peer transfers using greedy debt matching.
 * Completely decoupled from payment gateways or UPI presentation.
 */

import { MemberBalanceStanding } from './GroupBalanceEngine';
import { GroupExpense, ExpenseParticipant } from '../types/index';
import { toRupees } from '../utils/money';

export interface SettlementInstruction {
  fromProfileId: string;
  toProfileId: string;
  amountPaise: number;
  amountRupees: number;
  currency: string;
  note: string;
}

interface BalanceNode {
  profileId: string;
  amountPaise: number;
}

export class SettlementEngine {
  /**
   * Classic Engine: Direct Pairwise Bilateral Netting
   * Calculates direct settlements between the person who paid and each participant.
   * Direct debt between each pair is netted out:
   * e.g. User paid ₹80 (split ₹20 each to Suyash, Rahul, Vineet).
   * Suyash paid ₹200 (split ₹50 each to User, Rahul, Vineet).
   * Between User and Suyash: User owes Suyash 50 - 20 = ₹30 (User will pay ₹30 to Suyash).
   * Rahul will pay ₹20 to User, and ₹50 to Suyash.
   * Vineet will pay ₹20 to User, and ₹50 to Suyash.
   */
  static calculateClassicSettlements(
    expenses: GroupExpense[],
    participants: ExpenseParticipant[],
    currency = 'INR'
  ): SettlementInstruction[] {
    // Map of directed pairwise debt in paise: "debtorId->creditorId" => amountPaise
    const pairDebt = new Map<string, number>();

    // Index participants by expenseId for fast matching (defensively handling camelCase and snake_case)
    const partByExpense = new Map<string, ExpenseParticipant[]>();
    for (const p of participants) {
      const expId = p.expenseId || (p as any).expense_id;
      if (!expId) continue;
      const list = partByExpense.get(expId) || [];
      list.push(p);
      partByExpense.set(expId, list);
    }

    for (const exp of expenses) {
      if (exp.isReversed || (exp as any).is_reversed || exp.isDeleted || (exp as any).is_deleted) continue;
      const payerId = exp.payerProfileId || (exp as any).payer_profile_id;
      if (!payerId) continue;
      const expId = exp.id;
      const parts = partByExpense.get(expId) || [];

      for (const p of parts) {
        const pProfId = p.profileId || (p as any).profile_id;
        const rawShare = p.allocatedShare !== undefined ? p.allocatedShare : (p as any).allocated_share;
        const share = Number(rawShare) || 0;

        if (!pProfId || pProfId === payerId) continue;
        if (share <= 0) continue;

        const sharePaise = Math.round(share * 100);
        const key = `${pProfId}->${payerId}`;
        pairDebt.set(key, (pairDebt.get(key) || 0) + sharePaise);
      }
    }

    // Collect all member IDs involved in any obligation
    const memberIdSet = new Set<string>();
    for (const key of pairDebt.keys()) {
      const [fromId, toId] = key.split('->');
      if (fromId) memberIdSet.add(fromId);
      if (toId) memberIdSet.add(toId);
    }
    const memberIds = Array.from(memberIdSet);

    // Bilateral offset for every distinct pair (i < j)
    const instructions: SettlementInstruction[] = [];

    for (let i = 0; i < memberIds.length; i++) {
      for (let j = i + 1; j < memberIds.length; j++) {
        const idA = memberIds[i];
        const idB = memberIds[j];
        if (!idA || !idB) continue;

        const validIdA: string = idA;
        const validIdB: string = idB;

        const debtAtoB = pairDebt.get(`${validIdA}->${validIdB}`) || 0;
        const debtBtoA = pairDebt.get(`${validIdB}->${validIdA}`) || 0;

        if (debtAtoB > debtBtoA) {
          const netPaise = debtAtoB - debtBtoA;
          if (netPaise > 0) {
            instructions.push({
              fromProfileId: validIdA,
              toProfileId: validIdB,
              amountPaise: netPaise,
              amountRupees: toRupees(netPaise),
              currency,
              note: `Direct bilateral settlement: ${validIdA} to ${validIdB}`
            });
          }
        } else if (debtBtoA > debtAtoB) {
          const netPaise = debtBtoA - debtAtoB;
          if (netPaise > 0) {
            instructions.push({
              fromProfileId: validIdB,
              toProfileId: validIdA,
              amountPaise: netPaise,
              amountRupees: toRupees(netPaise),
              currency,
              note: `Direct bilateral settlement: ${validIdB} to ${validIdA}`
            });
          }
        }
      }
    }

    // Sort: highest amount first
    instructions.sort((a, b) => b.amountRupees - a.amountRupees);
    return instructions;
  }

  /**
   * Advance Engine: Greedy Heap Debt Minimization
   * Minimizes peer-to-peer transfers using greedy debt matching.
   * Yields at most N - 1 transactions across the group.
   */
  static calculateSettlementInstructions(
    standings: MemberBalanceStanding[],
    currency = 'INR'
  ): SettlementInstruction[] {
    const debtors: BalanceNode[] = [];
    const creditors: BalanceNode[] = [];

    // Separate members into positive creditors and negative debtors
    for (const member of standings) {
      if (member.netBalancePaise > 0) {
        creditors.push({ profileId: member.profileId, amountPaise: member.netBalancePaise });
      } else if (member.netBalancePaise < 0) {
        // Store debtor obligations as positive values for matching
        debtors.push({ profileId: member.profileId, amountPaise: Math.abs(member.netBalancePaise) });
      }
    }

    const instructions: SettlementInstruction[] = [];

    // Greedy matching loop
    while (debtors.length > 0 && creditors.length > 0) {
      // Sort to simulate max-heap (highest debtor first, highest creditor first)
      debtors.sort((a, b) => b.amountPaise - a.amountPaise);
      creditors.sort((a, b) => b.amountPaise - a.amountPaise);

      const maxDebtor = debtors[0];
      const maxCreditor = creditors[0];

      if (!maxDebtor || !maxCreditor) break;

      // Transfer amount is the minimum of debtor debt and creditor entitlement
      const transferPaise = Math.min(maxDebtor.amountPaise, maxCreditor.amountPaise);

      if (transferPaise > 0) {
        instructions.push({
          fromProfileId: maxDebtor.profileId,
          toProfileId: maxCreditor.profileId,
          amountPaise: transferPaise,
          amountRupees: toRupees(transferPaise),
          currency,
          note: `KhataCircle Settlement: ${maxDebtor.profileId} to ${maxCreditor.profileId}`
        });

        maxDebtor.amountPaise -= transferPaise;
        maxCreditor.amountPaise -= transferPaise;
      }

      // Remove settled nodes
      if (maxDebtor.amountPaise === 0) {
        debtors.shift();
      }
      if (maxCreditor.amountPaise === 0) {
        creditors.shift();
      }
    }

    return instructions;
  }
}

