import { describe, it, expect, beforeEach } from 'vitest';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import { MockRemoteSyncProvider } from '../src/services/SupabaseClient';

describe('KhataCircle — Phase 4: Group Management, Explicit Membership & Invitations', () => {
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

  it('assigns creator role as owner when creating a group circle', async () => {
    const creatorId = 'krishna-profile-id';
    const { group, initialCycle } = await app.groupRepo.createGroup({
      title: 'Goa Trip 2026',
      category: 'trip',
      creatorProfileId: creatorId,
      creatorEmail: 'krishna@example.com',
      creatorDisplayName: 'Krishna'
    });

    expect(group.id).toBeDefined();
    expect(group.title).toBe('Goa Trip 2026');
    expect(initialCycle.cycleNumber).toBe(1);

    // Verify creator is automatically added as 'owner' with 'accepted' status
    const members = await app.groupRepo.getMembers(group.id);
    expect(members.length).toBe(1);
    expect(members[0]?.profileId).toBe(creatorId);
    expect(members[0]?.role).toBe('owner');
    expect(members[0]?.status).toBe('accepted');
    expect(members[0]?.joinedAt).toBeDefined();
  });

  it('handles group invitation lifecycle: invite, accept, and active membership', async () => {
    const creatorId = 'krishna-profile-id';
    const { group } = await app.groupRepo.createGroup({
      title: 'Flat 402 Expenses',
      category: 'home',
      creatorProfileId: creatorId,
      creatorEmail: 'krishna@example.com'
    });

    const inviteeEmail = 'rohan@example.com';
    const inviteeProfileId = 'rohan-profile-id';

    // 1. Owner invites Rohan
    const invitation = await app.groupRepo.createInvitation({
      groupId: group.id,
      inviterProfileId: creatorId,
      inviteeEmail,
      inviteeDisplayName: 'Rohan Sharma'
    });

    expect(invitation.status).toBe('pending');
    expect(invitation.inviteeEmail).toBe(inviteeEmail);

    // Verify Rohan appears in group members with 'invited' status
    const memberRow = await app.groupRepo.getMember(group.id, inviteeEmail);
    expect(memberRow).not.toBeNull();
    expect(memberRow?.status).toBe('invited');
    expect(memberRow?.role).toBe('member');

    // 2. Invitee queries their pending invitations
    const pendingInvites = await app.groupRepo.getInvitationsForUser(inviteeEmail);
    expect(pendingInvites.length).toBe(1);
    expect(pendingInvites[0]?.groupId).toBe(group.id);

    // 3. Invitee accepts the invitation
    const acceptedInvitation = await app.groupRepo.respondToInvitation({
      invitationId: invitation.id,
      response: 'accept',
      inviteeProfileId
    });

    expect(acceptedInvitation.status).toBe('accepted');
    expect(acceptedInvitation.respondedAt).toBeDefined();

    // Verify Rohan is now an active 'accepted' group member
    const updatedMember = await app.groupRepo.getMember(group.id, inviteeEmail);
    expect(updatedMember?.status).toBe('accepted');
    expect(updatedMember?.profileId).toBe(inviteeProfileId);
    expect(updatedMember?.joinedAt).toBeDefined();
  });

  it('handles declining group invitations', async () => {
    const { group } = await app.groupRepo.createGroup({
      title: 'Weekend Trek',
      category: 'trip',
      creatorProfileId: 'creator-id',
      creatorEmail: 'creator@example.com'
    });

    const inviteeEmail = 'priya@example.com';
    const invitation = await app.groupRepo.createInvitation({
      groupId: group.id,
      inviterProfileId: 'creator-id',
      inviteeEmail
    });

    // Decline invitation
    const declined = await app.groupRepo.respondToInvitation({
      invitationId: invitation.id,
      response: 'decline'
    });

    expect(declined.status).toBe('declined');
    const memberRow = await app.groupRepo.getMember(group.id, inviteeEmail);
    expect(memberRow?.status).toBe('declined');
  });

  it('allows a member to leave or be removed without deleting their historical expenses', async () => {
    const creatorId = 'krishna-id';
    const { group, initialCycle } = await app.groupRepo.createGroup({
      title: 'College Reunion',
      category: 'other',
      creatorProfileId: creatorId,
      creatorEmail: 'krishna@example.com'
    });

    // Add member Rohan
    const rohanId = 'rohan-id';
    await app.groupRepo.addMember({
      groupId: group.id,
      profileId: rohanId,
      userEmail: 'rohan@example.com',
      role: 'member',
      status: 'accepted'
    });

    // Rohan pays ₹1500 for Krishna and Rohan (₹750 each)
    const { expense } = await app.expenseRepo.createExpense({
      cycleId: initialCycle.id,
      payerProfileId: rohanId,
      totalAmount: 1500,
      description: 'Breakfast Cafe Bill',
      participantProfileIds: [creatorId, rohanId]
    });

    expect(expense.id).toBeDefined();

    // Rohan leaves the group
    const leftMember = await app.groupRepo.updateMemberStatus({
      groupId: group.id,
      profileId: rohanId,
      status: 'left'
    });

    expect(leftMember.status).toBe('left');
    expect(leftMember.leftAt).toBeDefined();

    // Verify historical expense record is STILL intact and preserved
    const expensesAfterLeave = await app.expenseRepo.getExpensesByCycle(initialCycle.id);
    expect(expensesAfterLeave.length).toBe(1);
    expect(expensesAfterLeave[0]?.payerProfileId).toBe(rohanId);
    expect(expensesAfterLeave[0]?.totalAmount).toBe(1500);

    // Verify active cycle spending still accounts for Rohan's contribution
    const activeCycle = await app.groupRepo.getActiveCycle(group.id);
    expect(activeCycle?.totalSpending).toBe(1500);
  });

  it('guarantees created groups persist and are listed by getGroups without disappearing', async () => {
    const creatorId = 'krishna-profile-id';
    const { group } = await app.groupRepo.createGroup({
      title: 'Flat 101 Bangalore',
      category: 'home',
      creatorProfileId: creatorId,
      creatorEmail: 'krishna@example.com'
    });

    const groups = await app.groupRepo.getGroups(creatorId);
    expect(groups.length).toBeGreaterThanOrEqual(1);
    const found = groups.find((g) => g.id === group.id);
    expect(found).toBeDefined();
    expect(found?.title).toBe('Flat 101 Bangalore');
  });
});
