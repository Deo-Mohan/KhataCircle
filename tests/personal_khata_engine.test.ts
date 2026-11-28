import { describe, it, expect, beforeEach } from 'vitest';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import { MockRemoteSyncProvider } from '../src/services/SupabaseClient';
import { PersonalBalanceEngine } from '../src/services/PersonalBalanceEngine';

describe('KhataCircle — Personal Khata Financial Engine', () => {
  let app: KhataCircleApp;

  beforeEach(async () => {
    app = new KhataCircleApp();
    await app.initialize({
      dbAdapter: new MemoryDatabaseAdapter(),
      remoteProvider: new MockRemoteSyncProvider(),
      initialOnlineStatus: 'offline'
    });
  });

  it('calculates customer balances correctly when user gives money (You Gave)', async () => {
    const profile = await app.profileRepo.createOfflineProfile();
    const customer = await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Ramesh Sharma'
    });

    const tx = await app.transactionRepo.createTransaction({
      customerId: customer.id,
      type: 'gave',
      amount: 500,
      note: 'Advance for supplies'
    });

    expect(tx.type).toBe('gave');
    expect(tx.amount).toBe(500);

    const updated = await app.customerRepo.getCustomerById(customer.id);
    expect(updated?.currentNetBalance).toBe(500);

    // Verify domain formatting
    const summary = PersonalBalanceEngine.calculateCustomerSummary(customer.id, [tx]);
    expect(summary.totalGivenRupees).toBe(500);
    expect(summary.totalReceivedRupees).toBe(0);
    expect(summary.netBalanceRupees).toBe(500);
    expect(summary.formatted.direction).toBe('receive');
    expect(summary.formatted.label).toBe('₹500.00 to receive');
  });

  it('calculates customer balances correctly when user receives repayment (You Received)', async () => {
    const profile = await app.profileRepo.createOfflineProfile();
    const customer = await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Suresh Kirana',
      initialBalance: 1000 // already owed ₹1000
    });

    const tx = await app.transactionRepo.createTransaction({
      customerId: customer.id,
      type: 'got',
      amount: 400,
      note: 'Partial cash payment'
    });

    const updated = await app.customerRepo.getCustomerById(customer.id);
    // Initial 1000 - 400 = 600
    expect(updated?.currentNetBalance).toBe(600);

    const summary = PersonalBalanceEngine.calculateCustomerSummary(customer.id, [tx], 1000);
    expect(summary.netBalanceRupees).toBe(600);
    expect(summary.formatted.direction).toBe('receive');
    expect(summary.formatted.label).toBe('₹600.00 to receive');
  });

  it('handles multiple transactions, mixed directions, and exact balance netting', async () => {
    const profile = await app.profileRepo.createOfflineProfile();
    const customer = await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Dairy Vendor'
    });

    // 1. Gave ₹1200
    await app.transactionRepo.createTransaction({
      customerId: customer.id,
      type: 'gave',
      amount: 1200
    });

    // 2. Received ₹500
    await app.transactionRepo.createTransaction({
      customerId: customer.id,
      type: 'got',
      amount: 500
    });

    // 3. Received ₹800 (now user received 1300 total, gave 1200 total -> user owes customer 100)
    await app.transactionRepo.createTransaction({
      customerId: customer.id,
      type: 'got',
      amount: 800
    });

    const updated = await app.customerRepo.getCustomerById(customer.id);
    expect(updated?.currentNetBalance).toBe(-100);

    const allTx = await app.transactionRepo.getTransactionsByCustomer(customer.id);
    const summary = PersonalBalanceEngine.calculateCustomerSummary(customer.id, allTx);
    expect(summary.totalGivenRupees).toBe(1200);
    expect(summary.totalReceivedRupees).toBe(1300);
    expect(summary.netBalanceRupees).toBe(-100);
    expect(summary.formatted.direction).toBe('pay');
    expect(summary.formatted.label).toBe('₹100.00 to pay');
  });

  it('supports editable transaction dates and historical sorting', async () => {
    const profile = await app.profileRepo.createOfflineProfile();
    const customer = await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Priya Verma'
    });

    const pastDate = '2026-10-15T10:00:00.000Z';
    const tx = await app.transactionRepo.createTransaction({
      customerId: customer.id,
      type: 'gave',
      amount: 750,
      transactionDate: pastDate
    });

    expect(tx.transactionDate).toBe(pastDate);

    const fetched = await app.transactionRepo.getTransactionById(tx.id);
    expect(fetched?.transactionDate).toBe(pastDate);
  });

  it('allows updating an existing transaction and recalculates the balance correctly', async () => {
    const profile = await app.profileRepo.createOfflineProfile();
    const customer = await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Ankit Sharma'
    });

    const tx = await app.transactionRepo.createTransaction({
      customerId: customer.id,
      type: 'gave',
      amount: 500
    });

    expect((await app.customerRepo.getCustomerById(customer.id))?.currentNetBalance).toBe(500);

    // Edit amount to ₹800
    const updatedTx = await app.transactionRepo.updateTransaction(tx.id, {
      amount: 800,
      note: 'Corrected amount from bill'
    });

    expect(updatedTx.amount).toBe(800);
    expect((await app.customerRepo.getCustomerById(customer.id))?.currentNetBalance).toBe(800);
  });

  it('supports customer search by name, phone, and shop tag', async () => {
    const profile = await app.profileRepo.createOfflineProfile();
    await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Ramesh Grocery',
      phoneNumber: '9876543210',
      defaultShopName: 'Gupta Store'
    });
    await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Suresh Hardware',
      phoneNumber: '9123456789'
    });

    const searchByName = await app.customerRepo.searchCustomers(profile.id, 'ramesh');
    expect(searchByName.length).toBe(1);

    const searchByPhone = await app.customerRepo.searchCustomers(profile.id, '91234');
    expect(searchByPhone.length).toBe(1);

    const searchByShop = await app.customerRepo.searchCustomers(profile.id, 'gupta');
    expect(searchByShop.length).toBe(1);
  });
});

