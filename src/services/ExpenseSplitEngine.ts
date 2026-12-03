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

export interface ItemizedLineInput {
  name: string;
  amountRupees: number;
  assignedProfileIds: string[];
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

  /**
   * Split Method 4 — Itemized Bill Split with Proportional Tax / Delivery / Discount
   * Each line item is divided equally among its assigned participants, and any extra
   * charges (GST, tip, delivery) or discounts are pro-rated proportionally in exact paise.
   */
  static calculateItemizedSplit(params: {
    items: ItemizedLineInput[];
    extraChargesRupees?: number;
    discountRupees?: number;
    payerProfileId: string;
  }): SplitCalculationResult {
    const { items, extraChargesRupees = 0, discountRupees = 0, payerProfileId } = params;

    if (items.length === 0) {
      throw new Error('Add at least one bill item to split');
    }
    if (extraChargesRupees < 0) {
      throw new Error('Tax / delivery charges cannot be negative');
    }
    if (discountRupees < 0) {
      throw new Error('Discount cannot be negative');
    }

    const subtotalByProfile = new Map<string, number>();
    let itemsSubtotalPaise = 0;

    for (const item of items) {
      if (item.amountRupees <= 0) {
        throw new Error(`Item "${item.name || 'Untitled'}" must have an amount greater than zero`);
      }
      if (item.assignedProfileIds.length === 0) {
        throw new Error(`Assign at least one person to "${item.name || 'Untitled'}"`);
      }
      const itemPaise = toPaise(item.amountRupees);
      itemsSubtotalPaise += itemPaise;
      const shares = distributePaiseEqually(itemPaise, item.assignedProfileIds.length);
      item.assignedProfileIds.forEach((profileId, idx) => {
        subtotalByProfile.set(profileId, (subtotalByProfile.get(profileId) || 0) + (shares[idx] ?? 0));
      });
    }

    const netExtraPaise = toPaise(extraChargesRupees) - toPaise(discountRupees);
    const grandTotalPaise = itemsSubtotalPaise + netExtraPaise;

    if (grandTotalPaise <= 0) {
      throw new Error('Grand total after discount must be greater than zero');
    }

    const profileIds = Array.from(subtotalByProfile.keys());
    const extraShares = new Array<number>(profileIds.length).fill(0);

    if (netExtraPaise !== 0) {
      const sign = netExtraPaise >= 0 ? 1 : -1;
      const absExtra = Math.abs(netExtraPaise);
      const remainders: Array<{ idx: number; rem: number }> = [];
      let allocated = 0;

      profileIds.forEach((pId, idx) => {
        const sub = subtotalByProfile.get(pId) || 0;
        const numerator = sub * absExtra;
        const base = Math.floor(numerator / itemsSubtotalPaise);
        extraShares[idx] = sign * base;
        allocated += base;
        remainders.push({ idx, rem: numerator % itemsSubtotalPaise });
      });

      let leftover = absExtra - allocated;
      remainders.sort((a, b) => b.rem - a.rem);
      for (let i = 0; i < remainders.length && leftover > 0; i++) {
        const target = remainders[i];
        if (target) {
          extraShares[target.idx] = (extraShares[target.idx] ?? 0) + sign;
          leftover -= 1;
        }
      }
    }

    const participants: SplitResultParticipant[] = profileIds.map((profileId, idx) => {
      const sharePaise = Math.max(0, (subtotalByProfile.get(profileId) || 0) + (extraShares[idx] ?? 0));
      return {
        profileId,
        sharePaise,
        shareRupees: toRupees(sharePaise),
        percentage: Math.round((sharePaise / grandTotalPaise) * 10000) / 100,
      };
    });

    if (!validatePaiseSum(participants.map((p) => p.sharePaise), grandTotalPaise)) {
      throw new Error('Internal arithmetic error: itemized split sum does not match grand total');
    }

    return {
      totalAmountRupees: toRupees(grandTotalPaise),
      totalAmountPaise: grandTotalPaise,
      splitType: 'custom',
      payerProfileId,
      participants,
    };
  }

