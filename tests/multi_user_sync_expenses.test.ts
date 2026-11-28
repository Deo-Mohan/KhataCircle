import { describe, it, expect, beforeEach } from 'vitest';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import { MockRemoteSyncProvider } from '../src/services/SupabaseClient';

describe('KhataCircle — Phase 4: Multi-User Sync, Realtime Events & Recovery', () => {
  let sharedRemoteProvider: MockRemoteSyncProvider;
  let deviceA: KhataCircleApp;
  let deviceB: KhataCircleApp;

  beforeEach(async () => {
    sharedRemoteProvider = new MockRemoteSyncProvider();

    // Device A (User Krishna)
    deviceA = new KhataCircleApp();
    await deviceA.initialize({
      dbAdapter: new MemoryDatabaseAdapter(),
      remoteProvider: sharedRemoteProvider,
      initialOnlineStatus: 'online'
    });

    // Device B (User Rohan)
    deviceB = new KhataCircleApp();
    await deviceB.initialize({
      dbAdapter: new MemoryDatabaseAdapter(),
      remoteProvider: sharedRemoteProvider,
      initialOnlineStatus: 'online'
    });
  });

  it('synchronizes expenses across devices via background sync and remote pull', async () => {
    const userA = 'krishna-uuid';
    const userB = 'rohan-uuid';

    // 1. Device A creates a group
    const { group, initialCycle } = await deviceA.groupRepo.createGroup({
      title: 'Himalayan Trek',
      creatorProfileId: userA,
      creatorEmail: 'krishna@example.com'
    });

    await deviceA.groupRepo.addMember({
      groupId: group.id,
      userId: userB,
      userEmail: 'rohan@example.com',
      status: 'accepted'
    });

    // 2. Device A adds an expense of ₹3000 (₹1500 each)
    const { expense } = await deviceA.expenseRepo.createExpense({
      cycleId: initialCycle.id,
      payerProfileId: userA,
      totalAmount: 3000,
      description: 'Tent & Equipment Rental',
      participantProfileIds: [userA, userB]
    });

    expect(expense.id).toBeDefined();

    // 3. Device A syncs its pending queue to shared remote provider
    const syncResult = await deviceA.syncEngine.syncPending();
    expect(syncResult.processedCount).toBeGreaterThan(0);
    expect(syncResult.failureCount).toBe(0);

    // 4. Device B pulls remote deltas
    const pullResult = await deviceB.realtimeSyncService.pullRemoteChanges();
    expect(pullResult.pulledCount).toBeGreaterThan(0);
    expect(pullResult.conflictCount).toBe(0);

    // 5. Verify Device B now has the group, cycle, and expense in its local database
    const groupOnB = await deviceB.groupRepo.getGroupById(group.id);
    expect(groupOnB).not.toBeNull();
    expect(groupOnB?.title).toBe('Himalayan Trek');

    const expensesOnB = await deviceB.expenseRepo.getExpensesByCycle(initialCycle.id);
    expect(expensesOnB.length).toBe(1);
    expect(expensesOnB[0]?.totalAmount).toBe(3000);
    expect(expensesOnB[0]?.description).toBe('Tent & Equipment Rental');
  });

  it('delivers incoming realtime push events to UI subscribers and writes to local SQLite', async () => {
    let eventReceived: unknown = null;

    // Device B subscribes to realtime updates
    const unsubscribe = deviceB.realtimeSyncService.subscribe((event) => {
      eventReceived = event;
    });

    const incomingExpense = {
      id: 'realtime-exp-1',
      cycle_id: 'cycle-1',
      payer_profile_id: 'user-a',
      total_amount: 1200,
      description: 'Dinner Bill',
      expense_date: new Date().toISOString(),
      split_type: 'equal',
      is_reversed: 0,
      version: 1,
      sync_status: 'synced',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    // Simulate Supabase Realtime channel pushing an INSERT event
    await deviceB.realtimeSyncService.handleRealtimeEvent('expense', 'INSERT', incomingExpense);

    expect(eventReceived).not.toBeNull();
    expect((eventReceived as { entityType: string })?.entityType).toBe('expense');
    expect((eventReceived as { eventType: string })?.eventType).toBe('INSERT');

    // Verify it was persisted to Device B's local database
    const local = await deviceB.expenseRepo.getExpenseById('realtime-exp-1');
    expect(local).not.toBeNull();
    expect(local?.expense.description).toBe('Dinner Bill');
    expect(local?.expense.totalAmount).toBe(1200);

    unsubscribe();
  });

  it('prevents duplicates when re-pulling identical remote changes (idempotency)', async () => {
    const userA = 'user-a';
    const { group, initialCycle } = await deviceA.groupRepo.createGroup({
      title: 'Office Lunch',
      creatorProfileId: userA,
      creatorEmail: 'a@example.com'
    });

    await deviceA.expenseRepo.createExpense({
      cycleId: initialCycle.id,
      payerProfileId: userA,
      totalAmount: 500,
      description: 'Thali Meals',
      participantProfileIds: [userA]
    });

    await deviceA.syncEngine.syncPending();

    // Pull 1st time
    await deviceB.realtimeSyncService.pullRemoteChanges();
    const count1 = (await deviceB.expenseRepo.getExpensesByCycle(initialCycle.id)).length;
    expect(count1).toBe(1);

    // Pull 2nd time (identical remote deltas)
    await deviceB.realtimeSyncService.pullRemoteChanges('1970-01-01T00:00:00.000Z');
    const count2 = (await deviceB.expenseRepo.getExpensesByCycle(initialCycle.id)).length;
    expect(count2).toBe(1); // Idempotent: must not duplicate
  });

  it('recovers missed realtime events after device comes back online', async () => {
    // Device B is offline and misses events
    deviceB.connectivity.setStatus('offline');

    // Device A adds an expense and syncs to cloud
    const userA = 'user-a';
    const { group, initialCycle } = await deviceA.groupRepo.createGroup({
      title: 'Weekend Camp',
      creatorProfileId: userA,
      creatorEmail: 'a@example.com'
    });

    await deviceA.expenseRepo.createExpense({
      cycleId: initialCycle.id,
      payerProfileId: userA,
      totalAmount: 850,
      description: 'Firewood & Marshmallows',
      participantProfileIds: [userA]
    });

    await deviceA.syncEngine.syncPending();

    // Device B reconnects to internet
    deviceB.connectivity.setStatus('online');

    // Trigger catch-up pull
    const pullResult = await deviceB.realtimeSyncService.pullRemoteChanges();
    expect(pullResult.pulledCount).toBeGreaterThan(0);

    // Verify missed expense was recovered
    const recoveredExpenses = await deviceB.expenseRepo.getExpensesByCycle(initialCycle.id);
    expect(recoveredExpenses.length).toBe(1);
    expect(recoveredExpenses[0]?.description).toBe('Firewood & Marshmallows');
  });
});
