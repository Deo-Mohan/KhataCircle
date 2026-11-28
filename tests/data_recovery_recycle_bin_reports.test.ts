import { describe, it, expect, beforeEach, vi } from 'vitest';

(globalThis as any).__DEV__ = true;

vi.mock('expo-print', () => ({
  printToFileAsync: vi.fn(async () => ({
    uri: 'file:///data/user/0/com.khatacircle/cache/Print/test-report.pdf',
    numberOfPages: 1,
  })),
}));

vi.mock('expo-sharing', () => ({
  isAvailableAsync: vi.fn(async () => true),
  shareAsync: vi.fn(async () => {}),
}));

import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import { MockRemoteSyncProvider } from '../src/services/SupabaseClient';
import { ReportService } from '../src/services/ReportService';

describe('KhataCircle — Data Recovery, Retention, Recycle Bin, Reports & Analytics', () => {
  let app: KhataCircleApp;

  beforeEach(async () => {
    app = new KhataCircleApp();
    await app.initialize({
      dbAdapter: new MemoryDatabaseAdapter(),
      remoteProvider: new MockRemoteSyncProvider(),
      initialOnlineStatus: 'offline',
    });
  });

  describe('1. Customer-Specific Recycle Bin & Safe Deletion', () => {
    it('soft deletes a transaction, reverses balance delta immediately, and supports restore', async () => {
      const profile = await app.profileRepo.createOfflineProfile();
      const customer = await app.customerRepo.createCustomer({
        ownerProfileId: profile.id,
        name: 'Sharma Electronics',
      });

      // 1. Create transaction: You Gave ₹1,000
      const tx = await app.transactionRepo.createTransaction({
        customerId: customer.id,
        type: 'gave',
        amount: 1000,
        note: 'Screen repair fee',
      });

      let updatedCustomer = await app.customerRepo.getCustomerById(customer.id);
      expect(updatedCustomer?.currentNetBalance).toBe(1000);

      // Active transactions list contains 1 item
      let activeTx = await app.transactionRepo.getTransactionsByCustomer(customer.id);
      expect(activeTx.length).toBe(1);

      // 2. Soft-delete the transaction
      await app.transactionRepo.softDeleteTransaction(tx.id, profile.id, 'User mistake');

      // Balance must immediately reverse to 0
      updatedCustomer = await app.customerRepo.getCustomerById(customer.id);
      expect(updatedCustomer?.currentNetBalance).toBe(0);

      // Active list must exclude it
      activeTx = await app.transactionRepo.getTransactionsByCustomer(customer.id);
      expect(activeTx.length).toBe(0);

      // Recycle bin must contain it
      let binItems = await app.transactionRepo.getDeletedTransactionsByCustomer(customer.id);
      expect(binItems.length).toBe(1);
      expect(binItems[0].id).toBe(tx.id);
      expect(binItems[0].isDeleted).toBe(true);
      expect(binItems[0].deletionReason).toBe('User mistake');

      // 3. Restore the transaction
      await app.transactionRepo.restoreTransaction(tx.id);

      // Balance must re-apply to ₹1,000
      updatedCustomer = await app.customerRepo.getCustomerById(customer.id);
      expect(updatedCustomer?.currentNetBalance).toBe(1000);

      // Active list has it again
      activeTx = await app.transactionRepo.getTransactionsByCustomer(customer.id);
      expect(activeTx.length).toBe(1);

      // Bin is now empty
      binItems = await app.transactionRepo.getDeletedTransactionsByCustomer(customer.id);
      expect(binItems.length).toBe(0);
    });

    it('empties customer recycle bin permanently', async () => {
      const profile = await app.profileRepo.createOfflineProfile();
      const customer = await app.customerRepo.createCustomer({
        ownerProfileId: profile.id,
        name: 'Gupta Kirana',
      });

      const tx = await app.transactionRepo.createTransaction({
        customerId: customer.id,
        type: 'got',
        amount: 500,
      });

      await app.transactionRepo.softDeleteTransaction(tx.id, profile.id);
      let binItems = await app.transactionRepo.getDeletedTransactionsByCustomer(customer.id);
      expect(binItems.length).toBe(1);

      await app.transactionRepo.emptyCustomerRecycleBin(customer.id);
      binItems = await app.transactionRepo.getDeletedTransactionsByCustomer(customer.id);
      expect(binItems.length).toBe(0);
    });
  });

  describe('2. Circle-Specific Recycle Bin & Safe Deletion', () => {
    it('soft deletes an expense, updates cycle spending, and supports restore', async () => {
      const profile = await app.profileRepo.createOfflineProfile();
      const { group, initialCycle } = await app.groupRepo.createGroup({
        title: 'Goa Trip 2026',
        creatorProfileId: profile.id,
      });

      expect(initialCycle).toBeDefined();

      // Log expense of ₹3,000
      const { expense } = await app.expenseRepo.createExpense({
        groupId: group.id,
        cycleId: initialCycle.id,
        payerProfileId: profile.id,
        totalAmount: 3000,
        description: 'Beach Shack Lunch',
        category: 'Food',
        splitType: 'equal',
        participantProfileIds: [profile.id],
      });

      let updatedCycle = await app.groupRepo.getActiveCycle(group.id);
      expect(updatedCycle?.totalSpending).toBe(3000);

      // Soft delete expense
      await app.expenseRepo.softDeleteExpense(expense.id, profile.id, 'Duplicate receipt');

      // Cycle spending should immediately drop back to 0
      updatedCycle = await app.groupRepo.getActiveCycle(group.id);
      expect(updatedCycle?.totalSpending).toBe(0);

      // Active list excludes it
      const activeExpenses = await app.expenseRepo.getExpensesByCycle(initialCycle.id);
      expect(activeExpenses.length).toBe(0);

      // Recycle bin has it
      let binItems = await app.expenseRepo.getDeletedExpensesByGroup(group.id);
      expect(binItems.length).toBe(1);
      expect(binItems[0].id).toBe(expense.id);
      expect(binItems[0].isDeleted).toBe(true);

      // Restore it
      await app.expenseRepo.restoreExpense(expense.id);
      updatedCycle = await app.groupRepo.getActiveCycle(group.id);
      expect(updatedCycle?.totalSpending).toBe(3000);

      binItems = await app.expenseRepo.getDeletedExpensesByGroup(group.id);
      expect(binItems.length).toBe(0);
    });

    it('rejects soft deleting or restoring expenses in a closed cycle', async () => {
      const profile = await app.profileRepo.createOfflineProfile();
      const { group, initialCycle } = await app.groupRepo.createGroup({
        title: 'Flatmates',
        creatorProfileId: profile.id,
      });

      const { expense } = await app.expenseRepo.createExpense({
        groupId: group.id,
        cycleId: initialCycle.id,
        payerProfileId: profile.id,
        totalAmount: 1500,
        description: 'Groceries',
        splitType: 'equal',
        participantProfileIds: [profile.id],
      });

      // Close cycle using zeroCycleEngine
      await app.zeroCycleEngine.executeZeroCycle({
        groupId: group.id,
        closedByProfileId: profile.id,
        allowUnsynced: true,
      });

      // Attempting to soft delete in closed cycle should fail
      await expect(
        app.expenseRepo.softDeleteExpense(expense.id, profile.id)
      ).rejects.toThrow(/Cannot delete.*closed/i);
    });
  });

  describe('3. Customer Analytics & PDF Reports', () => {
    it('aggregates customer analytics and filters by date ranges', async () => {
      const profile = await app.profileRepo.createOfflineProfile();
      const customer = await app.customerRepo.createCustomer({
        ownerProfileId: profile.id,
        name: 'Rohan Mehra',
      });

      await app.transactionRepo.createTransaction({
        customerId: customer.id,
        type: 'gave',
        amount: 2500,
        note: 'Invoice 101',
      });

      await app.transactionRepo.createTransaction({
        customerId: customer.id,
        type: 'got',
        amount: 1000,
        note: 'Part payment UPI',
      });

      const analytics = await app.customerAnalyticsEngine.getCustomerAnalytics(
        customer.id,
        'all'
      );

      expect(analytics.totalGave).toBe(2500);
      expect(analytics.totalGot).toBe(1000);
      expect(analytics.netBalance).toBe(1500);
      expect(analytics.transactionCount).toBe(2);
      expect(analytics.monthlyTrend.length).toBeGreaterThanOrEqual(1);
    });

    it('generates customer PDF report payload successfully', async () => {
      const profile = await app.profileRepo.createOfflineProfile();
      const customer = await app.customerRepo.createCustomer({
        ownerProfileId: profile.id,
        name: 'Priya Verma',
      });

      const tx = await app.transactionRepo.createTransaction({
        customerId: customer.id,
        type: 'gave',
        amount: 800,
        note: 'Hardware parts',
      });

      const analytics = await app.customerAnalyticsEngine.getCustomerAnalytics(
        customer.id,
        'all'
      );

      const pdfUri = await ReportService.generateCustomerPdfReport({
        customerName: customer.name,
        periodLabel: 'All Time',
        analytics,
        transactions: [tx],
      });

      expect(pdfUri).toBeDefined();
      expect(pdfUri).toContain('.pdf');
    });
  });

  describe('4. Circle Analytics & PDF Reports', () => {
    it('calculates group contributions, share vs paid, and settlement recommendations', async () => {
      const p1 = await app.profileRepo.createOfflineProfile();
      const p2 = await app.profileRepo.createOfflineProfile();

      const { group, initialCycle } = await app.groupRepo.createGroup({
        title: 'Road Trip Mumbai',
        creatorProfileId: p1.id,
      });

      await app.groupRepo.addMember({
        groupId: group.id,
        userEmail: 'p2@khatacircle.local',
        displayName: 'P2 Member',
        profileId: p2.id,
        role: 'member',
        status: 'accepted',
      });

      // P1 pays ₹2000 for Petrol, split equally (₹1000 each)
      const { expense } = await app.expenseRepo.createExpense({
        groupId: group.id,
        cycleId: initialCycle.id,
        payerProfileId: p1.id,
        totalAmount: 2000,
        description: 'Highway Petrol',
        category: 'Travel',
        splitType: 'equal',
        participantProfileIds: [p1.id, p2.id],
      });

      const analytics = await app.circleAnalyticsEngine.getCircleAnalytics(group.id, initialCycle.id);

      expect(analytics.summary.totalSpending).toBe(2000);
      expect(analytics.summary.expenseCount).toBe(1);
      expect(analytics.memberContributions.length).toBe(2);

      const p1Contrib = analytics.memberContributions.find((m) => m.profileId === p1.id);
      expect(p1Contrib?.totalPaid).toBe(2000);
      expect(p1Contrib?.totalShare).toBe(1000);
      expect(p1Contrib?.netStanding).toBe('receive');

      const p2Contrib = analytics.memberContributions.find((m) => m.profileId === p2.id);
      expect(p2Contrib?.totalPaid).toBe(0);
      expect(p2Contrib?.totalShare).toBe(1000);
      expect(p2Contrib?.netStanding).toBe('pay');

      // Optimized settlements: P2 owes P1 ₹1,000
      expect(analytics.settlementPlan.length).toBe(1);
      expect(analytics.settlementPlan[0].fromProfileId).toBe(p2.id);
      expect(analytics.settlementPlan[0].toProfileId).toBe(p1.id);
      expect(analytics.settlementPlan[0].amountRupees).toBe(1000);

      // PDF report generation
      const pdfUri = await ReportService.generateCirclePdfReport({
        circleTitle: group.title,
        periodLabel: 'Cycle #1',
        analytics,
        expenses: [expense],
      });
      expect(pdfUri).toBeDefined();
      expect(pdfUri).toContain('.pdf');
    });
  });

  describe('5. Backup, Export, Cross-Device Merge & 12-Month Cloud Retention', () => {
    it('creates a portable backup package and restores with safe merge', async () => {
      const p1 = await app.profileRepo.createOfflineProfile();
      const customer = await app.customerRepo.createCustomer({
        ownerProfileId: p1.id,
        name: 'Anil Kumar',
      });

      await app.transactionRepo.createTransaction({
        customerId: customer.id,
        type: 'gave',
        amount: 3200,
        note: 'Advance material cost',
      });

      // 1. Create backup package
      const backupPkg = await app.backupRecoveryService.createBackupPackage(p1.id);
      expect(backupPkg).toBeDefined();

      const preview = await app.backupRecoveryService.inspectBackup(backupPkg);
      expect(preview.valid).toBe(true);
      expect(preview.khataCircleId).toBeDefined();
      expect(preview.customerCount).toBe(1);
      expect(preview.transactionCount).toBe(1);

      // 2. Initialize a secondary new device/app instance
      const device2App = new KhataCircleApp();
      await device2App.initialize({
        dbAdapter: new MemoryDatabaseAdapter(),
        remoteProvider: new MockRemoteSyncProvider(),
        initialOnlineStatus: 'offline',
      });

      // Restore data with safe merge
      const restoreResult = await device2App.backupRecoveryService.restoreBackup(backupPkg, 'merge');
      expect(restoreResult.restoredCount).toBeGreaterThanOrEqual(1);

      // Validate data exists intact on device 2
      const d2Customers = await device2App.customerRepo.getCustomers(p1.id);
      expect(d2Customers.length).toBe(1);
      expect(d2Customers[0].name).toBe('Anil Kumar');
      expect(d2Customers[0].currentNetBalance).toBe(3200);
    });

    it('evaluates 12-month cloud expense retention without deleting local on-device records', async () => {
      const profile = await app.profileRepo.createOfflineProfile();
      const { group, initialCycle } = await app.groupRepo.createGroup({
        title: 'Past History Circle',
        creatorProfileId: profile.id,
      });

      // Create an expense dated 13 months ago
      const thirteenMonthsAgo = new Date();
      thirteenMonthsAgo.setMonth(thirteenMonthsAgo.getMonth() - 13);

      const { expense } = await app.expenseRepo.createExpense({
        groupId: group.id,
        cycleId: initialCycle.id,
        payerProfileId: profile.id,
        totalAmount: 1200,
        description: 'Old Office Rent',
        expenseDate: thirteenMonthsAgo.toISOString(),
        splitType: 'equal',
        participantProfileIds: [profile.id],
      });

      // Check retention status
      const retentionStatus = await app.backupRecoveryService.checkCloudRetentionStatus(group.id);
      expect(retentionStatus.totalExpensesEvaluated).toBe(1);
      expect(retentionStatus.cloudArchivedCount).toBe(1);
      expect(retentionStatus.cloudPreservedCount).toBe(0);

      // Crucial: Local database MUST preserve this expense permanently
      const localExpenses = await app.expenseRepo.getExpensesByCycle(initialCycle.id);
      expect(localExpenses.length).toBe(1);
      expect(localExpenses[0].id).toBe(expense.id);
      expect(localExpenses[0].description).toBe('Old Office Rent');
    });
  });
});