  /**
   * Split Method 5 — Shares / Multiplier Split (1x, 2x, 3x)
   * Distributes the bill proportionally by each participant's share count.
   */
  static calculateSharesSplit(params: {
    totalAmountRupees: number;
    participantsWithShares: Array<{ profileId: string; shares: number }>;
    payerProfileId: string;
  }): SplitCalculationResult {
    const { totalAmountRupees, participantsWithShares, payerProfileId } = params;

    if (totalAmountRupees <= 0) {
      throw new Error('Expense amount must be strictly greater than zero');
    }
    if (participantsWithShares.length === 0) {
      throw new Error('At least one participant must be included in the expense');
    }

    let totalShares = 0;
    for (const p of participantsWithShares) {
      if (p.shares < 0) {
        throw new Error(`Shares for ${p.profileId} cannot be negative`);
      }
      totalShares += p.shares;
    }
    if (totalShares <= 0) {
      throw new Error('Total shares across participants must be greater than zero');
    }

    const totalPaise = toPaise(totalAmountRupees);
    const baseShares = participantsWithShares.map((p) => {
      const exact = (totalPaise * p.shares) / totalShares;
      const floored = Math.floor(exact);
      return { floored, rem: exact - floored };
    });

    let distributed = baseShares.reduce((acc, s) => acc + s.floored, 0);
    let leftover = totalPaise - distributed;
    const order = baseShares
      .map((s, idx) => ({ idx, rem: s.rem }))
      .sort((a, b) => b.rem - a.rem);

    const finalPaise = baseShares.map((s) => s.floored);
    for (let i = 0; i < order.length && leftover > 0; i++) {
      const target = order[i];
      if (target) {
        finalPaise[target.idx] = (finalPaise[target.idx] ?? 0) + 1;
        leftover -= 1;
      }
    }

    if (!validatePaiseSum(finalPaise, totalPaise)) {
      throw new Error('Shares split sum failed exact currency balance check');
    }

    const participants: SplitResultParticipant[] = participantsWithShares.map((p, idx) => {
      const sharePaise = finalPaise[idx] ?? 0;
      return {
        profileId: p.profileId,
        sharePaise,
        shareRupees: toRupees(sharePaise),
        percentage: Math.round((sharePaise / totalPaise) * 10000) / 100,
      };
    });

    return {
      totalAmountRupees,
      totalAmountPaise: totalPaise,
      splitType: 'custom',
      payerProfileId,
      participants,
    };
  }

  /**
   * Split Method 6 — Equal + Adjustment Split (Equal ± ₹)
   * Allocates each member's explicit ±₹ adjustment first, then splits the remaining
   * balance equally across all selected participants.
   */
  static calculateAdjustmentSplit(params: {
    totalAmountRupees: number;
    participantsWithAdjustments: Array<{ profileId: string; adjustmentRupees: number }>;
    payerProfileId: string;
  }): SplitCalculationResult {
    const { totalAmountRupees, participantsWithAdjustments, payerProfileId } = params;

    if (totalAmountRupees <= 0) {
      throw new Error('Expense amount must be strictly greater than zero');
    }
    if (participantsWithAdjustments.length === 0) {
      throw new Error('At least one participant must be included in the expense');
    }

    const totalPaise = toPaise(totalAmountRupees);
    const adjustmentsPaise = participantsWithAdjustments.map((p) =>
      Math.round((Number(p.adjustmentRupees) || 0) * 100)
    );
    const totalAdjPaise = adjustmentsPaise.reduce((acc, a) => acc + a, 0);
    const remainingPaise = totalPaise - totalAdjPaise;

    if (remainingPaise < 0) {
      throw new Error('Total extra adjustments cannot exceed the expense amount');
    }

    const count = participantsWithAdjustments.length;
    const baseEqual = Math.floor(remainingPaise / count);
    let rem = remainingPaise - baseEqual * count;

    const finalPaise = participantsWithAdjustments.map((_, idx) => {
      const extra = rem > 0 ? 1 : 0;
      if (rem > 0) rem -= 1;
      const share = baseEqual + extra + (adjustmentsPaise[idx] ?? 0);
      if (share < 0) {
        throw new Error('Negative adjustment makes a member share less than ₹0.00');
      }
      return share;
    });

    if (!validatePaiseSum(finalPaise, totalPaise)) {
      throw new Error('Adjustment split sum failed exact currency balance check');
    }

    const participants: SplitResultParticipant[] = participantsWithAdjustments.map((p, idx) => {
      const sharePaise = finalPaise[idx] ?? 0;
      return {
        profileId: p.profileId,
        sharePaise,
        shareRupees: toRupees(sharePaise),
        percentage: Math.round((sharePaise / totalPaise) * 10000) / 100,
      };
    });

    return {
      totalAmountRupees,
      totalAmountPaise: totalPaise,
      splitType: 'custom',
      payerProfileId,
      participants,
    };
  }
}

