import { describe, it, expect, beforeEach } from 'vitest';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import { MockRemoteSyncProvider } from '../src/services/SupabaseClient';

describe('KhataCircle — Offline to Google Account Migration', () => {
  let app: KhataCircleApp;
  let remoteProvider: MockRemoteSyncProvider;

  beforeEach(async () => {
    remoteProvider = new MockRemoteSyncProvider();
    app = new KhataCircleApp();
    await app.initialize({
      dbAdapter: new MemoryDatabaseAdapter(),
      remoteProvider,
      initialOnlineStatus: 'offline'
    });
  });

  it('migrates offline customers, transactions, and groups to Google Cloud without data loss', async () => {
    // 1. Create Offline Profile
    const profile = await app.profileRepo.createOfflineProfile('My Offline Khata');
    expect(profile.authMode).toBe('offline');

    // 2. Add local data while offline
    const customer = await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Sharma Sweets',
      phoneNumber: '+919123456789'
    });

    await app.transactionRepo.createTransaction({
      customerId: customer.id,
      type: 'gave',
      amount: 2500,
      note: 'Festival sweets catering'
    });

    await app.groupRepo.createGroup({
      title: 'Flat 402 Roommates',
      category: 'flatmates',
      creatorProfileId: profile.id,
      creatorEmail: 'offline-creator@local'
    });

    // 3. User later connects to Google account
    app.connectivity.setStatus('online');
    const migrationResult = await app.migrationService.linkGoogleAndMigrateData({
      googleEmail: 'krishna.developer@gmail.com',
      cloudUserId: 'google-sub-uuid-12345',
      displayName: 'Krishna Google'
    });

    expect(migrationResult.migratedCustomers).toBe(1);
    expect(migrationResult.migratedTransactions).toBe(1);
    expect(migrationResult.migratedGroups).toBe(1);

    // 4. Verify updated local profile
    const updatedProfile = await app.profileRepo.getProfile();
    expect(updatedProfile?.authMode).toBe('google');
    expect(updatedProfile?.googleEmail).toBe('krishna.developer@gmail.com');
    expect(updatedProfile?.cloudUserId).toBe('google-sub-uuid-12345');
    expect(updatedProfile?.isCloudSynced).toBe(true);

    // 5. Verify local data is intact
    const customers = await app.customerRepo.getCustomers(profile.id);
    expect(customers.length).toBe(1);
    expect(customers[0]?.currentNetBalance).toBe(2500);

    // 6. Verify remote provider received the synced data
    expect(remoteProvider.uploadedRecords.length).toBeGreaterThanOrEqual(3);
  });
});

