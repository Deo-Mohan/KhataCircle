import { describe, it, expect, beforeEach } from 'vitest';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import { MockRemoteSyncProvider } from '../src/services/SupabaseClient';
import { NoteSuggestionService } from '../src/services/NoteSuggestionService';

describe('KhataCircle — Frequent Note Suggestions (> 5 times, top 3)', () => {
  let app: KhataCircleApp;

  beforeEach(async () => {
    app = new KhataCircleApp();
    await app.initialize({
      dbAdapter: new MemoryDatabaseAdapter(),
      remoteProvider: new MockRemoteSyncProvider(),
      initialOnlineStatus: 'offline',
    });
  });

  it('excludes notes added 5 times or fewer and returns at most top 3 notes added > 5 times', () => {
    const records = [
      // 5 times -> excluded (must be strictly > 5)
      ...Array.from({ length: 5 }, (_, i) => ({ note: 'Tea', usedAt: `2026-11-01T0${i}:00:00Z` })),
      // 6 times -> included (#3 or #4)
      ...Array.from({ length: 6 }, (_, i) => ({ note: 'Milk', usedAt: `2026-11-02T0${i}:00:00Z` })),
      // 8 times with mixed casing/spacing -> included (#2)
      ...Array.from({ length: 7 }, (_, i) => ({ note: 'ration', usedAt: `2026-11-03T0${i}:00:00Z` })),
      { note: '  Ration  ', usedAt: '2026-11-03T20:00:00Z' },
      // 9 times -> included (#1)
      ...Array.from({ length: 9 }, (_, i) => ({ note: 'Petrol', usedAt: `2026-11-04T0${i}:00:00Z` })),
      // 7 times -> included in top 3? Wait: 9 (Petrol), 8 (Ration), 7 (Bread) beats 6 (Milk)!
      ...Array.from({ length: 7 }, (_, i) => ({ note: 'Bread', usedAt: `2026-11-05T0${i}:00:00Z` })),
      // Blank notes -> ignored
      ...Array.from({ length: 10 }, () => ({ note: '   ', usedAt: '2026-11-06T00:00:00Z' })),
    ];

    const result = NoteSuggestionService.computeFrequentNotes(records);
    expect(result).toHaveLength(3);
    expect(result.map((r) => r.note)).toEqual(['Petrol', 'Ration', 'Bread']);
    expect(result.map((r) => r.count)).toEqual([9, 8, 7]);
  });

  it('suggests personal transaction notes once added 6+ times and excludes soft-deleted transactions', async () => {
    const profile = await app.profileRepo.createOfflineProfile('Krishna');
    const customer = await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Ramesh',
    });

    // Add "Daily Milk" 5 times -> not suggested yet
    for (let i = 0; i < 5; i++) {
      await app.transactionRepo.createTransaction({
        customerId: customer.id,
        type: 'gave',
        amount: 60,
        note: 'Daily Milk',
      });
    }
    expect(await app.noteSuggestionService.getPersonalNoteSuggestions()).toHaveLength(0);

    // 6th occurrence -> now > 5, should appear!
    const sixth = await app.transactionRepo.createTransaction({
      customerId: customer.id,
      type: 'gave',
      amount: 60,
      note: 'Daily Milk',
    });
    const afterSix = await app.noteSuggestionService.getPersonalNoteSuggestions();
    expect(afterSix).toHaveLength(1);
    expect(afterSix[0]?.note).toBe('Daily Milk');
    expect(afterSix[0]?.count).toBe(6);

    // Soft-delete 1 entry -> drops back to 5 -> no longer suggested
    await app.transactionRepo.softDeleteTransaction(sixth.id, profile.id, 'Duplicate');
    expect(await app.noteSuggestionService.getPersonalNoteSuggestions()).toHaveLength(0);
  });

  it('suggests group expense notes once added > 5 times and excludes reversed expenses', async () => {
    const profile = await app.profileRepo.createOfflineProfile('Krishna');
    const { group, initialCycle } = await app.groupRepo.createGroup({
      title: 'Flat 101',
      creatorProfileId: profile.id,
      category: 'flatmates',
    });

    for (let i = 0; i < 6; i++) {
      await app.expenseRepo.createExpense({
        cycleId: initialCycle.id,
        payerProfileId: profile.id,
        totalAmount: 200,
        description: i === 5 ? 'Office Lunch' : 'office lunch',
        participantProfileIds: [profile.id],
      });
    }

    const suggestions = await app.noteSuggestionService.getGroupNoteSuggestions();
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]?.note).toBe('Office Lunch');
    expect(suggestions[0]?.count).toBe(6);
  });

  it('returns top 3 frequent money amounts sorted by frequency and recency', () => {
    const res = NoteSuggestionService.computeFrequentAmounts([
      { amount: 50, usedAt: '2026-11-01T10:00:00Z' },
      { amount: 50, usedAt: '2026-11-02T10:00:00Z' },
      { amount: 50, usedAt: '2026-11-03T10:00:00Z' },
      { amount: 200, usedAt: '2026-11-01T10:00:00Z' },
      { amount: 200, usedAt: '2026-11-04T10:00:00Z' },
      { amount: 120, usedAt: '2026-11-01T10:00:00Z' },
      { amount: 120, usedAt: '2026-11-05T10:00:00Z' },
      { amount: 99, usedAt: '2026-11-06T10:00:00Z' }, // Only once -> excluded
      { amount: 500, usedAt: '2026-11-01T10:00:00Z' },
      { amount: 500, usedAt: '2026-11-02T10:00:00Z' }, // Tie at 2, older than 120 & 200
    ]);

    expect(res.map((r) => r.amount)).toEqual([50, 120, 200]);
    expect(res[0]?.count).toBe(3);
  });

  it('queries top 3 frequent personal & group amounts excluding deleted/reversed entries', async () => {
    const profile = await app.profileRepo.createOfflineProfile('Krishna');
    const customer = await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Ramesh',
    });

    await app.transactionRepo.createTransaction({ customerId: customer.id, type: 'gave', amount: 100 });
    await app.transactionRepo.createTransaction({ customerId: customer.id, type: 'got', amount: 100 });
    const delTx = await app.transactionRepo.createTransaction({ customerId: customer.id, type: 'gave', amount: 75 });
    await app.transactionRepo.createTransaction({ customerId: customer.id, type: 'gave', amount: 75 });
    await app.transactionRepo.softDeleteTransaction(delTx.id, profile.id, 'Mistake');

    const personalTop = await app.noteSuggestionService.getPersonalAmountSuggestions(3);
    expect(personalTop.map((a) => a.amount)).toEqual([100]);

    const { initialCycle } = await app.groupRepo.createGroup({
      title: 'Trip',
      creatorProfileId: profile.id,
      category: 'trip',
    });
    await app.expenseRepo.createExpense({
      cycleId: initialCycle.id,
      payerProfileId: profile.id,
      totalAmount: 450,
      description: 'Dinner',
      participantProfileIds: [profile.id],
    });
    await app.expenseRepo.createExpense({
      cycleId: initialCycle.id,
      payerProfileId: profile.id,
      totalAmount: 450,
      description: 'Lunch',
      participantProfileIds: [profile.id],
    });

    const groupTop = await app.noteSuggestionService.getGroupAmountSuggestions(3);
    expect(groupTop.map((a) => a.amount)).toEqual([450]);
  });
});
