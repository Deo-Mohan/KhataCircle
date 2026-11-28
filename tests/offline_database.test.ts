import { describe, it, expect, beforeEach } from 'vitest';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import { MockRemoteSyncProvider } from '../src/services/SupabaseClient';

describe('KhataCircle — Offline-First Database & Persistence', () => {
  let app: KhataCircleApp;
  let db: MemoryDatabaseAdapter;

  beforeEach(async () => {
    db = new MemoryDatabaseAdapter();
    app = new KhataCircleApp();
    await app.initialize({
      dbAdapter: db,
      remoteProvider: new MockRemoteSyncProvider(),
      initialOnlineStatus: 'offline'
    });
  });

  it('allows creating an offline profile without internet or email', async () => {
    expect(app.connectivity.isOffline()).toBe(true);
    expect(app.connectivity.getStatusLabel()).toBe('Offline — changes saved on this device');

    const profile = await app.profileRepo.createOfflineProfile('Krishna Personal');
    expect(profile.id).toBeDefined();
    expect(profile.authMode).toBe('offline');
    expect(profile.displayName).toBe('Krishna Personal');
    expect(profile.isCloudSynced).toBe(false);

    // Verify stored in DB
    const fetched = await app.profileRepo.getProfile();
    expect(fetched).not.toBeNull();
    expect(fetched?.id).toBe(profile.id);
  });

  it('allows adding customers and transactions completely offline', async () => {
    const profile = await app.profileRepo.createOfflineProfile();

    // 1. Add Customer offline
    const customer = await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Ramesh Kumar',
      phoneNumber: '+919876543210',
      defaultShopName: 'Gupta General Store'
    });

    expect(customer.name).toBe('Ramesh Kumar');
    expect(customer.currentNetBalance).toBe(0);

    // 2. Add "Maine Diye" (Gave ₹1,200)
    const tx1 = await app.transactionRepo.createTransaction({
      customerId: customer.id,
      type: 'gave',
      amount: 1200,
      note: 'Ration & groceries',
      shopBusinessName: 'Gupta General Store'
    });

    expect(tx1.amount).toBe(1200);
    expect(tx1.type).toBe('gave');

    // Customer balance should be +₹1,200 (You will receive)
    const updatedCustomer1 = await app.customerRepo.getCustomerById(customer.id);
    expect(updatedCustomer1?.currentNetBalance).toBe(1200);

    // 3. Add "Maine Liye" (Got ₹500 repayment)
    const tx2 = await app.transactionRepo.createTransaction({
      customerId: customer.id,
      type: 'got',
      amount: 500,
      note: 'Partial cash repayment'
    });

    expect(tx2.amount).toBe(500);

    // Customer balance should decrease by ₹500 to +₹700
    const updatedCustomer2 = await app.customerRepo.getCustomerById(customer.id);
    expect(updatedCustomer2?.currentNetBalance).toBe(700);

    // Verify transactions list
    const transactions = await app.transactionRepo.getTransactionsByCustomer(customer.id);
    expect(transactions.length).toBe(2);

    // Verify sync queue items were registered
    const pendingQueue = await app.syncQueueRepo.getPending();
    expect(pendingQueue.length).toBeGreaterThanOrEqual(3); // customer + 2 txs
  });

  it('rejects invalid transaction amounts (<= 0)', async () => {
    const profile = await app.profileRepo.createOfflineProfile();
    const customer = await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Test Customer'
    });

    await expect(
      app.transactionRepo.createTransaction({
        customerId: customer.id,
        type: 'gave',
        amount: 0
      })
    ).rejects.toThrow('Transaction amount must be strictly greater than zero');
  });
});

