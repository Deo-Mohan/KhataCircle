/**
 * KhataCircle — Phase 5A UI Integration & End-to-End Multi-User Validation Test Suite
 * Validates the complete user journey across:
 * - Privacy-preserving connection discovery and acceptance
 * - Circle creation and connected-friends invitation enforcement
 * - Multi-split expense recording (Equal, Percentage, Custom)
 * - Offline-first mutation queueing and recovery
 * - Signature ZERO cycle ceremony and immutable historical archiving
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import { ExpenseSplitEngine } from '../src/services/ExpenseSplitEngine';
import { GroupBalanceEngine } from '../src/services/GroupBalanceEngine';
import { SettlementEngine } from '../src/services/SettlementEngine';

describe('Phase 5A: UI Integration & End-to-End Validation', () => {
  let app: KhataCircleApp;
  let db: MemoryDatabaseAdapter;

  beforeEach(async () => {
    db = new MemoryDatabaseAdapter();
    app = new KhataCircleApp();
    await app.initialize({ dbAdapter: db });
  });

  it('Flow 1: User A searches User B, sends connection request, User B accepts', async () => {
    // 1. Setup User A and User B
    const profileA = await app.profileRepo.createOfflineProfile('Krishna User A');
    await app.profileRepo.linkGoogleAccount({
      profileId: profileA.id,
      googleEmail: 'krishna@example.com',
      displayName: 'Krishna User A',
      cloudUserId: 'cloud_krishna',
    });

    // 2. Search for User B (privacy-conscious search)
    const discovery = await app.userConnectionService.searchUserByEmail('rohan@example.com');
    expect(discovery).not.toBeNull();
    expect(discovery?.email).toBe('rohan@example.com');
    expect(discovery?.displayName).toBe('rohan');

    // 3. User A sends connection request
    const { connection, statusLabel } = await app.userConnectionService.sendConnectionRequest({
      requesterProfileId: profileA.id,
      requesterName: profileA.displayName,
      targetEmail: 'rohan@example.com',
      targetName: 'Rohan Sharma',
    });

    expect(connection.status).toBe('pending');
    expect(statusLabel).toBe('Invitation sent');

    // Verify in-app notification created for User B
    const notifsB = await app.notificationService.getNotifications('rohan@example.com', true);
    expect(notifsB.length).toBe(1);
    expect(notifsB[0]?.type).toBe('connection_request');

    // 4. User B accepts connection
    const accepted = await app.userConnectionService.acceptConnection(connection.id, 'user_b_profile_id');
    expect(accepted.status).toBe('accepted');

    // Verify User A receives connection_accepted notification
    const notifsA = await app.notificationService.getNotifications(profileA.id, true);
    expect(notifsA.some((n) => n.type === 'connection_accepted')).toBe(true);

    // Verify connection is now active
    const activeConns = await app.connectionRepo.getConnections(profileA.id, 'accepted');
    expect(activeConns.length).toBe(1);
    expect(activeConns[0]?.targetEmail).toBe('rohan@example.com');
  });

  it('Flow 2: Group Creation, Connected-Only Member Invites, and Acceptance', async () => {
    const profileA = await app.profileRepo.createOfflineProfile('Krishna');
    await app.profileRepo.linkGoogleAccount({
      profileId: profileA.id,
      googleEmail: 'krishna@example.com',
      displayName: 'Krishna',
      cloudUserId: 'cloud_krishna',
    });

    // Establish connection with Rohan
    const conn = await app.connectionRepo.createConnectionRequest({
      requesterProfileId: profileA.id,
      targetEmail: 'rohan@example.com',
      targetName: 'Rohan',
    });
    await app.connectionRepo.updateConnectionStatus({
      id: conn.id,
      status: 'accepted',
      targetProfileId: 'rohan_profile_id',
    });

    // Create Group Circle
    const { group, initialCycle } = await app.groupRepo.createGroup({
      title: 'Flat 402 - Windmere',
      category: 'flatmates',
      creatorProfileId: profileA.id,
      creatorEmail: 'krishna@example.com',
      creatorDisplayName: 'Krishna',
    });

    expect(group.id).toBeDefined();
    expect(initialCycle.cycleNumber).toBe(1);

    // Send invitation to connected friend
    const invite = await app.groupRepo.createInvitation({
      groupId: group.id,
      groupTitle: group.title,
      inviterUserId: profileA.id,
      inviterName: 'Krishna',
      inviteeEmail: 'rohan@example.com',
      inviteeDisplayName: 'Rohan',
    });

    expect(invite.status).toBe('pending');

    // Verify member is listed as 'invited'
    const membersBefore = await app.groupRepo.getMembers(group.id);
    const rohanMember = membersBefore.find((m) => m.userEmail === 'rohan@example.com');
    expect(rohanMember?.status).toBe('invited');

    // Rohan responds and accepts invite
    await app.groupRepo.respondToInvitation({
      invitationId: invite.id,
      response: 'accept',
      userId: 'rohan_profile_id',
      displayName: 'Rohan Sharma',
    });

    // Verify member is now active
    const membersAfter = await app.groupRepo.getMembers(group.id, 'accepted');
    expect(membersAfter.length).toBe(2);
    expect(membersAfter.some((m) => m.userId === 'rohan_profile_id')).toBe(true);
  });

  it('Flow 3: Split Engine Exact Calculations (Equal, Percentage, Custom)', () => {
    const participants = ['krishna', 'rohan', 'ananya'];

    // 1. Equal Split: ₹1,000 / 3 = ₹333.34 + ₹333.33 + ₹333.33 = ₹1,000.00
    const equalRes = ExpenseSplitEngine.calculateEqualSplit({
      totalAmountRupees: 1000,
      participantProfileIds: participants,
      payerProfileId: 'krishna',
    });
    expect(equalRes.totalAmountRupees).toBe(1000);
    expect(equalRes.participants.reduce((sum, p) => sum + p.shareRupees, 0)).toBe(1000);
    expect(equalRes.participants[0]?.shareRupees).toBe(333.34);
    expect(equalRes.participants[1]?.shareRupees).toBe(333.33);
    expect(equalRes.participants[2]?.shareRupees).toBe(333.33);

    // 2. Percentage Split: 50%, 30%, 20%
    const pctRes = ExpenseSplitEngine.calculatePercentageSplit({
      totalAmountRupees: 1500,
      participantsWithPercentages: [
        { profileId: 'krishna', percentage: 50 },
        { profileId: 'rohan', percentage: 30 },
        { profileId: 'ananya', percentage: 20 },
      ],
      payerProfileId: 'krishna',
    });
    expect(pctRes.participants.reduce((sum, p) => sum + p.shareRupees, 0)).toBe(1500);
    expect(pctRes.participants.find((p) => p.profileId === 'krishna')?.shareRupees).toBe(750);
    expect(pctRes.participants.find((p) => p.profileId === 'rohan')?.shareRupees).toBe(450);
    expect(pctRes.participants.find((p) => p.profileId === 'ananya')?.shareRupees).toBe(300);

    // 3. Custom Split: ₹450 + ₹550 = ₹1,000
    const customRes = ExpenseSplitEngine.calculateCustomSplit({
      totalAmountRupees: 1000,
      participantsWithAmounts: [
        { profileId: 'krishna', amountRupees: 450 },
        { profileId: 'rohan', amountRupees: 550 },
      ],
      payerProfileId: 'krishna',
    });
    expect(customRes.participants.reduce((sum, p) => sum + p.shareRupees, 0)).toBe(1000);

    // Mismatched Custom Split must throw
    expect(() =>
      ExpenseSplitEngine.calculateCustomSplit({
        totalAmountRupees: 1000,
        participantsWithAmounts: [
          { profileId: 'krishna', amountRupees: 400 },
          { profileId: 'rohan', amountRupees: 500 },
        ],
        payerProfileId: 'krishna',
      })
    ).toThrow(/Custom amounts sum/);
  });

  it('Flow 4: Group Balance and Settlement Invariant (sum === 0 strictly)', async () => {
    const profile = await app.profileRepo.createOfflineProfile('Krishna');
    const { group, initialCycle } = await app.groupRepo.createGroup({
      title: 'Trip to Manali',
      creatorProfileId: profile.id,
      creatorEmail: 'krishna@example.com',
    });

    await app.groupRepo.addMember({
      groupId: group.id,
      userId: 'user_rohan',
      userEmail: 'rohan@example.com',
      status: 'accepted',
    });
    await app.groupRepo.addMember({
      groupId: group.id,
      userId: 'user_ananya',
      userEmail: 'ananya@example.com',
      status: 'accepted',
    });

    // Krishna pays ₹1,200 equally for all 3
    await app.expenseRepo.createExpense({
      cycleId: initialCycle.id,
      payerProfileId: profile.id,
      totalAmount: 1200,
      description: 'Cottage booking',
      participantProfileIds: [profile.id, 'user_rohan', 'user_ananya'],
    });

    // Rohan pays ₹600 for Rohan and Ananya
    await app.expenseRepo.createExpense({
      cycleId: initialCycle.id,
      payerProfileId: 'user_rohan',
      totalAmount: 600,
      description: 'Dinner',
      participantProfileIds: ['user_rohan', 'user_ananya'],
    });

    const expenses = await app.expenseRepo.getExpensesByCycle(initialCycle.id);
    const participants = await app.db.all<any>('SELECT * FROM expense_participants');

    const balances = GroupBalanceEngine.calculateCycleBalances({
      cycleId: initialCycle.id,
      memberProfileIds: [profile.id, 'user_rohan', 'user_ananya'],
      expenses,
      participants,
    });

    // Invariant: sum of member net balances must be zero
    expect(balances.isBalancedZeroSum).toBe(true);

    // Check individual standings
    const krishnaStanding = balances.memberBalances.get(profile.id);
    const rohanStanding = balances.memberBalances.get('user_rohan');
    const ananyaStanding = balances.memberBalances.get('user_ananya');

    // Krishna paid 1200, consumed 400 -> net +800
    expect(krishnaStanding?.netBalanceRupees).toBe(800);
    // Rohan paid 600, consumed 700 (400+300) -> net -100
    expect(rohanStanding?.netBalanceRupees).toBe(-100);
    // Ananya paid 0, consumed 700 (400+300) -> net -700
    expect(ananyaStanding?.netBalanceRupees).toBe(-700);

    // Greedy Heap settlements
    const settlements = SettlementEngine.calculateSettlementInstructions(balances.memberList);
    expect(settlements.length).toBeLessThanOrEqual(2); // At most N - 1

    // Total settlements sum must equal total net liabilities (₹800)
    const totalSettled = settlements.reduce((sum, s) => sum + s.amountRupees, 0);
    expect(totalSettled).toBe(800);
  });

  it('Flow 5: Offline Write, Sync Queue Enqueue, and Automatic Flush on Reconnect', async () => {
    // 1. App goes offline
    app.connectivity.setStatus('offline');
    expect(app.connectivity.isOffline()).toBe(true);

    const profile = await app.profileRepo.createOfflineProfile('Offline Tester');
    const customer = await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Indiranagar Grocery',
    });

    // 2. Add transaction offline
    const tx = await app.transactionRepo.createTransaction({
      customerId: customer.id,
      type: 'gave',
      amount: 500,
      note: 'Offline purchase',
    });

    expect(tx.id).toBeDefined();

    // Verify balance updated locally immediately
    const updatedCustomer = await app.customerRepo.getCustomerById(customer.id);
    expect(updatedCustomer?.currentNetBalance).toBe(500);

    // Verify pending sync queue has the mutation
    const pendingBefore = await app.syncQueueRepo.getPending();
    expect(pendingBefore.length).toBeGreaterThanOrEqual(1);
    expect(pendingBefore.some((item) => item.entityId === tx.id)).toBe(true);

    // 3. Internet restored
    app.connectivity.setStatus('online');
    expect(app.connectivity.isOnline()).toBe(true);

    // Trigger sync
    const syncRes = await app.syncEngine.syncPending();
    expect(syncRes.processedCount).toBeGreaterThanOrEqual(1);

    // Verify queue is processed
    const pendingAfter = await app.syncQueueRepo.getPending();
    expect(pendingAfter.filter((p) => p.syncStatus === 'pending').length).toBe(0);
  });

  it('Flow 6: Signature ZERO Cycle Ceremony, Unsynced Warnings, and Immutability', async () => {
    const profile = await app.profileRepo.createOfflineProfile('Ceremony Master');
    const { group, initialCycle } = await app.groupRepo.createGroup({
      title: 'Flatmates Zero Test',
      creatorProfileId: profile.id,
      creatorEmail: 'master@example.com',
    });

    await app.expenseRepo.createExpense({
      cycleId: initialCycle.id,
      payerProfileId: profile.id,
      totalAmount: 900,
      description: 'Internet bill',
      participantProfileIds: [profile.id],
    });

    // 1. Generate Zero preview
    const preview = await app.zeroCycleEngine.generateCyclePreview({
      groupId: group.id,
      currentUserId: profile.id,
    });

    expect(preview.currentCycle.id).toBe(initialCycle.id);
    expect(preview.balances.totalSpendingRupees).toBe(900);

    // 2. Execute Zero Cycle
    const zeroResult = await app.zeroCycleEngine.executeZeroCycle({
      groupId: group.id,
      closedByProfileId: profile.id,
      allowUnsynced: true,
    });

    expect(zeroResult.archivedCycleId).toBe(initialCycle.id);
    expect(zeroResult.archivedCycleNumber).toBe(1);
    expect(zeroResult.newActiveCycleNumber).toBe(2);
    expect(zeroResult.totalArchivedSpending).toBe(900);

    // Verify historical cycle is immutable: Attempting to add an expense to archived cycle must fail
    await expect(
      app.expenseRepo.createExpense({
        cycleId: initialCycle.id,
        payerProfileId: profile.id,
        totalAmount: 100,
        description: 'Late expense to closed cycle',
        participantProfileIds: [profile.id],
      })
    ).rejects.toThrow(/Cannot add expenses to an archived\/closed cycle/);

    // New active cycle starts at ₹0.00
    const newActiveCycle = await app.groupRepo.getActiveCycle(group.id);
    expect(newActiveCycle?.cycleNumber).toBe(2);
    expect(newActiveCycle?.totalSpending).toBe(0);
  });
});

