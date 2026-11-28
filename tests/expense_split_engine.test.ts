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
});
