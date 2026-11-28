import { describe, it, expect, vi } from 'vitest';

vi.mock('expo-print', () => ({
  printToFileAsync: vi.fn(async () => ({ uri: 'test.pdf' })),
}));

vi.mock('expo-sharing', () => ({
  isAvailableAsync: vi.fn(async () => true),
  shareAsync: vi.fn(async () => {}),
}));

import { ExportService } from '../src/services/ExportService';
import { Customer, PersonalTransaction, Group, ExpenseCycle, GroupExpense, GroupMember } from '../src/types/index';

describe('ExportService Unit Tests', () => {
  const customer: Customer = {
    id: 'c1',
    ownerProfileId: 'p1',
    name: 'Sharma Kirana Store',
    phoneNumber: '+91 98765 43210',
    defaultShopName: 'Sharma General Store',
    currentNetBalance: 1000,
    syncStatus: 'synced',
    createdAt: '2026-11-28T00:00:00.000Z',
    updatedAt: '2026-11-28T00:00:00.000Z',
  };

  const txs: PersonalTransaction[] = [
    {
      id: 't1',
      customerId: 'c1',
      type: 'gave',
      amount: 1500,
      note: 'Rice and Atta packet',
      transactionDate: '2026-11-28T01:00:00.000Z',
      syncStatus: 'synced',
      createdAt: '2026-11-28T01:00:00.000Z',
      updatedAt: '2026-11-28T01:00:00.000Z',
    },
    {
      id: 't2',
      customerId: 'c1',
      type: 'got',
      amount: 500,
      note: 'UPI payment',
      transactionDate: '2026-11-28T02:00:00.000Z',
      syncStatus: 'synced',
      createdAt: '2026-11-28T02:00:00.000Z',
      updatedAt: '2026-11-28T02:00:00.000Z',
    },
  ];

  it('exports customer ledger to Excel CSV format', () => {
    const csv = ExportService.exportCustomerToCsv(customer, txs);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Sharma Kirana Store');
    expect(csv).toContain('Rice and Atta packet');
    expect(csv).toContain('1500.00');
    expect(csv).toContain('500.00');
  });

  it('exports customer ledger to Tally XML format', () => {
    const xml = ExportService.exportCustomerToTallyXml(customer, txs, 'KhataCircle Traders');
    expect(xml).toContain('<ENVELOPE>');
    expect(xml).toContain('<TALLYREQUEST>Import Data</TALLYREQUEST>');
    expect(xml).toContain('<SVCURRENTCOMPANY>KhataCircle Traders</SVCURRENTCOMPANY>');
    expect(xml).toContain('<VOUCHER VCHTYPE="Payment" ACTION="Create">');
    expect(xml).toContain('<VOUCHER VCHTYPE="Receipt" ACTION="Create">');
    expect(xml).toContain('<LEDGERNAME>Sharma Kirana Store</LEDGERNAME>');
  });

  it('exports group cycle expenses to CSV and Tally XML', () => {
    const group: Group = {
      id: 'g1',
      title: 'Goa Trip 2026',
      category: 'trip',
      creatorProfileId: 'p1',
      version: 1,
      syncStatus: 'synced',
      createdAt: '2026-11-28T00:00:00.000Z',
      updatedAt: '2026-11-28T00:00:00.000Z',
    };

    const cycle: ExpenseCycle = {
      id: 'cy1',
      groupId: 'g1',
      cycleNumber: 1,
      cycleTitle: 'Cycle #1 (Active)',
      startDate: '2026-11-28T00:00:00.000Z',
      status: 'active',
      totalSpending: 4500,
      syncStatus: 'synced',
      createdAt: '2026-11-28T00:00:00.000Z',
      updatedAt: '2026-11-28T00:00:00.000Z',
    };

    const members: GroupMember[] = [
      {
        id: 'm1',
        groupId: 'g1',
        profileId: 'p1',
        displayName: 'Alice',
        userEmail: 'alice@example.com',
        role: 'owner',
        status: 'accepted',
        invitedAt: '2026-11-28T00:00:00.000Z',
        syncStatus: 'synced',
        createdAt: '2026-11-28T00:00:00.000Z',
        updatedAt: '2026-11-28T00:00:00.000Z',
      },
    ];

    const expenses: GroupExpense[] = [
      {
        id: 'e1',
        cycleId: 'cy1',
        payerProfileId: 'p1',
        totalAmount: 4500,
        description: 'Beach Villa Dinner',
        category: 'Food',
        expenseDate: '2026-11-28T00:00:00.000Z',
        splitType: 'equal',
        isReversed: false,
        version: 1,
        syncStatus: 'synced',
        createdAt: '2026-11-28T00:00:00.000Z',
        updatedAt: '2026-11-28T00:00:00.000Z',
      },
    ];

    const csv = ExportService.exportGroupExpensesToCsv(group, cycle, expenses, members);
    expect(csv).toContain('KhataCircle Group Cycle Report');
    expect(csv).toContain('Beach Villa Dinner');

    const xml = ExportService.exportGroupExpensesToTallyXml(group, cycle, expenses, members);
    expect(xml).toContain('<VOUCHER VCHTYPE="Journal" ACTION="Create">');
    expect(xml).toContain('<LEDGERNAME>Food Expenses</LEDGERNAME>');
  });
});
