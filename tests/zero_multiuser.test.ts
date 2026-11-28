import { describe, it, expect, beforeEach } from 'vitest';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import { MockRemoteSyncProvider } from '../src/services/SupabaseClient';

describe('KhataCircle — Phase 4: Multi-User ZERO Cycle Closure & Unsynced Protections', () => {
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

  it('detects pending unsynced mutations and warns before closing the expense cycle', async () => {
    const ownerId = 'owner-krishna';
    const memberId = 'member-rohan';

    // 1. Create group and add member
    const { group, initialCycle } = await app.groupRepo.createGroup({
      title: 'Manali Expedition',
      creatorProfileId: ownerId,
      creatorEmail: 'krishna@example.com'
    });

    await app.groupRepo.addMember({
      groupId: group.id,
      userId: memberId,
      userEmail: 'rohan@example.com',
      role: 'member',
      status: 'accepted'
    });

    // 2. Add an expense while offline (queues pending mutation in sync_queue)
    app.connectivity.setStatus('offline');

    await app.expenseRepo.createExpense({
      cycleId: initialCycle.id,
      payerProfileId: ownerId,
      totalAmount: 5000,
      description: 'Cottage Booking',
      participantProfileIds: [ownerId, memberId]
    });

    // 3. Pre-closure ZERO Preview must detect unsynced mutations
    const preview = await app.zeroCycleEngine.generateCyclePreview({
      groupId: group.id,
      currentUserId: ownerId
    });

    expect(preview.hasUnsyncedChanges).toBe(true);
    expect(preview.pendingUnsyncedCount).toBeGreaterThan(0);
    expect(preview.balances.totalSpendingRupees).toBe(5000);

    // 4. Executing ZERO without sync or allowUnsynced override must throw warning error
    await expect(
      app.zeroCycleEngine.executeZeroCycle({
        groupId: group.id,
        closedByProfileId: ownerId
      })
    ).rejects.toThrow('Some changes are waiting to sync');

    // 5. User can choose to proceed anyway with explicit bypass
    const resultWithOverride = await app.zeroCycleEngine.executeZeroCycle({
      groupId: group.id,
      closedByProfileId: ownerId,
      allowUnsynced: true
    });

    expect(resultWithOverride.archivedCycleId).toBe(initialCycle.id);
    expect(resultWithOverride.newActiveCycleNumber).toBe(2);
    expect(resultWithOverride.totalArchivedSpending).toBe(5000);
  });

  it('enforces role-based permissions: only group owner or admin can initiate ZERO', async () => {
    const ownerId = 'owner-krishna';
    const adminId = 'admin-vikram';
    const regularMemberId = 'member-rohan';

    const { group, initialCycle } = await app.groupRepo.createGroup({
      title: 'Apartment 301',
      creatorProfileId: ownerId,
      creatorEmail: 'krishna@example.com'
    });

    // Add admin member
    await app.groupRepo.addMember({
      groupId: group.id,
      userId: adminId,
      userEmail: 'vikram@example.com',
      role: 'admin',
      status: 'accepted'
    });

    // Add regular member
    await app.groupRepo.addMember({
      groupId: group.id,
      userId: regularMemberId,
      userEmail: 'rohan@example.com',
      role: 'member',
      status: 'accepted'
    });

    // Add expense in Cycle #1
    await app.expenseRepo.createExpense({
      cycleId: initialCycle.id,
      payerProfileId: ownerId,
      totalAmount: 1800,
      description: 'Wi-Fi & Electricity',
      participantProfileIds: [ownerId, adminId, regularMemberId]
    });

    // 1. Regular member attempts to close cycle -> Must be rejected
    await expect(
      app.zeroCycleEngine.executeZeroCycle({
        groupId: group.id,
        closedByProfileId: regularMemberId,
        allowUnsynced: true
      })
    ).rejects.toThrow('Unauthorized: Only group owner or admin can close the expense cycle');

    // 2. Admin member closes cycle -> Permitted
    const adminResult = await app.zeroCycleEngine.executeZeroCycle({
      groupId: group.id,
      closedByProfileId: adminId,
      allowUnsynced: true
    });

    expect(adminResult.archivedCycleId).toBe(initialCycle.id);
    expect(adminResult.newActiveCycleNumber).toBe(2);

    // 3. Active cycle is now Cycle #2 starting at ₹0.00
    const activeCycle = await app.groupRepo.getActiveCycle(group.id);
    expect(activeCycle?.cycleNumber).toBe(2);
    expect(activeCycle?.totalSpending).toBe(0);
  });
});

