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
import { ExportService } from '../src/services/ExportService';

describe('KhataCircle — Recurring Expenses & Accounting Export', () => {
  let app: KhataCircleApp;

  beforeEach(async () => {
    app = new KhataCircleApp();
    await app.initialize({
      dbAdapter: new MemoryDatabaseAdapter(),
      remoteProvider: new MockRemoteSyncProvider(),
      initialOnlineStatus: 'offline',
    });
  });

  describe('Recurring Fixed Expenses Engine', () => {
    it('creates, retrieves, and toggles recurring bills', async () => {
      const profile = await app.profileRepo.createOfflineProfile();
      const { group } = await app.groupRepo.createGroup({
        title: 'Flat 402 Roommates',
        creatorProfileId: profile.id,
        category: 'flatmates',
      });

      // 1. Create recurring bill
      const rentBill = await app.recurringExpenseRepo.createRecurringExpense({
        groupId: group.id,
        title: 'House Rent',
        amount: 18000,
        payerProfileId: profile.id,
        category: 'Rent',
        dayOfMonth: 1,
        notes: 'Monthly flat rent to landlord',
      });

      expect(rentBill.id).toBeDefined();
      expect(rentBill.title).toBe('House Rent');
      expect(rentBill.amount).toBe(18000);
      expect(rentBill.dayOfMonth).toBe(1);
      expect(rentBill.isActive).toBe(true);

      // 2. Fetch list
      const list = await app.recurringExpenseRepo.getRecurringExpenses(group.id);
      expect(list.length).toBe(1);
      expect(list[0].title).toBe('House Rent');

      // 3. Toggle inactive
      await app.recurringExpenseRepo.toggleActive(rentBill.id, false);
      const updated = await app.recurringExpenseRepo.getRecurringExpenseById(rentBill.id);
      expect(updated?.isActive).toBe(false);

      // 4. Toggle back active
      await app.recurringExpenseRepo.toggleActive(rentBill.id, true);
      const activeList = await app.recurringExpenseRepo.getAllActiveRecurringExpenses();
      expect(activeList.some((b) => b.id === rentBill.id)).toBe(true);
    });

    it('auto-logs recurring bills on the 1st of the month into the active cycle', async () => {
      const profile = await app.profileRepo.createOfflineProfile();
      const { group } = await app.groupRepo.createGroup({
        title: 'Flat 402 Roommates',
        creatorProfileId: profile.id,
        category: 'flatmates',
      });

      // Add a second roommate
      await app.groupRepo.addMember({
        groupId: group.id,
        userId: 'rohit-profile-id',
        userEmail: 'rohit@example.com',
        displayName: 'Rohit',
        role: 'member',
      });

      // Create recurring Wi-Fi and Maid bills
      await app.recurringExpenseRepo.createRecurringExpense({
        groupId: group.id,
        title: 'Wi-Fi Fiber',
        amount: 1000,
        payerProfileId: profile.id,
        category: 'Wi-Fi',
        dayOfMonth: 1,
      });

      await app.recurringExpenseRepo.createRecurringExpense({
        groupId: group.id,
        title: 'Maid Salary',
        amount: 3000,
        payerProfileId: profile.id,
        category: 'Maid / Help',
        dayOfMonth: 1,
      });

      // Simulate reference date: Nov 1, 2026
      const refDate = new Date(2026, 10, 1); // 1st Nov 2026
      const logged = await app.recurringExpenseEngine.checkAndProcessRecurringExpenses(group.id, refDate);

      expect(logged.length).toBe(2);
      expect(logged[0].totalAmount).toBe(1000);
      expect(logged[1].totalAmount).toBe(3000);

      // Check active cycle has the expenses
      const cycle = await app.groupRepo.getActiveCycle(group.id);
      const cycleExpenses = await app.expenseRepo.getExpensesByCycle(cycle!.id);
      expect(cycleExpenses.length).toBe(2);
      const descriptions = cycleExpenses.map((e) => e.description).join(' ');
      expect(descriptions).toContain('Wi-Fi Fiber');
      expect(descriptions).toContain('Maid Salary');

      // Check participants split
      const wifiExpense = cycleExpenses.find((e) => e.description.includes('Wi-Fi Fiber'));
      const wifiDetails = await app.expenseRepo.getExpenseById(wifiExpense!.id);
      expect(wifiDetails?.participants.length).toBe(2); // Split equally between 2 members
      expect(wifiDetails?.participants[0].allocatedShare).toBe(500);
      expect(wifiDetails?.participants[1].allocatedShare).toBe(500);

      const maidExpense = cycleExpenses.find((e) => e.description.includes('Maid Salary'));
      const maidDetails = await app.expenseRepo.getExpenseById(maidExpense!.id);
      expect(maidDetails?.participants.length).toBe(2);
      expect(maidDetails?.participants[0].allocatedShare).toBe(1500);
      expect(maidDetails?.participants[1].allocatedShare).toBe(1500);

      // Calling check again in the same month must not duplicate!
      const duplicateCheck = await app.recurringExpenseEngine.checkAndProcessRecurringExpenses(group.id, refDate);
      expect(duplicateCheck.length).toBe(0);

      const cycleExpensesAfter = await app.expenseRepo.getExpensesByCycle(cycle!.id);
      expect(cycleExpensesAfter.length).toBe(2);
    });

    it('manual trigger logs recurring expense immediately on demand', async () => {
      const profile = await app.profileRepo.createOfflineProfile();
      const { group } = await app.groupRepo.createGroup({
        title: 'Hostel Group',
        creatorProfileId: profile.id,
      });

      const bill = await app.recurringExpenseRepo.createRecurringExpense({
        groupId: group.id,
        title: 'Newspaper & Doodh',
        amount: 600,
        payerProfileId: profile.id,
        category: 'Newspaper',
        dayOfMonth: 15, // due on 15th
      });

      // Even if today is the 2nd, trigger manual log
      const refDate = new Date(2026, 10, 2);
      const expense = await app.recurringExpenseEngine.triggerManualLog(bill.id, refDate);

      expect(expense).toBeDefined();
      expect(expense.totalAmount).toBe(600);
      expect(expense.description).toContain('Newspaper & Doodh');

      const billUpdated = await app.recurringExpenseRepo.getRecurringExpenseById(bill.id);
      expect(billUpdated?.lastProcessedMonth).toBe('2026-11');
      expect(billUpdated?.lastProcessedExpenseId).toBe(expense.id);
    });
  });

  describe('Accounting Export Service (Excel & Tally XML)', () => {
    it('exports customer ledger to valid CSV for Excel', async () => {
      const profile = await app.profileRepo.createOfflineProfile();
      const customer = await app.customerRepo.createCustomer({
        ownerProfileId: profile.id,
        name: 'Sharma Kirana Store',
        phoneNumber: '+91 98765 43210',
        defaultShopName: 'Sharma General Store',
      });

      await app.transactionRepo.createTransaction({
        customerId: customer.id,
        type: 'gave',
        amount: 1500,
        note: 'Rice and Atta packet',
        shopBusinessName: 'Sharma Store',
      });

      await app.transactionRepo.createTransaction({
        customerId: customer.id,
        type: 'got',
        amount: 500,
        note: 'UPI Payment received',
      });

      const txs = await app.transactionRepo.getTransactionsByCustomer(customer.id);
      const csv = ExportService.exportCustomerToCsv(customer, txs);

      expect(csv.startsWith('\uFEFF')).toBe(true); // UTF-8 BOM present
      expect(csv).toContain('KhataCircle Customer Ledger Statement');
      expect(csv).toContain('Sharma Kirana Store');
      expect(csv).toContain('+91 98765 43210');
      expect(csv).toContain('Rice and Atta packet');
      expect(csv).toContain('1500.00');
      expect(csv).toContain('500.00');
      expect(csv).toContain('Debit / Aapne Diye (₹)');
      expect(csv).toContain('Credit / Aapko Mile (₹)');
    });

    it('exports customer ledger to standard Tally Prime / ERP 9 XML', async () => {
      const profile = await app.profileRepo.createOfflineProfile();
      const customer = await app.customerRepo.createCustomer({
        ownerProfileId: profile.id,
        name: 'Vikas Trading Co',
      });

      await app.transactionRepo.createTransaction({
        customerId: customer.id,
        type: 'gave',
        amount: 2500,
        note: 'Supplies delivered',
      });

      await app.transactionRepo.createTransaction({
        customerId: customer.id,
        type: 'got',
        amount: 1000,
        note: 'Partial cash payment',
      });

      const txs = await app.transactionRepo.getTransactionsByCustomer(customer.id);
      const xml = ExportService.exportCustomerToTallyXml(customer, txs, 'My Business Pvt Ltd');

      expect(xml).toContain('<ENVELOPE>');
      expect(xml).toContain('<TALLYREQUEST>Import Data</TALLYREQUEST>');
      expect(xml).toContain('<SVCURRENTCOMPANY>My Business Pvt Ltd</SVCURRENTCOMPANY>');
      expect(xml).toContain('<VOUCHER VCHTYPE="Payment" ACTION="Create">');
      expect(xml).toContain('<VOUCHER VCHTYPE="Receipt" ACTION="Create">');
      expect(xml).toContain('<LEDGERNAME>Vikas Trading Co</LEDGERNAME>');
      expect(xml).toContain('<LEDGERNAME>Cash</LEDGERNAME>');
      expect(xml).toContain('<AMOUNT>-2500.00</AMOUNT>');
      expect(xml).toContain('<AMOUNT>2500.00</AMOUNT>');
    });

    it('exports group cycle expenses to CSV and Tally XML', async () => {
      const profile = await app.profileRepo.createOfflineProfile();
      const { group } = await app.groupRepo.createGroup({
        title: 'Goa Trip 2026',
        creatorProfileId: profile.id,
      });

      const cycle = await app.groupRepo.getActiveCycle(group.id);
      const members = await app.groupRepo.getMembers(group.id);

      await app.expenseRepo.createExpense({
        cycleId: cycle!.id,
        payerProfileId: profile.id,
        totalAmount: 4500,
        description: 'Beach Villa Dinner',
        category: 'Food',
        participantProfileIds: [profile.id],
      });

      const expenses = await app.expenseRepo.getExpensesByCycle(cycle!.id);

      // 1. Group CSV
      const csv = ExportService.exportGroupExpensesToCsv(group, cycle!, expenses, members);
      expect(csv).toContain('KhataCircle Group Cycle Report');
      expect(csv).toContain('Goa Trip 2026');
      expect(csv).toContain('Beach Villa Dinner');
      expect(csv).toContain('4500.00');

      // 2. Group Tally XML
      const xml = ExportService.exportGroupExpensesToTallyXml(group, cycle!, expenses, members);
      expect(xml).toContain('<VOUCHER VCHTYPE="Journal" ACTION="Create">');
      expect(xml).toContain('<LEDGERNAME>Food Expenses</LEDGERNAME>');
      expect(xml).toContain('<AMOUNT>-4500.00</AMOUNT>');
    });
  });
});
