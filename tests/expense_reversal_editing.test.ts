import { describe, it, expect, beforeEach } from 'vitest';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import { MockRemoteSyncProvider } from '../src/services/SupabaseClient';
import { GroupBalanceEngine } from '../src/services/GroupBalanceEngine';

describe('KhataCircle — Phase 4: Expense Editing, Soft Reversal & Immutability', () => {
  let app: KhataCircleApp;
  let remoteProvider: MockRemoteSyncProvider;

  beforeEach(async () => {
    remoteProvider = new MockRemoteSyncProvider();
    app = new KhataCircleApp();
    await app.initialize({
      dbAdapter: new MemoryDatabaseAdapter(),
      remoteProvider,
      initialOnlineStatus: 'online'
    });
  });

  it('updates an active expense and recalculates participant shares and cycle spending', async () => {
    const userA = 'user-a';
    const userB = 'user-b';

    const { group, initialCycle } = await app.groupRepo.createGroup({
      title: 'Flatmate Groceries',
      creatorProfileId: userA,
      creatorEmail: 'a@example.com'
    });

    await app.groupRepo.addMember({
      groupId: group.id,
      userId: userB,
      userEmail: 'b@example.com',
      status: 'accepted'
    });

    // 1. Create initial expense: ₹1000 split equally (₹500 each)
    const { expense: created } = await app.expenseRepo.createExpense({
      cycleId: initialCycle.id,
      payerProfileId: userA,
      totalAmount: 1000,
      description: 'Supermarket Run',
      participantProfileIds: [userA, userB]
    });

    expect(created.totalAmount).toBe(1000);

    // Verify active cycle spending is ₹1000
    let cycle = await app.groupRepo.getActiveCycle(group.id);
    expect(cycle?.totalSpending).toBe(1000);

    // 2. Edit expense: change total to ₹1400 (₹700 each) and update description
    const updated = await app.expenseRepo.updateExpense({
      id: created.id,
      totalAmount: 1400,
      description: 'Supermarket Run + Cleaning Supplies',
      participantProfileIds: [userA, userB],
      updatedByProfileId: userA
    });

    expect(updated.expense.totalAmount).toBe(1400);
    expect(updated.expense.description).toBe('Supermarket Run + Cleaning Supplies');
    expect(updated.participants.length).toBe(2);
    expect(updated.participants[0]?.allocatedShare).toBe(700);
    expect(updated.participants[1]?.allocatedShare).toBe(700);

    // Verify cycle spending is updated from ₹1000 to ₹1400
    cycle = await app.groupRepo.getActiveCycle(group.id);
    expect(cycle?.totalSpending).toBe(1400);
  });

  it('reverses an expense (soft delete), deducting spending and recalculating balances to exclude it', async () => {
    const userA = 'user-a';
    const userB = 'user-b';

    const { group, initialCycle } = await app.groupRepo.createGroup({
      title: 'Road Trip',
      creatorProfileId: userA,
      creatorEmail: 'a@example.com'
    });

    await app.groupRepo.addMember({
      groupId: group.id,
      userId: userB,
      userEmail: 'b@example.com',
      status: 'accepted'
    });

    // Expense 1: Petrol ₹2000 paid by userA for userA & userB (₹1000 each)
    const { expense: exp1 } = await app.expenseRepo.createExpense({
      cycleId: initialCycle.id,
      payerProfileId: userA,
      totalAmount: 2000,
      description: 'Petrol Tank',
      participantProfileIds: [userA, userB]
    });

    // Expense 2: Accidental duplicate ₹2000
    const { expense: exp2 } = await app.expenseRepo.createExpense({
      cycleId: initialCycle.id,
      payerProfileId: userA,
      totalAmount: 2000,
      description: 'Petrol Tank (Duplicate Entry)',
      participantProfileIds: [userA, userB]
    });

    let cycle = await app.groupRepo.getActiveCycle(group.id);
    expect(cycle?.totalSpending).toBe(4000);

    // Reverse Expense 2
    const reversed = await app.expenseRepo.reverseExpense({
      id: exp2.id,
      reversedByProfileId: userA,
      reversalReason: 'Accidental duplicate entry'
    });

    expect(reversed.isReversed).toBe(true);
    expect(reversed.reversedBy).toBe(userA);
    expect(reversed.reversalReason).toBe('Accidental duplicate entry');
    expect(reversed.reversedAt).toBeDefined();

    // Verify cycle total spending is deducted by ₹2000 back to ₹2000
    cycle = await app.groupRepo.getActiveCycle(group.id);
    expect(cycle?.totalSpending).toBe(2000);

    // Verify balances calculation automatically ignores the reversed expense
    const expenses = await app.expenseRepo.getExpensesByCycle(initialCycle.id, true);
    const balances = GroupBalanceEngine.calculateCycleBalances({
      cycleId: initialCycle.id,
      memberProfileIds: [userA, userB],
      expenses,
      participants: [
        { id: 'p1', expenseId: exp1.id, profileId: userA, allocatedShare: 1000, isManualOverride: false, createdAt: '', updatedAt: '' },
        { id: 'p2', expenseId: exp1.id, profileId: userB, allocatedShare: 1000, isManualOverride: false, createdAt: '', updatedAt: '' },
        { id: 'p3', expenseId: exp2.id, profileId: userA, allocatedShare: 1000, isManualOverride: false, createdAt: '', updatedAt: '' },
        { id: 'p4', expenseId: exp2.id, profileId: userB, allocatedShare: 1000, isManualOverride: false, createdAt: '', updatedAt: '' }
      ]
    });

    expect(balances.totalSpendingRupees).toBe(2000);
    const balanceA = balances.memberBalances.get(userA);
    const balanceB = balances.memberBalances.get(userB);
    expect(balanceA?.netBalanceRupees).toBe(1000); // userA is owed ₹1000
    expect(balanceB?.netBalanceRupees).toBe(-1000); // userB owes ₹1000
  });

  it('strictly forbids editing or reversing expenses in archived/closed cycles', async () => {
    const userA = 'user-a';
    const userB = 'user-b';

    const { group, initialCycle } = await app.groupRepo.createGroup({
      title: 'Goa Holiday',
      creatorProfileId: userA,
      creatorEmail: 'a@example.com'
    });

    await app.groupRepo.addMember({
      groupId: group.id,
      userId: userB,
      userEmail: 'b@example.com',
      status: 'accepted'
    });

    const { expense } = await app.expenseRepo.createExpense({
      cycleId: initialCycle.id,
      payerProfileId: userA,
      totalAmount: 3000,
      description: 'Resort Stay',
      participantProfileIds: [userA, userB]
    });

    // Close Cycle #1 via ZERO
    await app.zeroCycleEngine.executeZeroCycle({
      groupId: group.id,
      closedByProfileId: userA,
      allowUnsynced: true
    });

    // Attempting to edit an expense in the now-archived cycle must throw
    await expect(
      app.expenseRepo.updateExpense({
        id: expense.id,
        totalAmount: 3500,
        description: 'Resort Stay with Extra Bed',
        updatedByProfileId: userA
      })
    ).rejects.toThrow('archived/closed cycle');

    // Attempting to reverse an expense in the now-archived cycle must throw
    await expect(
      app.expenseRepo.reverseExpense({
        id: expense.id,
        reversedByProfileId: userA,
        reversalReason: 'Disputed charge'
      })
    ).rejects.toThrow('archived/closed cycle');
  });
});

