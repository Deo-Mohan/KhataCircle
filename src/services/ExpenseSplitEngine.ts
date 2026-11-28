/**
 * KhataCircle — Group Expense Split Engine
 * Independent domain calculation engine supporting Equal, Percentage, and Custom split methods.
 * Strictly uses integer minor-unit paise calculations to preserve exact monetary totals.
 */

import { toPaise, toRupees, distributePaiseEqually, validatePaiseSum } from '../utils/money';
import { SplitType } from '../types/index';

export interface SplitResultParticipant {
  profileId: string;
  sharePaise: number;
  shareRupees: number;
  percentage?: number;
}

export interface SplitCalculationResult {
  totalAmountRupees: number;
  totalAmountPaise: number;
  splitType: SplitType;
  payerProfileId: string;
  participants: SplitResultParticipant[];
}

export class ExpenseSplitEngine {
  /**
   * Split Method 1 — Equal Split
   * Divides totalAmount among participants with deterministic remainder distribution.
   */
  static calculateEqualSplit(params: {
    totalAmountRupees: number;
    participantProfileIds: string[];
    payerProfileId: string;
  }): SplitCalculationResult {
    const { totalAmountRupees, participantProfileIds, payerProfileId } = params;

    if (totalAmountRupees <= 0) {
      throw new Error('Expense amount must be strictly greater than zero');
    }
    if (participantProfileIds.length === 0) {
      throw new Error('At least one participant must be included in the expense');
    }

    const totalPaise = toPaise(totalAmountRupees);
    const sharesPaise = distributePaiseEqually(totalPaise, participantProfileIds.length);

    if (!validatePaiseSum(sharesPaise, totalPaise)) {
      throw new Error('Internal arithmetic error: equal split sum does not match total amount');
    }

    const participants: SplitResultParticipant[] = participantProfileIds.map((profileId, index) => {
      const sharePaise = sharesPaise[index] ?? 0;
      return {
        profileId,
        sharePaise,
        shareRupees: toRupees(sharePaise),
        percentage: Math.round((sharePaise / totalPaise) * 10000) / 100
      };
    });

    return {
      totalAmountRupees,
      totalAmountPaise: totalPaise,
      splitType: 'equal',
      payerProfileId,
      participants
    };
  }

  /**
   * Split Method 2 — Percentage Split
   * Divides totalAmount according to specified percentages (must sum to exactly 100%).
   */
  static calculatePercentageSplit(params: {
    totalAmountRupees: number;
    participantsWithPercentages: Array<{ profileId: string; percentage: number }>;
    payerProfileId: string;
  }): SplitCalculationResult {
    const { totalAmountRupees, participantsWithPercentages, payerProfileId } = params;

    if (totalAmountRupees <= 0) {
      throw new Error('Expense amount must be strictly greater than zero');
    }
    if (participantsWithPercentages.length === 0) {
      throw new Error('At least one participant must be included in the expense');
    }

    // 1. Validate percentages
    let totalPercentage = 0;
    for (const p of participantsWithPercentages) {
      if (p.percentage < 0) {
        throw new Error(`Participant ${p.profileId} has invalid negative percentage: ${p.percentage}%`);
      }
      if (p.percentage > 100) {
        throw new Error(`Participant ${p.profileId} has percentage exceeding 100%: ${p.percentage}%`);
      }
      totalPercentage += p.percentage;
    }

    // Allow slight float tolerance for percentage sum (e.g. 33.33 + 33.33 + 33.34 = 100)
    if (Math.abs(totalPercentage - 100) > 0.01) {
      throw new Error(`Total percentage must equal exactly 100%. Received: ${totalPercentage}%`);
    }

    const totalPaise = toPaise(totalAmountRupees);
    let distributedPaise = 0;
    const initialSharesPaise: number[] = [];

    // Calculate base paise for each
    for (const p of participantsWithPercentages) {
      const share = Math.floor((totalPaise * p.percentage) / 100);
      initialSharesPaise.push(share);
      distributedPaise += share;
    }

    // Distribute remainder single paise to make sum equal exactly totalPaise
    let remainder = totalPaise - distributedPaise;
    const finalSharesPaise = initialSharesPaise.map((share) => {
      if (remainder > 0) {
        remainder--;
        return share + 1;
      }
      return share;
    });

    if (!validatePaiseSum(finalSharesPaise, totalPaise)) {
      throw new Error('Percentage split sum failed exact currency balance check');
    }

    const participants: SplitResultParticipant[] = participantsWithPercentages.map((p, index) => {
      const sharePaise = finalSharesPaise[index] ?? 0;
      return {
        profileId: p.profileId,
        sharePaise,
        shareRupees: toRupees(sharePaise),
        percentage: p.percentage
      };
    });

    return {
      totalAmountRupees,
      totalAmountPaise: totalPaise,
      splitType: 'percentage',
      payerProfileId,
      participants
    };
  }

  /**
   * Split Method 3 — Custom Amount Split
   * Accepts explicit amounts per participant. Sum must equal totalAmountRupees strictly.
   */
  static calculateCustomSplit(params: {
    totalAmountRupees: number;
    participantsWithAmounts: Array<{ profileId: string; amountRupees: number }>;
    payerProfileId: string;
  }): SplitCalculationResult {
    const { totalAmountRupees, participantsWithAmounts, payerProfileId } = params;

    if (totalAmountRupees <= 0) {
      throw new Error('Expense amount must be strictly greater than zero');
    }
    if (participantsWithAmounts.length === 0) {
      throw new Error('At least one participant must be included in the expense');
    }

    const expectedTotalPaise = toPaise(totalAmountRupees);
    let sumPaise = 0;

    const participants: SplitResultParticipant[] = participantsWithAmounts.map(p => {
      if (p.amountRupees < 0) {
        throw new Error(`Custom amount for ${p.profileId} cannot be negative: ₹${p.amountRupees}`);
      }
      const sharePaise = toPaise(p.amountRupees);
      sumPaise += sharePaise;

      return {
        profileId: p.profileId,
        sharePaise,
        shareRupees: toRupees(sharePaise),
        percentage: Math.round((sharePaise / expectedTotalPaise) * 10000) / 100
      };
    });

    if (sumPaise !== expectedTotalPaise) {
      const diffRupees = toRupees(Math.abs(expectedTotalPaise - sumPaise));
      const direction = sumPaise < expectedTotalPaise ? 'under' : 'over';
      throw new Error(
        `Custom amounts sum (₹${toRupees(sumPaise)}) does not match expense total (₹${totalAmountRupees}). You are ${direction} by ₹${diffRupees}.`
      );
    }

    return {
      totalAmountRupees,
      totalAmountPaise: expectedTotalPaise,
      splitType: 'custom',
      payerProfileId,
      participants
    };
  }
}

