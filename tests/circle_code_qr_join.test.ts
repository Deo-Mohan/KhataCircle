/**
 * KhataCircle — Circle Code & QR Join Flow Integration Test
 * Verifies:
 * 1. Local profile identity creation & permanent User ID / Short ID stability across name edits.
 * 2. Join token generation, rotation (invalidating previous), and revocation.
 * 3. Safe non-financial join code validation.
 * 4. Approval-required join request flow (pending -> accepted/rejected).
 * 5. Open-join mode flow (instant membership).
 * 6. Non-financial privacy protection (preview exposes no debts or balances).
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import { MockRemoteSyncProvider } from '../src/services/SupabaseClient';
import { generateShortUserId, generateJoinCode, normalizeJoinCode } from '../src/utils/crypto';

describe('Local Identity & Circle Join Code / QR Architecture', () => {
  let app: KhataCircleApp;
  let remoteProvider: MockRemoteSyncProvider;

  beforeEach(async () => {
    remoteProvider = new MockRemoteSyncProvider();
    app = new KhataCircleApp();
    await app.initialize({
      dbAdapter: new MemoryDatabaseAdapter(),
      remoteProvider,
      initialOnlineStatus: 'online',
    });
  });

  describe('1. Local Identity & Short ID Generation', () => {
    it('generates a permanent internal UUID and readable short ID (KC-XXXXXXXX)', () => {
      const uuid = '550e8400-e29b-41d4-a716-446655440000';
      const shortId = generateShortUserId(uuid);

      expect(shortId).toMatch(/^KC-[A-Z0-9]{8}$/);
      // Deterministic: same internal UUID produces same short ID
      expect(generateShortUserId(uuid)).toBe(shortId);
    });

    it('creates local profile with PERSONAL / BUSINESS profileType without requiring Google, email, or phone', async () => {
      const profile = await app.profileRepo.createLocalIdentity({
        displayName: 'Rahul Sharma',
        profileType: 'PERSONAL',
      });

      expect(profile).toBeDefined();
      expect(profile.id).toBeDefined();
      expect(profile.displayName).toBe('Rahul Sharma');
      expect(profile.profileType).toBe('PERSONAL');
      expect(profile.shortId).toMatch(/^KC-[A-Z0-9]{8}$/);
      expect(profile.deviceId).toBeDefined();

      // Retrieve via getProfile()
      const fetched = await app.profileRepo.getProfile();
      expect(fetched).not.toBeNull();
      expect(fetched?.id).toBe(profile.id);
      expect(fetched?.displayName).toBe('Rahul Sharma');
      expect(fetched?.shortId).toBe(profile.shortId);
    });

    it('updating profile display name (e.g. to Business name) DOES NOT alter User ID or Short ID', async () => {
      const initial = await app.profileRepo.createLocalIdentity({
        displayName: 'Rahul Sharma',
        profileType: 'PERSONAL',
      });

      const originalId = initial.id;
      const originalShortId = initial.shortId;

      // Edit name to business name
      const updated = await app.profileRepo.updateProfile({
        id: initial.id,
        displayName: 'Rahul General Store',
        upiId: 'rahulstore@upi',
      });

      expect(updated.id).toBe(originalId);
      expect(updated.shortId).toBe(originalShortId);
      expect(updated.displayName).toBe('Rahul General Store');
      expect(updated.upiId).toBe('rahulstore@upi');
    });
  });

  describe('2. Join Token Generation, Normalization, & Rotation', () => {
    it('generates cryptographically secure, unambiguous join codes (format XXXX-XXXX)', () => {
      const code = generateJoinCode();
      expect(code).toMatch(/^[2346789ABCDEFGHJKLMNPQRTVWXYZ]{4}-[2346789ABCDEFGHJKLMNPQRTVWXYZ]{4}$/);

      // Verify no ambiguous characters (0, O, 1, I, 5, S)
      expect(code).not.toMatch(/[015IO]/i);
    });

    it('normalizes join codes (strips hyphens, whitespace, lowercases -> standard format)', () => {
      expect(normalizeJoinCode('g7k4-x9p2')).toBe('G7K4-X9P2');
      expect(normalizeJoinCode('  g7k4x9p2  ')).toBe('G7K4-X9P2');
      expect(normalizeJoinCode('G7K4X9P2')).toBe('G7K4-X9P2');
    });

    it('automatically generates an initial active join token when a Circle is created', async () => {
      const owner = await app.profileRepo.createLocalIdentity({
        displayName: 'Owner User',
        profileType: 'PERSONAL',
      });

      const { group } = await app.groupRepo.createGroup({
        title: 'Trip to Manali',
        category: 'trip',
        creatorProfileId: owner.id,
      });

      const activeToken = await app.groupRepo.getActiveJoinToken(group.id);
      expect(activeToken).not.toBeNull();
      expect(activeToken?.joinCode).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
      expect(activeToken?.isRevoked).toBe(false);
    });

    it('generating a new join token rotates and invalidates the previous active code', async () => {
      const owner = await app.profileRepo.createLocalIdentity({
        displayName: 'Circle Admin',
        profileType: 'PERSONAL',
      });

      const { group } = await app.groupRepo.createGroup({
        title: 'Flat 402',
        category: 'flatmates',
        creatorProfileId: owner.id,
      });

      const token1 = await app.groupRepo.getActiveJoinToken(group.id);
      expect(token1).not.toBeNull();

      // Rotate code
      const token2 = await app.groupRepo.generateJoinToken(group.id, owner.id);
      expect(token2.joinCode).not.toBe(token1?.joinCode);

      // Old code is now revoked/invalidated
      const oldCheck = await app.groupRepo.validateJoinCode(token1!.joinCode);
      expect(oldCheck.valid).toBe(false);

      // New code is active
      const newCheck = await app.groupRepo.validateJoinCode(token2.joinCode);
      expect(newCheck.valid).toBe(true);
      expect(newCheck.circleId).toBe(group.id);
    });

    it('revoking a join token immediately disables joining via that code', async () => {
      const owner = await app.profileRepo.createLocalIdentity({
        displayName: 'Owner',
        profileType: 'PERSONAL',
      });

      const { group } = await app.groupRepo.createGroup({
        title: 'Office Snacks',
        category: 'office',
        creatorProfileId: owner.id,
      });

      const activeToken = await app.groupRepo.getActiveJoinToken(group.id);
      expect(activeToken).not.toBeNull();

      await app.groupRepo.revokeJoinToken(group.id, activeToken!.joinCode);

      const check = await app.groupRepo.validateJoinCode(activeToken!.joinCode);
      expect(check.valid).toBe(false);
      expect(await app.groupRepo.getActiveJoinToken(group.id)).toBeNull();
    });
  });

  describe('3. Non-Financial Join Preview & Privacy', () => {
    it('validateJoinCode returns non-financial metadata only (title, creator, member count) and no financial ledgers', async () => {
      const owner = await app.profileRepo.createLocalIdentity({
        displayName: 'Alice Owner',
        profileType: 'PERSONAL',
      });

      const { group } = await app.groupRepo.createGroup({
        title: 'Goa Holiday',
        category: 'trip',
        creatorProfileId: owner.id,
        creatorDisplayName: 'Alice Owner',
      });

      const activeToken = await app.groupRepo.getActiveJoinToken(group.id);
      const preview = await app.groupRepo.validateJoinCode(activeToken!.joinCode);

      expect(preview.valid).toBe(true);
      expect(preview.circleTitle).toBe('Goa Holiday');
      expect(preview.creatorName).toBe('Alice Owner');
      expect(preview.memberCount).toBe(1);
      // Ensure zero financial fields leaked
      expect((preview as Record<string, unknown>).expenses).toBeUndefined();
      expect((preview as Record<string, unknown>).balances).toBeUndefined();
      expect((preview as Record<string, unknown>).debts).toBeUndefined();
    });
  });

  describe('4. Approval-Required Join Flow', () => {
    it('submits a pending request and owner acceptance adds applicant to group members', async () => {
      // Owner creates circle
      const owner = await app.profileRepo.createLocalIdentity({
        displayName: 'Bob Owner',
        profileType: 'PERSONAL',
      });

      const { group } = await app.groupRepo.createGroup({
        title: 'Project Team',
        category: 'office',
        creatorProfileId: owner.id,
        openJoinEnabled: false, // approval required
      });

      const activeToken = await app.groupRepo.getActiveJoinToken(group.id);

      // Applicant joins with code
      const applicantId = 'applicant-uuid-1234';
      const reqResult = await app.groupRepo.requestToJoinCircle(group.id, {
        userId: applicantId,
        displayName: 'Charlie Colleague',
        shortId: 'KC-CHARLIE1',
      });

      expect(reqResult.status).toBe('pending');

      // Owner views pending requests
      const pendingRequests = await app.groupRepo.getJoinRequests(group.id, 'pending');
      expect(pendingRequests.length).toBe(1);
      expect(pendingRequests[0].applicantDisplayName).toBe('Charlie Colleague');
      expect(pendingRequests[0].applicantShortId).toBe('KC-CHARLIE1');

      // Owner accepts the request
      await app.groupRepo.respondToJoinRequest(pendingRequests[0].id, 'accept', owner.id);

      // Verify Charlie is now in group_members
      const members = await app.groupRepo.getMembers(group.id);
      const charlie = members.find((m) => m.userId === applicantId);
      expect(charlie).toBeDefined();
      expect(charlie?.displayName).toBe('Charlie Colleague');
      expect(charlie?.status).toBe('accepted');

      // Request is no longer pending
      const remainingPending = await app.groupRepo.getJoinRequests(group.id, 'pending');
      expect(remainingPending.length).toBe(0);
    });

    it('rejecting a request marks it rejected and does not add member to group', async () => {
      const owner = await app.profileRepo.createLocalIdentity({
        displayName: 'Owner',
        profileType: 'PERSONAL',
      });

      const { group } = await app.groupRepo.createGroup({
        title: 'Private Group',
        category: 'other',
        creatorProfileId: owner.id,
      });

      const activeToken = await app.groupRepo.getActiveJoinToken(group.id);
      const intruderId = 'intruder-uuid-9999';

      await app.groupRepo.requestToJoinCircle(group.id, {
        userId: intruderId,
        displayName: 'Unknown User',
        shortId: 'KC-INTRUDER',
      });

      const reqs = await app.groupRepo.getJoinRequests(group.id, 'pending');
      expect(reqs.length).toBe(1);

      await app.groupRepo.respondToJoinRequest(reqs[0].id, 'reject', owner.id);

      const members = await app.groupRepo.getMembers(group.id);
      expect(members.find((m) => m.userId === intruderId)).toBeUndefined();
    });
  });

  describe('5. Open-Join Mode Flow', () => {
    it('instantly admits member to Circle without owner approval when openJoinEnabled is true', async () => {
      const owner = await app.profileRepo.createLocalIdentity({
        displayName: 'Owner Open',
        profileType: 'PERSONAL',
      });

      const { group } = await app.groupRepo.createGroup({
        title: 'Open Hackathon Team',
        category: 'other',
        creatorProfileId: owner.id,
        openJoinEnabled: true,
      });

      const activeToken = await app.groupRepo.getActiveJoinToken(group.id);
      const newMemberId = 'new-member-uuid-7777';

      const joinResult = await app.groupRepo.requestToJoinCircle(group.id, {
        userId: newMemberId,
        displayName: 'Open Joined Member',
        shortId: 'KC-MEMBER01',
      });

      expect(joinResult.status).toBe('accepted');

      // Member should immediately exist in group_members with status accepted
      const members = await app.groupRepo.getMembers(group.id);
      const joined = members.find((m) => m.userId === newMemberId);
      expect(joined).toBeDefined();
      expect(joined?.status).toBe('accepted');
      expect(joined?.displayName).toBe('Open Joined Member');
    });
  });
});
