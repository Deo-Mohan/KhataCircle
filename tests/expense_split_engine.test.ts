import { describe, it, expect } from 'vitest';
import { ExpenseSplitEngine } from '../src/services/ExpenseSplitEngine';

describe('KhataCircle — Group Expense Split Engine', () => {
  describe('Equal Split Method', () => {
    it('splits evenly across 2 members', () => {
      const res = ExpenseSplitEngine.calculateEqualSplit({
        totalAmountRupees: 1200,
        participantProfileIds: ['user-A', 'user-B'],
        payerProfileId: 'user-A'
      });

      expect(res.participants.length).toBe(2);
      expect(res.participants[0]?.shareRupees).toBe(600);
      expect(res.participants[1]?.shareRupees).toBe(600);
      expect(res.totalAmountPaise).toBe(120000);
    });

    it('splits uneven amounts across 3 members with exact paisa rounding (₹1000 / 3)', () => {
      const res = ExpenseSplitEngine.calculateEqualSplit({
        totalAmountRupees: 1000,
        participantProfileIds: ['user-A', 'user-B', 'user-C'],
        payerProfileId: 'user-A'
      });

      // 100,000 paise / 3 = 33,333 paise each + 1 remainder
      // First member receives 333.34, other two receive 333.33
      expect(res.participants[0]?.shareRupees).toBe(333.34);
      expect(res.participants[1]?.shareRupees).toBe(333.33);
      expect(res.participants[2]?.shareRupees).toBe(333.33);

      // Invariant: sum of shares must strictly equal ₹1000.00
      const sumPaise = res.participants.reduce((acc, p) => acc + p.sharePaise, 0);
      expect(sumPaise).toBe(100000);
    });

    it('splits when payer is NOT in the participants list (e.g. Rahul pays for Krishna and Amit)', () => {
      const res = ExpenseSplitEngine.calculateEqualSplit({
        totalAmountRupees: 800,
        participantProfileIds: ['krishna', 'amit'],
        payerProfileId: 'rahul'
      });

      expect(res.payerProfileId).toBe('rahul');
      expect(res.participants.length).toBe(2);
      expect(res.participants[0]?.profileId).toBe('krishna');
      expect(res.participants[0]?.shareRupees).toBe(400);
      expect(res.participants[1]?.profileId).toBe('amit');
      expect(res.participants[1]?.shareRupees).toBe(400);
    });
  });

  describe('Percentage Split Method', () => {
    it('splits exact percentage breakdown (50%, 30%, 20%)', () => {
      const res = ExpenseSplitEngine.calculatePercentageSplit({
        totalAmountRupees: 1000,
        participantsWithPercentages: [
          { profileId: 'user-A', percentage: 50 },
          { profileId: 'user-B', percentage: 30 },
          { profileId: 'user-C', percentage: 20 }
        ],
        payerProfileId: 'user-A'
      });

      expect(res.participants[0]?.shareRupees).toBe(500);
      expect(res.participants[1]?.shareRupees).toBe(300);
      expect(res.participants[2]?.shareRupees).toBe(200);

      const sum = res.participants.reduce((acc, p) => acc + p.sharePaise, 0);
      expect(sum).toBe(100000);
    });

    it('handles decimal percentages (33.33%, 33.33%, 33.34%) without rounding loss', () => {
      const res = ExpenseSplitEngine.calculatePercentageSplit({
        totalAmountRupees: 1500,
        participantsWithPercentages: [
          { profileId: 'user-A', percentage: 33.33 },
          { profileId: 'user-B', percentage: 33.33 },
          { profileId: 'user-C', percentage: 33.34 }
        ],
        payerProfileId: 'user-A'
      });

      const sum = res.participants.reduce((acc, p) => acc + p.sharePaise, 0);
      expect(sum).toBe(150000);
    });

    it('rejects percentage totals that do not equal 100%', () => {
      expect(() =>
        ExpenseSplitEngine.calculatePercentageSplit({
          totalAmountRupees: 1000,
          participantsWithPercentages: [
            { profileId: 'user-A', percentage: 50 },
            { profileId: 'user-B', percentage: 40 } // Total 90%
          ],
          payerProfileId: 'user-A'
        })
      ).toThrow('Total percentage must equal exactly 100%');
    });

    it('rejects negative percentages', () => {
      expect(() =>
        ExpenseSplitEngine.calculatePercentageSplit({
          totalAmountRupees: 1000,
          participantsWithPercentages: [
            { profileId: 'user-A', percentage: -10 },
            { profileId: 'user-B', percentage: 110 }
          ],
          payerProfileId: 'user-A'
        })
      ).toThrow('invalid negative percentage');
    });
  });

  describe('Custom Amount Split Method', () => {
    it('allows explicit custom amounts that sum to total', () => {
      const res = ExpenseSplitEngine.calculateCustomSplit({
        totalAmountRupees: 1000,
        participantsWithAmounts: [
          { profileId: 'user-A', amountRupees: 500 },
          { profileId: 'user-B', amountRupees: 350 },
          { profileId: 'user-C', amountRupees: 150 }
        ],
        payerProfileId: 'user-A'
      });

      expect(res.participants[0]?.shareRupees).toBe(500);
      expect(res.participants[1]?.shareRupees).toBe(350);
      expect(res.participants[2]?.shareRupees).toBe(150);
    });

    it('rejects mismatched custom totals with actionable error feedback', () => {
      expect(() =>
        ExpenseSplitEngine.calculateCustomSplit({
          totalAmountRupees: 1000,
          participantsWithAmounts: [
            { profileId: 'user-A', amountRupees: 500 },
            { profileId: 'user-B', amountRupees: 300 } // Total 800, expected 1000
          ],
          payerProfileId: 'user-A'
        })
      ).toThrow('does not match expense total');
    });
  });

  describe('Itemized Bill Split Method', () => {
    it('splits line items and pro-rates GST & delivery charges proportionally', () => {
      const res = ExpenseSplitEngine.calculateItemizedSplit({
        items: [
          { name: 'Pasta', amountRupees: 400, assignedProfileIds: ['user-A'] },
          { name: 'Coffee', amountRupees: 200, assignedProfileIds: ['user-B'] },
          { name: 'Garlic Bread', amountRupees: 200, assignedProfileIds: ['user-A', 'user-B'] },
        ],
        extraChargesRupees: 80, // 10% tax/delivery on ₹800 subtotal -> ₹880 grand total
        payerProfileId: 'user-A',
      });

      // user-A subtotal: 400 + 100 = 500 (5/8 of 80 = 50 extra -> 550)
      // user-B subtotal: 200 + 100 = 300 (3/8 of 80 = 30 extra -> 330)
      expect(res.totalAmountRupees).toBe(880);
      expect(res.splitType).toBe('custom');
      expect(res.participants.find((p) => p.profileId === 'user-A')?.shareRupees).toBe(550);
      expect(res.participants.find((p) => p.profileId === 'user-B')?.shareRupees).toBe(330);
    });

    it('handles odd paise remainders and discounts cleanly without losing a paisa', () => {
      const res = ExpenseSplitEngine.calculateItemizedSplit({
        items: [
          { name: 'Pizza', amountRupees: 100, assignedProfileIds: ['user-A', 'user-B', 'user-C'] },
        ],
        extraChargesRupees: 17,
        discountRupees: 7,
        payerProfileId: 'user-A',
      });

      expect(res.totalAmountRupees).toBe(110);
      const sumPaise = res.participants.reduce((acc, p) => acc + p.sharePaise, 0);
      expect(sumPaise).toBe(11000);
    });

    it('rejects unassigned items', () => {
      expect(() =>
        ExpenseSplitEngine.calculateItemizedSplit({
          items: [{ name: 'Fries', amountRupees: 120, assignedProfileIds: [] }],
          payerProfileId: 'user-A',
        })
      ).toThrow('Assign at least one person');
    });
  });

  describe('Shares & Adjustment Split Methods', () => {
    it('splits proportionally by shares (1x, 2x, 1x) with exact paise balance', () => {
      const res = ExpenseSplitEngine.calculateSharesSplit({
        totalAmountRupees: 400,
        participantsWithShares: [
          { profileId: 'user-A', shares: 1 },
          { profileId: 'user-B', shares: 2 },
          { profileId: 'user-C', shares: 1 },
        ],
        payerProfileId: 'user-A',
      });

      expect(res.participants[0]?.shareRupees).toBe(100);
      expect(res.participants[1]?.shareRupees).toBe(200);
      expect(res.participants[2]?.shareRupees).toBe(100);
      const sumPaise = res.participants.reduce((acc, p) => acc + p.sharePaise, 0);
      expect(sumPaise).toBe(40000);
    });

    it('splits equally after applying ±₹ adjustments', () => {
      const res = ExpenseSplitEngine.calculateAdjustmentSplit({
        totalAmountRupees: 420,
        participantsWithAdjustments: [
          { profileId: 'user-A', adjustmentRupees: 0 },
          { profileId: 'user-B', adjustmentRupees: 120 },
          { profileId: 'user-C', adjustmentRupees: 0 },
        ],
        payerProfileId: 'user-A',
      });

      // Remaining 420 - 120 = 300 split 3 ways = 100 each; user-B gets 100 + 120 = 220
      expect(res.participants[0]?.shareRupees).toBe(100);
      expect(res.participants[1]?.shareRupees).toBe(220);
      expect(res.participants[2]?.shareRupees).toBe(100);
      const sumPaise = res.participants.reduce((acc, p) => acc + p.sharePaise, 0);
      expect(sumPaise).toBe(42000);
    });
  });
});
