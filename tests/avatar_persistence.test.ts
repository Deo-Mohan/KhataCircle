/**
 * KhataCircle — Profile & Customer Avatar Persistence Tests
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';

describe('Phase 2: Customer & User Profile Image Persistence', () => {
  let app: KhataCircleApp;

  beforeEach(async () => {
    const db = new MemoryDatabaseAdapter();
    app = new KhataCircleApp();
    await app.initialize({ dbAdapter: db });
  });

  it('persists and clears user profile avatarUrl', async () => {
    const profile = await app.profileRepo.createOfflineProfile('Krishna Mohan');
    expect(profile.avatarUrl).toBeUndefined();

    const updated = await app.profileRepo.updateProfile({
      id: profile.id,
      avatarUrl: 'file:///storage/emulated/0/profile_avatar.jpg',
    });
    expect(updated.avatarUrl).toBe('file:///storage/emulated/0/profile_avatar.jpg');

    const fetched = await app.profileRepo.getProfile();
    expect(fetched?.avatarUrl).toBe('file:///storage/emulated/0/profile_avatar.jpg');

    const cleared = await app.profileRepo.updateProfile({
      id: profile.id,
      avatarUrl: '',
    });
    expect(cleared.avatarUrl ?? null).toBeNull();
  });

  it('persists, updates, and clears customer avatarUrl', async () => {
    const profile = await app.profileRepo.createOfflineProfile('Krishna Mohan');

    const created = await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Ramesh General Store',
      avatarUrl: 'file:///storage/emulated/0/ramesh.jpg',
    });
    expect(created.avatarUrl).toBe('file:///storage/emulated/0/ramesh.jpg');

    const list = await app.customerRepo.getCustomers(profile.id);
    expect(list[0]?.avatarUrl).toBe('file:///storage/emulated/0/ramesh.jpg');

    const updated = await app.customerRepo.updateCustomer(created.id, {
      avatarUrl: 'file:///storage/emulated/0/ramesh_v2.jpg',
    });
    expect(updated.avatarUrl).toBe('file:///storage/emulated/0/ramesh_v2.jpg');

    const cleared = await app.customerRepo.updateCustomer(created.id, {
      avatarUrl: '',
    });
    expect(cleared.avatarUrl ?? null).toBeNull();
  });
});
