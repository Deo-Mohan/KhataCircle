/**
 * KhataCircle — Debt Settlement Engine (Greedy Heap Optimization)
 * Minimizes peer-to-peer transfers using greedy debt matching.
 * Completely decoupled from payment gateways or UPI presentation.
 */

import { MemberBalanceStanding } from './GroupBalanceEngine';
import { GroupExpense, ExpenseParticipant, SettlementEngineMode } from '../types/index';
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

  /**
   * Single-Pool / Treasurer Engine:
   * Routes all negative balances to the top net creditor (Treasurer),
   * and the Treasurer pays out all other net creditors.
   */
  static calculatePoolSettlements(
    standings: MemberBalanceStanding[],
    currency = 'INR'
  ): SettlementInstruction[] {
    const creditors = standings
      .filter((m) => m.netBalancePaise > 0)
      .sort((a, b) => b.netBalancePaise - a.netBalancePaise);
    const debtors = standings
      .filter((m) => m.netBalancePaise < 0)
      .sort((a, b) => a.netBalancePaise - b.netBalancePaise);

    if (creditors.length === 0 || debtors.length === 0) return [];

    const treasurer = creditors[0]!;
    const instructions: SettlementInstruction[] = [];

    for (const d of debtors) {
      const amountPaise = Math.abs(d.netBalancePaise);
      if (amountPaise > 0) {
        instructions.push({
          fromProfileId: d.profileId,
          toProfileId: treasurer.profileId,
          amountPaise,
          amountRupees: toRupees(amountPaise),
          currency,
          note: `Pool contribution to Treasurer: ${d.profileId} to ${treasurer.profileId}`,
        });
      }
    }

    for (let i = 1; i < creditors.length; i++) {
      const c = creditors[i]!;
      if (c.netBalancePaise > 0) {
        instructions.push({
          fromProfileId: treasurer.profileId,
          toProfileId: c.profileId,
          amountPaise: c.netBalancePaise,
          amountRupees: toRupees(c.netBalancePaise),
          currency,
          note: `Pool payout from Treasurer: ${treasurer.profileId} to ${c.profileId}`,
        });
      }
    }

    instructions.sort((a, b) => b.amountRupees - a.amountRupees);
    return instructions;
  }

  /**
   * Exact-Match / Subgroup Optimizer:
   * 1. Settles exact 1-to-1 equal-and-opposite balances first.
   * 2. Settles 3-member zero-sum subgroups (1 debtor = 2 creditors or 2 debtors = 1 creditor).
   * 3. Resolves any remaining nodes using greedy heap matching.
   */
  static calculateExactMatchSettlements(
    standings: MemberBalanceStanding[],
    currency = 'INR'
  ): SettlementInstruction[] {
    const debtors: BalanceNode[] = [];
    const creditors: BalanceNode[] = [];

    for (const m of standings) {
      if (m.netBalancePaise > 0) {
        creditors.push({ profileId: m.profileId, amountPaise: m.netBalancePaise });
      } else if (m.netBalancePaise < 0) {
        debtors.push({ profileId: m.profileId, amountPaise: Math.abs(m.netBalancePaise) });
      }
    }

    const instructions: SettlementInstruction[] = [];

    // Pass 1: Exact 1-to-1 matches
    for (let i = debtors.length - 1; i >= 0; i--) {
      const d = debtors[i]!;
      const matchIdx = creditors.findIndex((c) => c.amountPaise === d.amountPaise);
      if (matchIdx !== -1) {
        const c = creditors[matchIdx]!;
        instructions.push({
          fromProfileId: d.profileId,
          toProfileId: c.profileId,
          amountPaise: d.amountPaise,
          amountRupees: toRupees(d.amountPaise),
          currency,
          note: `Exact-match settlement: ${d.profileId} to ${c.profileId}`,
        });
        debtors.splice(i, 1);
        creditors.splice(matchIdx, 1);
      }
    }

    // Pass 2a: 1 debtor == sum of 2 creditors
    for (let i = debtors.length - 1; i >= 0; i--) {
      const d = debtors[i]!;
      let matched = false;
      for (let a = 0; a < creditors.length && !matched; a++) {
        for (let b = a + 1; b < creditors.length; b++) {
          const c1 = creditors[a]!;
          const c2 = creditors[b]!;
          if (c1.amountPaise + c2.amountPaise === d.amountPaise) {
            instructions.push(
              {
                fromProfileId: d.profileId,
                toProfileId: c1.profileId,
                amountPaise: c1.amountPaise,
                amountRupees: toRupees(c1.amountPaise),
                currency,
                note: `Subgroup exact settlement: ${d.profileId} to ${c1.profileId}`,
              },
              {
                fromProfileId: d.profileId,
                toProfileId: c2.profileId,
                amountPaise: c2.amountPaise,
                amountRupees: toRupees(c2.amountPaise),
                currency,
                note: `Subgroup exact settlement: ${d.profileId} to ${c2.profileId}`,
              }
            );
            debtors.splice(i, 1);
            creditors.splice(b, 1);
            creditors.splice(a, 1);
            matched = true;
            break;
          }
        }
      }
    }

    // Pass 2b: 1 creditor == sum of 2 debtors
    for (let i = creditors.length - 1; i >= 0; i--) {
      const c = creditors[i]!;
      let matched = false;
      for (let a = 0; a < debtors.length && !matched; a++) {
        for (let b = a + 1; b < debtors.length; b++) {
          const d1 = debtors[a]!;
          const d2 = debtors[b]!;
          if (d1.amountPaise + d2.amountPaise === c.amountPaise) {
            instructions.push(
              {
                fromProfileId: d1.profileId,
                toProfileId: c.profileId,
                amountPaise: d1.amountPaise,
                amountRupees: toRupees(d1.amountPaise),
                currency,
                note: `Subgroup exact settlement: ${d1.profileId} to ${c.profileId}`,
              },
              {
                fromProfileId: d2.profileId,
                toProfileId: c.profileId,
                amountPaise: d2.amountPaise,
                amountRupees: toRupees(d2.amountPaise),
                currency,
                note: `Subgroup exact settlement: ${d2.profileId} to ${c.profileId}`,
              }
            );
            creditors.splice(i, 1);
            debtors.splice(b, 1);
            debtors.splice(a, 1);
            matched = true;
            break;
          }
        }
      }
    }

    // Pass 3: Greedy heap for any remainder
    if (debtors.length > 0 && creditors.length > 0) {
      const remainingStandings: MemberBalanceStanding[] = [
        ...creditors.map((c) => ({
          profileId: c.profileId,
          totalPaidPaise: 0,
          totalSharePaise: 0,
          totalPaidRupees: 0,
          totalShareRupees: 0,
          netBalancePaise: c.amountPaise,
          netBalanceRupees: toRupees(c.amountPaise),
          status: 'creditor' as const,
          formattedLabel: '',
        })),
        ...debtors.map((d) => ({
          profileId: d.profileId,
          totalPaidPaise: 0,
          totalSharePaise: 0,
          totalPaidRupees: 0,
          totalShareRupees: 0,
          netBalancePaise: -d.amountPaise,
          netBalanceRupees: -toRupees(d.amountPaise),
          status: 'debtor' as const,
          formattedLabel: '',
        })),
      ];
      instructions.push(...SettlementEngine.calculateSettlementInstructions(remainingStandings, currency));
    }

    instructions.sort((a, b) => b.amountRupees - a.amountRupees);
    return instructions;
  }

  /**
   * Expense-by-Expense / Un-netted Engine:
   * Emits each expense's individual participant share directly to the payer
   * without bilateral or cross-expense netting.
   */
  static calculateDirectExpenseSettlements(
    expenses: GroupExpense[],
    participants: ExpenseParticipant[],
    currency = 'INR'
  ): SettlementInstruction[] {
    const partByExpense = new Map<string, ExpenseParticipant[]>();
    for (const p of participants) {
      const expId = p.expenseId || (p as any).expense_id;
      if (!expId) continue;
      const list = partByExpense.get(expId) || [];
      list.push(p);
      partByExpense.set(expId, list);
    }

    const instructions: SettlementInstruction[] = [];

    for (const exp of expenses) {
      if (exp.isReversed || (exp as any).is_reversed || exp.isDeleted || (exp as any).is_deleted) continue;
      const payerId = exp.payerProfileId || (exp as any).payer_profile_id;
      if (!payerId) continue;
      const parts = partByExpense.get(exp.id) || [];

      for (const p of parts) {
        const pProfId = p.profileId || (p as any).profile_id;
        const rawShare = p.allocatedShare !== undefined ? p.allocatedShare : (p as any).allocated_share;
        const share = Number(rawShare) || 0;
        if (!pProfId || pProfId === payerId || share <= 0) continue;

        const amountPaise = Math.round(share * 100);
        if (amountPaise > 0) {
          instructions.push({
            fromProfileId: pProfId,
            toProfileId: payerId,
            amountPaise,
            amountRupees: toRupees(amountPaise),
            currency,
            note: exp.description ? `Expense: ${exp.description}` : `Direct expense share`,
          });
        }
      }
    }

    instructions.sort((a, b) => b.amountRupees - a.amountRupees);
    return instructions;
  }

  /**
   * Unified dispatcher for all 5 Group Settlement Engines.
   */
  static computeSettlements(params: {
    mode?: SettlementEngineMode;
    expenses: GroupExpense[];
    participants: ExpenseParticipant[];
    standings: MemberBalanceStanding[];
    currency?: string;
  }): SettlementInstruction[] {
    const { mode = 'classic', expenses, participants, standings, currency = 'INR' } = params;
    switch (mode) {
      case 'advance':
        return SettlementEngine.calculateSettlementInstructions(standings, currency);
      case 'pool':
        return SettlementEngine.calculatePoolSettlements(standings, currency);
      case 'exact':
        return SettlementEngine.calculateExactMatchSettlements(standings, currency);
      case 'direct':
        return SettlementEngine.calculateDirectExpenseSettlements(expenses, participants, currency);
      case 'classic':
      default:
        return SettlementEngine.calculateClassicSettlements(expenses, participants, currency);
    }
  }

  static getEngineMeta(mode: SettlementEngineMode = 'classic'): {
    badge: string;
    subtitle: string;
    summaryLine: string;
  } {
    switch (mode) {
      case 'advance':
        return {
          badge: '🧠 Advance',
          subtitle: 'Minimum transfers to square up the circle',
          summaryLine: '🧠 Mode: Advance (Min Transfers)',
        };
      case 'pool':
        return {
          badge: '🏦 Single-Pool',
          subtitle: 'Everyone settles through one group Treasurer',
          summaryLine: '🏦 Mode: Single-Pool (Treasurer)',
        };
      case 'exact':
        return {
          badge: '🎯 Exact-Match',
          subtitle: 'Exact balances & subgroups matched first',
          summaryLine: '🎯 Mode: Exact-Match Optimizer',
        };
      case 'direct':
        return {
          badge: '🧾 Expense-by-Expense',
          subtitle: 'Un-netted bill-by-bill reimbursement',
          summaryLine: '🧾 Mode: Expense-by-Expense (Direct)',
        };
      case 'classic':
      default:
        return {
          badge: '⚡ Classic',
          subtitle: 'Direct bilateral hisaab between members',
          summaryLine: '⚡ Mode: Classic (Direct Hisaab)',
        };
    }
  }
}

