import { describe, it, expect } from 'vitest';
import { GroupBalanceEngine } from '../src/services/GroupBalanceEngine';
import { SettlementEngine } from '../src/services/SettlementEngine';
import { UPIPaymentLinkBuilder } from '../src/services/UPIPaymentLinkBuilder';
import { GroupExpense, ExpenseParticipant } from '../src/types/index';

describe('KhataCircle — Group Balance & Greedy Settlement Engine', () => {
  it('calculates group balances across multiple expenses and multiple payers with zero-sum invariant', () => {
    const cycleId = 'cycle-123';
    const memberProfileIds = ['krishna', 'rahul', 'amit'];

    // Expense 1: Krishna paid ₹1200 for all 3 (₹400 each)
    const exp1: GroupExpense = {
      id: 'exp-1',
      cycleId,
      payerProfileId: 'krishna',
      totalAmount: 1200,
      description: 'Dinner',
      expenseDate: '2026-11-01',
      splitType: 'equal',
      version: 1,
      syncStatus: 'synced',
      createdAt: '2026-11-01',
      updatedAt: '2026-11-01'
    };
    const parts1: ExpenseParticipant[] = [
      { id: 'p1', expenseId: 'exp-1', profileId: 'krishna', allocatedShare: 400, isManualOverride: false, createdAt: '', updatedAt: '' },
      { id: 'p2', expenseId: 'exp-1', profileId: 'rahul', allocatedShare: 400, isManualOverride: false, createdAt: '', updatedAt: '' },
      { id: 'p3', expenseId: 'exp-1', profileId: 'amit', allocatedShare: 400, isManualOverride: false, createdAt: '', updatedAt: '' }
    ];

    // Expense 2: Rahul paid ₹600 for Rahul and Amit (₹300 each, Krishna not involved)
    const exp2: GroupExpense = {
      id: 'exp-2',
      cycleId,
      payerProfileId: 'rahul',
      totalAmount: 600,
      description: 'Groceries',
      expenseDate: '2026-11-02',
      splitType: 'equal',
      version: 1,
      syncStatus: 'synced',
      createdAt: '2026-11-02',
      updatedAt: '2026-11-02'
    };
    const parts2: ExpenseParticipant[] = [
      { id: 'p4', expenseId: 'exp-2', profileId: 'rahul', allocatedShare: 300, isManualOverride: false, createdAt: '', updatedAt: '' },
      { id: 'p5', expenseId: 'exp-2', profileId: 'amit', allocatedShare: 300, isManualOverride: false, createdAt: '', updatedAt: '' }
    ];

    const result = GroupBalanceEngine.calculateCycleBalances({
      cycleId,
      memberProfileIds,
      expenses: [exp1, exp2],
      participants: [...parts1, ...parts2]
    });

    expect(result.totalSpendingRupees).toBe(1800);
    expect(result.isBalancedZeroSum).toBe(true);

    // Krishna: paid 1200, share 400 -> net +800
    const krishna = result.memberBalances.get('krishna');
    expect(krishna?.totalPaidRupees).toBe(1200);
    expect(krishna?.totalShareRupees).toBe(400);
    expect(krishna?.netBalanceRupees).toBe(800);
    expect(krishna?.status).toBe('creditor');

    // Rahul: paid 600, share 400 + 300 = 700 -> net -100
    const rahul = result.memberBalances.get('rahul');
    expect(rahul?.totalPaidRupees).toBe(600);
    expect(rahul?.totalShareRupees).toBe(700);
    expect(rahul?.netBalanceRupees).toBe(-100);
    expect(rahul?.status).toBe('debtor');

    // Amit: paid 0, share 400 + 300 = 700 -> net -700
    const amit = result.memberBalances.get('amit');
    expect(amit?.totalPaidRupees).toBe(0);
    expect(amit?.totalShareRupees).toBe(700);
    expect(amit?.netBalanceRupees).toBe(-700);
    expect(amit?.status).toBe('debtor');

    // Verify sum of net balances is 0
    const netSum = krishna!.netBalanceRupees + rahul!.netBalanceRupees + amit!.netBalanceRupees;
    expect(netSum).toBe(0);
  });

  it('settles debts using greedy debt minimization: converts complex balances into minimum transfers', () => {
    // Balances:
    // Krishna = +₹800 (Creditor)
    // Rahul   = -₹100 (Debtor)
    // Amit    = -₹700 (Debtor)
    const standings = [
      {
        profileId: 'krishna',
        totalPaidPaise: 120000,
        totalSharePaise: 40000,
        netBalancePaise: 80000,
        totalPaidRupees: 1200,
        totalShareRupees: 400,
        netBalanceRupees: 800,
        status: 'creditor' as const,
        formattedLabel: 'Will receive ₹800.00'
      },
      {
        profileId: 'rahul',
        totalPaidPaise: 60000,
        totalSharePaise: 70000,
        netBalancePaise: -10000,
        totalPaidRupees: 600,
        totalShareRupees: 700,
        netBalanceRupees: -100,
        status: 'debtor' as const,
        formattedLabel: 'Needs to pay ₹100.00'
      },
      {
        profileId: 'amit',
        totalPaidPaise: 0,
        totalSharePaise: 70000,
        netBalancePaise: -70000,
        totalPaidRupees: 0,
        totalShareRupees: 700,
        netBalanceRupees: -700,
        status: 'debtor' as const,
        formattedLabel: 'Needs to pay ₹700.00'
      }
    ];

    const transfers = SettlementEngine.calculateSettlementInstructions(standings);

    // Greedy matching pairs largest debtor (Amit ₹700) with Krishna (receives ₹700),
    // then Rahul (₹100) with Krishna (receives remaining ₹100). Total 2 transfers (N-1).
    expect(transfers.length).toBe(2);

    expect(transfers[0]?.fromProfileId).toBe('amit');
    expect(transfers[0]?.toProfileId).toBe('krishna');
    expect(transfers[0]?.amountRupees).toBe(700);

    expect(transfers[1]?.fromProfileId).toBe('rahul');
    expect(transfers[1]?.toProfileId).toBe('krishna');
    expect(transfers[1]?.amountRupees).toBe(100);

    // Sum of transfers equals creditor entitlement
    const totalTransferred = transfers.reduce((acc, t) => acc + t.amountRupees, 0);
    expect(totalTransferred).toBe(800);
  });

  it('generates standard UPI deep link without mutating payment state', () => {
    const instruction = {
      fromProfileId: 'amit',
      toProfileId: 'krishna',
      amountPaise: 70000,
      amountRupees: 700,
      currency: 'INR',
      note: 'KhataCircle Settlement'
    };

    const validVpa = 'krishna@okhdfcbank';
    const upiUri = UPIPaymentLinkBuilder.buildUPILink(instruction, validVpa, 'Krishna Rao');

    expect(upiUri).not.toBeNull();
    expect(upiUri).toContain('upi://pay');
    expect(upiUri).toContain('pa=krishna%40okhdfcbank');
    expect(upiUri).toContain('am=700.00');
    expect(upiUri).toContain('cu=INR');

    // Invalid VPA returns null (no crash)
    const invalidUri = UPIPaymentLinkBuilder.buildUPILink(instruction, 'not-a-valid-vpa');
    expect(invalidUri).toBeNull();
  });

  it('calculates classic pairwise bilateral netting matching user hisaab (You ₹80, Suyash ₹200)', () => {
    // 4 members: 'you', 'suyash', 'm3', 'm4'
    // Expense 1: 'you' paid ₹80 (split ₹20 each)
    const exp1: GroupExpense = {
      id: 'exp-you-80',
      cycleId: 'cycle-1',
      payerProfileId: 'you',
      totalAmount: 80,
      description: 'Breakfast',
      expenseDate: '2026-11-27',
      splitType: 'equal',
      version: 1,
      syncStatus: 'synced',
      createdAt: '2026-11-27',
      updatedAt: '2026-11-27',
    };
    const parts1: ExpenseParticipant[] = [
      { id: 'p1', expenseId: 'exp-you-80', profileId: 'you', allocatedShare: 20, isManualOverride: false, createdAt: '', updatedAt: '' },
      { id: 'p2', expenseId: 'exp-you-80', profileId: 'suyash', allocatedShare: 20, isManualOverride: false, createdAt: '', updatedAt: '' },
      { id: 'p3', expenseId: 'exp-you-80', profileId: 'm3', allocatedShare: 20, isManualOverride: false, createdAt: '', updatedAt: '' },
      { id: 'p4', expenseId: 'exp-you-80', profileId: 'm4', allocatedShare: 20, isManualOverride: false, createdAt: '', updatedAt: '' },
    ];

    // Expense 2: 'suyash' paid ₹200 (split ₹50 each)
    const exp2: GroupExpense = {
      id: 'exp-suyash-200',
      cycleId: 'cycle-1',
      payerProfileId: 'suyash',
      totalAmount: 200,
      description: 'Dinner',
      expenseDate: '2026-11-27',
      splitType: 'equal',
      version: 1,
      syncStatus: 'synced',
      createdAt: '2026-11-27',
      updatedAt: '2026-11-27',
    };
    const parts2: ExpenseParticipant[] = [
      { id: 'p5', expenseId: 'exp-suyash-200', profileId: 'you', allocatedShare: 50, isManualOverride: false, createdAt: '', updatedAt: '' },
      { id: 'p6', expenseId: 'exp-suyash-200', profileId: 'suyash', allocatedShare: 50, isManualOverride: false, createdAt: '', updatedAt: '' },
      { id: 'p7', expenseId: 'exp-suyash-200', profileId: 'm3', allocatedShare: 50, isManualOverride: false, createdAt: '', updatedAt: '' },
      { id: 'p8', expenseId: 'exp-suyash-200', profileId: 'm4', allocatedShare: 50, isManualOverride: false, createdAt: '', updatedAt: '' },
    ];

    const classicInstructions = SettlementEngine.calculateClassicSettlements(
      [exp1, exp2],
      [...parts1, ...parts2]
    );

    // Expected pairwise netting:
    // Between 'you' and 'suyash':
    //   'suyash' owes 'you' ₹20 (from exp1)
    //   'you' owes 'suyash' ₹50 (from exp2)
    //   Net: 'you' pays 'suyash' ₹50 - ₹20 = ₹30.
    const youToSuyash = classicInstructions.find(
      (i) => i.fromProfileId === 'you' && i.toProfileId === 'suyash'
    );
    expect(youToSuyash).toBeDefined();
    expect(youToSuyash?.amountRupees).toBe(30);

    // Between 'm3' and 'you': 'm3' owes 'you' ₹20
    const m3ToYou = classicInstructions.find(
      (i) => i.fromProfileId === 'm3' && i.toProfileId === 'you'
    );
    expect(m3ToYou).toBeDefined();
    expect(m3ToYou?.amountRupees).toBe(20);

    // Between 'm3' and 'suyash': 'm3' owes 'suyash' ₹50
    const m3ToSuyash = classicInstructions.find(
      (i) => i.fromProfileId === 'm3' && i.toProfileId === 'suyash'
    );
    expect(m3ToSuyash).toBeDefined();
    expect(m3ToSuyash?.amountRupees).toBe(50);

    // Between 'm4' and 'you': 'm4' owes 'you' ₹20
    const m4ToYou = classicInstructions.find(
      (i) => i.fromProfileId === 'm4' && i.toProfileId === 'you'
    );
    expect(m4ToYou).toBeDefined();
    expect(m4ToYou?.amountRupees).toBe(20);

    // Between 'm4' and 'suyash': 'm4' owes 'suyash' ₹50
    const m4ToSuyash = classicInstructions.find(
      (i) => i.fromProfileId === 'm4' && i.toProfileId === 'suyash'
    );
    expect(m4ToSuyash).toBeDefined();
    expect(m4ToSuyash?.amountRupees).toBe(50);

    // Total transfers in pairwise bilateral netting = 5
    expect(classicInstructions.length).toBe(5);
  });

  it('correctly calculates classic settlements when participants are raw SQLite rows with snake_case fields', () => {
    const rawExpenses: any[] = [
      {
        id: 'exp-1',
        payer_profile_id: 'user_a',
        total_amount: 100,
        is_reversed: 0,
        is_deleted: 0,
      },
    ];

    const rawParticipants: any[] = [
      { id: 'p1', expense_id: 'exp-1', profile_id: 'user_a', allocated_share: 50 },
      { id: 'p2', expense_id: 'exp-1', profile_id: 'user_b', allocated_share: 50 },
    ];

    const settlements = SettlementEngine.calculateClassicSettlements(rawExpenses, rawParticipants);
    expect(settlements.length).toBe(1);
    expect(settlements[0]?.fromProfileId).toBe('user_b');
    expect(settlements[0]?.toProfileId).toBe('user_a');
    expect(settlements[0]?.amountRupees).toBe(50);
  });

  it('routes all settlements through the top creditor in Single-Pool (pool) mode', () => {
    const standings = [
      { profileId: 'treasurer', totalPaidPaise: 100000, totalSharePaise: 40000, totalPaidRupees: 1000, totalShareRupees: 400, netBalancePaise: 60000, netBalanceRupees: 600, status: 'creditor' as const, formattedLabel: '' },
      { profileId: 'creditor2', totalPaidPaise: 50000, totalSharePaise: 30000, totalPaidRupees: 500, totalShareRupees: 300, netBalancePaise: 20000, netBalanceRupees: 200, status: 'creditor' as const, formattedLabel: '' },
      { profileId: 'debtor1', totalPaidPaise: 0, totalSharePaise: 50000, totalPaidRupees: 0, totalShareRupees: 500, netBalancePaise: -50000, netBalanceRupees: -500, status: 'debtor' as const, formattedLabel: '' },
      { profileId: 'debtor2', totalPaidPaise: 0, totalSharePaise: 30000, totalPaidRupees: 0, totalShareRupees: 300, netBalancePaise: -30000, netBalanceRupees: -300, status: 'debtor' as const, formattedLabel: '' },
    ];

    const pool = SettlementEngine.computeSettlements({
      mode: 'pool',
      expenses: [],
      participants: [],
      standings,
    });

    expect(pool.length).toBe(3);
    expect(pool.find((i) => i.fromProfileId === 'debtor1' && i.toProfileId === 'treasurer')?.amountRupees).toBe(500);
    expect(pool.find((i) => i.fromProfileId === 'debtor2' && i.toProfileId === 'treasurer')?.amountRupees).toBe(300);
    expect(pool.find((i) => i.fromProfileId === 'treasurer' && i.toProfileId === 'creditor2')?.amountRupees).toBe(200);
  });

  it('matches exact 1-to-1 and subgroup balances first in Exact-Match (exact) mode', () => {
    const standings = [
      { profileId: 'a', totalPaidPaise: 0, totalSharePaise: 0, totalPaidRupees: 0, totalShareRupees: 0, netBalancePaise: 50000, netBalanceRupees: 500, status: 'creditor' as const, formattedLabel: '' },
      { profileId: 'b', totalPaidPaise: 0, totalSharePaise: 0, totalPaidRupees: 0, totalShareRupees: 0, netBalancePaise: -50000, netBalanceRupees: -500, status: 'debtor' as const, formattedLabel: '' },
      { profileId: 'c', totalPaidPaise: 0, totalSharePaise: 0, totalPaidRupees: 0, totalShareRupees: 0, netBalancePaise: 40000, netBalanceRupees: 400, status: 'creditor' as const, formattedLabel: '' },
      { profileId: 'd', totalPaidPaise: 0, totalSharePaise: 0, totalPaidRupees: 0, totalShareRupees: 0, netBalancePaise: -15000, netBalanceRupees: -150, status: 'debtor' as const, formattedLabel: '' },
      { profileId: 'e', totalPaidPaise: 0, totalSharePaise: 0, totalPaidRupees: 0, totalShareRupees: 0, netBalancePaise: -25000, netBalanceRupees: -250, status: 'debtor' as const, formattedLabel: '' },
    ];

    const exact = SettlementEngine.computeSettlements({
      mode: 'exact',
      expenses: [],
      participants: [],
      standings,
    });

    expect(exact.length).toBe(3);
    expect(exact.find((i) => i.fromProfileId === 'b' && i.toProfileId === 'a')?.amountRupees).toBe(500);
    expect(exact.find((i) => i.fromProfileId === 'd' && i.toProfileId === 'c')?.amountRupees).toBe(150);
    expect(exact.find((i) => i.fromProfileId === 'e' && i.toProfileId === 'c')?.amountRupees).toBe(250);
  });

  it('emits un-netted bill-by-bill transfers in Expense-by-Expense (direct) mode', () => {
    const expenses: any[] = [
      { id: 'e1', payerProfileId: 'alice', totalAmount: 100, description: 'Coffee', isReversed: false, isDeleted: false },
      { id: 'e2', payerProfileId: 'bob', totalAmount: 60, description: 'Snacks', isReversed: false, isDeleted: false },
    ];
    const participants: any[] = [
      { id: 'p1', expenseId: 'e1', profileId: 'alice', allocatedShare: 50 },
      { id: 'p2', expenseId: 'e1', profileId: 'bob', allocatedShare: 50 },
      { id: 'p3', expenseId: 'e2', profileId: 'bob', allocatedShare: 30 },
      { id: 'p4', expenseId: 'e2', profileId: 'alice', allocatedShare: 30 },
    ];

    const direct = SettlementEngine.computeSettlements({
      mode: 'direct',
      expenses,
      participants,
      standings: [],
    });

    expect(direct.length).toBe(2);
    expect(direct.find((i) => i.fromProfileId === 'bob' && i.toProfileId === 'alice')?.amountRupees).toBe(50);
    expect(direct.find((i) => i.fromProfileId === 'alice' && i.toProfileId === 'bob')?.amountRupees).toBe(30);
  });
});

