import { describe, it, expect, beforeEach } from 'vitest';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import { MockRemoteSyncProvider } from '../src/services/SupabaseClient';

describe('KhataCircle — The Signature ZERO Cycle Engine & Immutable History', () => {
  let app: KhataCircleApp;

  beforeEach(async () => {
    app = new KhataCircleApp();
    await app.initialize({
      dbAdapter: new MemoryDatabaseAdapter(),
      remoteProvider: new MockRemoteSyncProvider(),
      initialOnlineStatus: 'offline'
    });
  });

  it('closes active cycle, archives balances, preserves past expenses, and starts fresh cycle at ₹0.00', async () => {
    // 1. Create Profile & Group
    const profile = await app.profileRepo.createOfflineProfile('Krishna Host');
    const { group, initialCycle } = await app.groupRepo.createGroup({
      title: 'Goa Holiday Villa',
      category: 'trip',
      creatorProfileId: profile.id,
      creatorEmail: 'krishna@khatacircle.local'
    });

    expect(initialCycle.cycleNumber).toBe(1);
    expect(initialCycle.status).toBe('active');
    expect(initialCycle.totalSpending).toBe(0);

    // Add friend to group
    const friendId = 'friend-rohan';
    await app.db.run(
      `INSERT INTO group_members (id, group_id, profile_id, user_email, status, role, invited_at, sync_status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['mem-2', group.id, friendId, 'rohan@local', 'accepted', 'member', '2026-11-01', 'synced', '2026-11-01', '2026-11-01']
    );

    // 2. Add Expense in Cycle #1 (Krishna pays ₹4000 for Krishna & Rohan -> ₹2000 each)
    await app.expenseRepo.createExpense({
      cycleId: initialCycle.id,
      payerProfileId: profile.id,
      totalAmount: 4000,
      description: 'Villa Advance Booking',
      participantProfileIds: [profile.id, friendId]
    });

    // Verify active cycle spending is ₹4000
    const activeCycleBeforeZero = await app.groupRepo.getActiveCycle(group.id);
    expect(activeCycleBeforeZero?.totalSpending).toBe(4000);

    // 3. Generate Pre-Closure Zero Preview (Steps 1 & 2 ceremony)
    const preview = await app.zeroCycleEngine.generateCyclePreview({
      groupId: group.id,
      currentUserId: profile.id
    });

    expect(preview.currentCycle.id).toBe(initialCycle.id);
    expect(preview.balances.totalSpendingRupees).toBe(4000);
    expect(preview.hasUnsyncedChanges).toBe(true);
    expect(preview.settlementInstructions.length).toBe(1);
    expect(preview.settlementInstructions[0]?.fromProfileId).toBe(friendId);
    expect(preview.settlementInstructions[0]?.toProfileId).toBe(profile.id);
    expect(preview.settlementInstructions[0]?.amountRupees).toBe(2000);

    // 4. Confirm & Execute ZERO (with allowUnsynced override after user confirmation)
    const zeroResult = await app.zeroCycleEngine.executeZeroCycle({
      groupId: group.id,
      closedByProfileId: profile.id,
      allowUnsynced: true
    });

    expect(zeroResult.archivedCycleId).toBe(initialCycle.id);
    expect(zeroResult.archivedCycleNumber).toBe(1);
    expect(zeroResult.newActiveCycleNumber).toBe(2);
    expect(zeroResult.totalArchivedSpending).toBe(4000);

    // 5. Verify the OLD cycle is ARCHIVED and immutable
    const archivedCycle = await app.db.get<{ status: string; total_spending: number; settlement_snapshot: string }>(
      `SELECT * FROM expense_cycles WHERE id = ?`,
      [initialCycle.id]
    );
    expect(archivedCycle?.status).toBe('archived');
    expect(archivedCycle?.total_spending).toBe(4000);
    expect(archivedCycle?.settlement_snapshot).toBeDefined();

    // 6. Verify NEW cycle is ACTIVE, starts at ₹0.00, and is assigned to the group
    const newActiveCycle = await app.groupRepo.getActiveCycle(group.id);
    expect(newActiveCycle?.id).toBe(zeroResult.newActiveCycleId);
    expect(newActiveCycle?.cycleNumber).toBe(2);
    expect(newActiveCycle?.status).toBe('active');
    expect(newActiveCycle?.totalSpending).toBe(0);

    // 7. Verify OLD expenses are NOT deleted (Data preservation guarantee)
    const allGroupExpenses = await app.db.all(
      `SELECT * FROM expenses WHERE cycle_id = ?`,
      [initialCycle.id]
    );
    expect(allGroupExpenses.length).toBe(1);

    // 8. Verify Historical Report retrieval
    const archivedCycles = await app.historicalReportService.getArchivedCycles(group.id);
    expect(archivedCycles.length).toBe(1);
    expect(archivedCycles[0]?.cycleNumber).toBe(1);

    const fullReport = await app.historicalReportService.getCycleReport(initialCycle.id);
    expect(fullReport).not.toBeNull();
    expect(fullReport?.snapshotData?.totalSpending).toBe(4000);
    expect(fullReport?.expenses.length).toBe(1);
  });
});
