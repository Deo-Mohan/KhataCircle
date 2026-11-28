import { describe, it, expect, beforeEach } from 'vitest';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import { MockRemoteSyncProvider } from '../src/services/SupabaseClient';

describe('KhataCircle — Synchronization Engine & Idempotency', () => {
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

  it('queues offline records and synchronizes automatically when connection returns', async () => {
    const profile = await app.profileRepo.createOfflineProfile();
    const customer = await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Ananya Mukherjee'
    });

    await app.transactionRepo.createTransaction({
      customerId: customer.id,
      type: 'gave',
      amount: 1500,
      note: 'Dinner bill'
    });

    // Remote provider has received 0 records while offline
    expect(remoteProvider.uploadedRecords.length).toBe(0);

    // Re-enable internet connection (listener will trigger sync, and await joins the in-flight sync)
    app.connectivity.setStatus('online');
    expect(app.connectivity.getStatusLabel()).toBe('Synced');

    // Await sync completion
    const result = await app.syncEngine.syncPending();
    expect(result.processedCount).toBeGreaterThanOrEqual(2);
    expect(result.failureCount).toBe(0);

    // Remote provider now holds the records
    expect(remoteProvider.uploadedRecords.length).toBeGreaterThanOrEqual(2);

    // Sync queue items marked as synced
    const pendingRemaining = await app.syncQueueRepo.getPending();
    expect(pendingRemaining.length).toBe(0);
  });

  it('guarantees idempotency: retrying identical operations never duplicates records', async () => {
    app.connectivity.setStatus('online');

    const profile = await app.profileRepo.createOfflineProfile();
    const customer = await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Rohan Sharma'
    });

    const tx = await app.transactionRepo.createTransaction({
      customerId: customer.id,
      type: 'gave',
      amount: 800
    });

    // First sync pass
    await app.syncEngine.syncPending();

    // Simulate duplicate re-enqueue of the same transaction
    await app.syncQueueRepo.enqueue({
      operationType: 'CREATE',
      entityType: 'personal_transaction',
      entityId: tx.id,
      payload: { ...tx },
      version: tx.version
    });

    // Second sync pass
    await app.syncEngine.syncPending();

    // The remote count for this transaction must remain strictly 1 (no duplicate insertion)
    const matchingTx = remoteProvider.uploadedRecords.filter(
      r => r.entityType === 'personal_transaction' && r.payload['id'] === tx.id
    );
    expect(matchingTx.length).toBe(1);
  });

  it('preserves local data when network request fails and retries safely later', async () => {
    const profile = await app.profileRepo.createOfflineProfile();
    const customer = await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Vikram Patel'
    });

    // Configure network failure BEFORE transitioning online
    remoteProvider.shouldSimulateFailure = true;
    remoteProvider.failureMessage = 'Gateway Timeout 504';
    app.connectivity.setStatus('online');

    const syncResult1 = await app.syncEngine.syncPending();
    expect(syncResult1.failureCount).toBeGreaterThan(0);

    // CRITICAL: Local database record must NOT be deleted or lost!
    const localCustomer = await app.customerRepo.getCustomerById(customer.id);
    expect(localCustomer).not.toBeNull();
    expect(localCustomer?.name).toBe('Vikram Patel');

    // Queue item should be marked for retry
    const pendingItems = await app.syncQueueRepo.getPending();
    expect(pendingItems[0]?.retryCount).toBeGreaterThan(0);
    expect(pendingItems[0]?.lastError).toContain('Gateway Timeout 504');

    // Network recovers
    remoteProvider.shouldSimulateFailure = false;
    const syncResult2 = await app.syncEngine.syncPending();
    expect(syncResult2.processedCount).toBeGreaterThan(0);

    // Queue now cleared
    const pendingAfter = await app.syncQueueRepo.getPending();
    expect(pendingAfter.length).toBe(0);
  });
});
