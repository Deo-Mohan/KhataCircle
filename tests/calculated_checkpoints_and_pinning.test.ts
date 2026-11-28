import { describe, it, expect, beforeEach } from 'vitest';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';

describe('KhataCircle — Calculated Milestones, Pinning & Secure Deletion', () => {
  let app: KhataCircleApp;
  let db: MemoryDatabaseAdapter;
  let profileId: string;
  let customerId: string;

  beforeEach(async () => {
    db = new MemoryDatabaseAdapter();
    app = new KhataCircleApp(db);
    await app.initialize();

    const profile = await app.profileRepo.createOfflineProfile();
    profileId = profile.id;

    const customer = await app.customerRepo.createCustomer({
      ownerProfileId: profileId,
      name: 'Rohan Sharma',
      phoneNumber: '9876543210',
    });
    customerId = customer.id;
  });

  it('declares any transaction as calculated checkpoint and toggles it', async () => {
    const tx1 = await app.transactionRepo.createTransaction({
      customerId,
      type: 'gave',
      amount: 500,
      transactionDate: '2026-11-20T10:00:00.000Z',
      note: 'Initial groceries',
    });

    expect(tx1.isCalculated).toBeFalsy();

    // Toggle on
    const tagged = await app.transactionRepo.toggleCalculatedCheckpoint(tx1.id);
    expect(tagged.isCalculated).toBe(true);
    expect(tagged.calculatedAt).toBeDefined();

    // Toggle off
    const untagged = await app.transactionRepo.toggleCalculatedCheckpoint(tx1.id);
    expect(untagged.isCalculated).toBe(false);
  });

  it('enforces maximum 3 pinned customers limit', async () => {
    // Create 4 customers
    const c1 = await app.customerRepo.createCustomer({ ownerProfileId: profileId, name: 'Alice' });
    const c2 = await app.customerRepo.createCustomer({ ownerProfileId: profileId, name: 'Bob' });
    const c3 = await app.customerRepo.createCustomer({ ownerProfileId: profileId, name: 'Charlie' });
    const c4 = await app.customerRepo.createCustomer({ ownerProfileId: profileId, name: 'David' });

    // Pin first 3
    await app.customerRepo.togglePinCustomer(c1.id);
    await app.customerRepo.togglePinCustomer(c2.id);
    await app.customerRepo.togglePinCustomer(c3.id);

    const customersAfter3 = await app.customerRepo.getCustomers(profileId);
    const pinnedCount = customersAfter3.filter((c) => c.isPinned).length;
    expect(pinnedCount).toBe(3);

    // 4th pin must throw error
    await expect(app.customerRepo.togglePinCustomer(c4.id)).rejects.toThrow(
      'Maximum 3 customers can be pinned'
    );

    // Unpin 1, then 4th pin succeeds
    await app.customerRepo.togglePinCustomer(c1.id);
    await app.customerRepo.togglePinCustomer(c4.id);

    const updated = await app.customerRepo.getCustomers(profileId);
    const pinnedNames = updated.filter((c) => c.isPinned).map((c) => c.name);
    expect(pinnedNames).toContain('David');
    expect(pinnedNames).not.toContain('Alice');
  });

  it('enforces maximum 3 pinned groups limit and allows deleting group', async () => {
    const g1 = (await app.groupRepo.createGroup({ title: 'Flatmates Circle', creatorProfileId: profileId })).group;
    const g2 = (await app.groupRepo.createGroup({ title: 'Trip Goa', creatorProfileId: profileId })).group;
    const g3 = (await app.groupRepo.createGroup({ title: 'Office Lunch', creatorProfileId: profileId })).group;
    const g4 = (await app.groupRepo.createGroup({ title: 'Gym Buddies', creatorProfileId: profileId })).group;

    await app.groupRepo.togglePinGroup(g1.id);
    await app.groupRepo.togglePinGroup(g2.id);
    await app.groupRepo.togglePinGroup(g3.id);

    // 4th pin throws error
    await expect(app.groupRepo.togglePinGroup(g4.id)).rejects.toThrow(
      'Maximum 3 groups can be pinned'
    );

    // Delete group
    await app.groupRepo.deleteGroup(g1.id);
    const remaining = await app.groupRepo.getGroups(profileId);
    expect(remaining.map((g) => g.id)).not.toContain(g1.id);
  });
});
