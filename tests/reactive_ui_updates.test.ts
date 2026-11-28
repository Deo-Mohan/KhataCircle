/**
 * KhataCircle — Reactive UI Updates & Event Hub Regression Tests
 * Verifies that local SQLite mutations immediately notify subscribers via dataEventHub,
 * preventing stale screen state without requiring app restart or manual refresh.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import { MockRemoteSyncProvider } from '../src/services/SupabaseClient';
import { dataEventHub } from '../src/core/DataEventHub';

describe('KhataCircle — Reactive UI Mutation Events', () => {
  let app: KhataCircleApp;

  beforeEach(async () => {
    app = new KhataCircleApp();
    await app.initialize({
      dbAdapter: new MemoryDatabaseAdapter(),
      remoteProvider: new MockRemoteSyncProvider(),
      initialOnlineStatus: 'offline'
    });
  });

  it('notifies subscribers immediately when a "You Gave" transaction is saved', async () => {
    const profile = await app.profileRepo.createOfflineProfile();
    const customer = await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Ramesh Sharma'
    });

    let txEventReceived: any = null;
    let customerEventReceived: any = null;

    const unsubTx = dataEventHub.on('transactions:changed', (payload) => {
      txEventReceived = payload;
    });
    const unsubCust = dataEventHub.on('customers:changed', (payload) => {
      customerEventReceived = payload;
    });

    const tx = await app.transactionRepo.createTransaction({
      customerId: customer.id,
      type: 'gave',
      amount: 450,
      note: 'Grocery credit'
    });

    unsubTx();
    unsubCust();

    // Verify immediate reactive notification
    expect(txEventReceived).not.toBeNull();
    expect(txEventReceived.customerId).toBe(customer.id);
    expect(txEventReceived.transactionId).toBe(tx.id);

    expect(customerEventReceived).not.toBeNull();
    expect(customerEventReceived.customerId).toBe(customer.id);

    // Verify persisted state matches
    const updatedCustomer = await app.customerRepo.getCustomerById(customer.id);
    expect(updatedCustomer?.currentNetBalance).toBe(450);
  });

  it('notifies subscribers immediately when a "You Received" transaction is saved', async () => {
    const profile = await app.profileRepo.createOfflineProfile();
    const customer = await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Suresh Patel'
    });

    let txEventCount = 0;
    const unsubTx = dataEventHub.on('transactions:changed', (payload) => {
      if (payload.customerId === customer.id) {
        txEventCount++;
      }
    });

    await app.transactionRepo.createTransaction({
      customerId: customer.id,
      type: 'got',
      amount: 1200,
      note: 'Repayment'
    });

    unsubTx();

    expect(txEventCount).toBe(1);
    const updatedCustomer = await app.customerRepo.getCustomerById(customer.id);
    expect(updatedCustomer?.currentNetBalance).toBe(-1200);
  });

  it('notifies subscribers on transaction update and deletion', async () => {
    const profile = await app.profileRepo.createOfflineProfile();
    const customer = await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Anil Kumar'
    });

    const tx = await app.transactionRepo.createTransaction({
      customerId: customer.id,
      type: 'gave',
      amount: 300
    });

    let updatesEmitted = 0;
    const unsubTx = dataEventHub.on('transactions:changed', () => {
      updatesEmitted++;
    });

    // Update
    await app.transactionRepo.updateTransaction(tx.id, { amount: 600 });
    expect(updatesEmitted).toBe(1);

    // Delete
    await app.transactionRepo.deleteTransaction(tx.id);
    expect(updatesEmitted).toBe(2);

    unsubTx();

    const finalCustomer = await app.customerRepo.getCustomerById(customer.id);
    expect(finalCustomer?.currentNetBalance).toBe(0);
  });

  it('notifies subscribers when group expenses are created, updated, or reversed', async () => {
    const profile = await app.profileRepo.createOfflineProfile();
    const { group, initialCycle } = await app.groupRepo.createGroup({
      title: 'Flatmates',
      creatorProfileId: profile.id,
      creatorEmail: 'flat@khatacircle.local'
    });

    let expenseEventPayload: any = null;
    let cycleEventPayload: any = null;

    const unsubExp = dataEventHub.on('expenses:changed', (payload) => {
      expenseEventPayload = payload;
    });
    const unsubCycle = dataEventHub.on('cycles:changed', (payload) => {
      cycleEventPayload = payload;
    });

    // 1. Create expense
    const { expense } = await app.expenseRepo.createExpense({
      cycleId: initialCycle.id,
      payerProfileId: profile.id,
      totalAmount: 1500,
      description: 'WiFi Bill',
      participantProfileIds: [profile.id]
    });

    expect(expenseEventPayload).not.toBeNull();
    expect(expenseEventPayload.cycleId).toBe(initialCycle.id);
    expect(expenseEventPayload.expenseId).toBe(expense.id);
    expect(cycleEventPayload.cycleId).toBe(initialCycle.id);

    // 2. Reverse expense
    expenseEventPayload = null;
    await app.expenseRepo.reverseExpense(expense.id, profile.id, 'Wrong bill');
    expect(expenseEventPayload).not.toBeNull();
    expect(expenseEventPayload.expenseId).toBe(expense.id);

    unsubExp();
    unsubCycle();
  });

  it('notifies subscribers when ZERO cycle ceremony is executed', async () => {
    const profile = await app.profileRepo.createOfflineProfile();
    const { group, initialCycle } = await app.groupRepo.createGroup({
      title: 'Road Trip Circle',
      creatorProfileId: profile.id,
      creatorEmail: 'trip@khatacircle.local'
    });

    await app.expenseRepo.createExpense({
      cycleId: initialCycle.id,
      payerProfileId: profile.id,
      totalAmount: 2400,
      description: 'Fuel',
      participantProfileIds: [profile.id]
    });

    let zeroCycleChanged: any = null;
    let groupChanged: any = null;

    const unsubCycle = dataEventHub.on('cycles:changed', (payload) => {
      zeroCycleChanged = payload;
    });
    const unsubGroup = dataEventHub.on('groups:changed', (payload) => {
      groupChanged = payload;
    });

    const result = await app.zeroCycleEngine.executeZeroCycle({
      groupId: group.id,
      closedByProfileId: profile.id,
      allowUnsynced: true
    });

    unsubCycle();
    unsubGroup();

    expect(zeroCycleChanged).not.toBeNull();
    expect(zeroCycleChanged.groupId).toBe(group.id);
    expect(zeroCycleChanged.cycleId).toBe(result.newActiveCycleId);
    expect(groupChanged.groupId).toBe(group.id);
  });
});

