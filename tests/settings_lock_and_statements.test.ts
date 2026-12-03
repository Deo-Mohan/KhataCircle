import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('expo-print', () => ({
  printToFileAsync: vi.fn(async () => ({ uri: 'test.pdf' })),
}));

vi.mock('expo-sharing', () => ({
  isAvailableAsync: vi.fn(async () => true),
  shareAsync: vi.fn(async () => {}),
}));

import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import { MockRemoteSyncProvider } from '../src/services/SupabaseClient';
import { ReportService } from '../src/services/ReportService';
import {
  filterCustomerTransactions,
  computeAnalyticsFromTransactions,
  formatStatementPeriodLabel,
  filterCircleExpenses,
  formatCirclePeriodLabel,
  computeCircleAnalyticsFromExpenses,
} from '../src/utils/transactionFilter';
import { hashPin } from '../src/utils/crypto';
import { PersonalTransaction, GroupExpense, GroupMember, ExpenseParticipant } from '../src/types/index';

describe('KhataCircle — App Lock Reset, Default Split, and Statement Export Filtering', () => {
  let app: KhataCircleApp;

  beforeEach(async () => {
    app = new KhataCircleApp();
    await app.initialize({
      dbAdapter: new MemoryDatabaseAdapter(),
      remoteProvider: new MockRemoteSyncProvider(),
      initialOnlineStatus: 'offline',
    });
  });

  it('produces deterministic SHA-256 hashes and supports App Lock reset & reconfiguration', async () => {
    const h1 = await hashPin('2468', 'salt-abc');
    const h2 = await hashPin('2468', 'salt-abc');
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);

    await app.appLock.setPin('1234', '1234');
    expect(await app.appLock.isAppLockEnabled()).toBe(true);
    expect(await app.appLock.verifyPin('1234')).toBe(true);

    // Reset App Lock
    await app.appLock.disableAppLock();
    expect(await app.appLock.isAppLockEnabled()).toBe(false);

    // Configure fresh PIN after reset
    await app.appLock.setPin('9876', '9876');
    expect(await app.appLock.isAppLockEnabled()).toBe(true);
    expect(await app.appLock.verifyPin('1234')).toBe(false);
    expect(await app.appLock.verifyPin('9876')).toBe(true);
  });

  it('persists defaultSplitMethod preference in LocalProfile', async () => {
    const profile = await app.profileRepo.createOfflineProfile('Krishna');
    expect(profile.defaultSplitMethod).toBe('equal');

    const updatedPct = await app.profileRepo.updateProfile({
      id: profile.id,
      defaultSplitMethod: 'percentage',
    });
    expect(updatedPct.defaultSplitMethod).toBe('percentage');

    const updatedCustom = await app.profileRepo.updateProfile({
      id: profile.id,
      defaultSplitMethod: 'custom',
    });
    expect(updatedCustom.defaultSplitMethod).toBe('custom');
  });

  it('filters transactions by all, prev_calculated, month, and date_range and builds organized statement HTML', () => {
    const txs: PersonalTransaction[] = [
      {
        id: 't1',
        customerId: 'c1',
        type: 'gave',
        amount: 500,
        currency: 'INR',
        transactionDate: '2026-10-05T10:00:00.000Z',
        note: 'Old Bill',
        version: 1,
        syncStatus: 'synced',
        createdAt: '2026-10-05T10:00:00.000Z',
        updatedAt: '2026-10-05T10:00:00.000Z',
      },
      {
        id: 't2',
        customerId: 'c1',
        type: 'got',
        amount: 500,
        currency: 'INR',
        transactionDate: '2026-11-01T10:00:00.000Z',
        note: 'Settled Till Nov 1',
        isCalculated: true,
        version: 1,
        syncStatus: 'synced',
        createdAt: '2026-11-01T10:00:00.000Z',
        updatedAt: '2026-11-01T10:00:00.000Z',
      },
      {
        id: 't3',
        customerId: 'c1',
        type: 'gave',
        amount: 1200,
        currency: 'INR',
        transactionDate: '2026-11-15T12:00:00.000Z',
        note: 'Milk & Supplies <A&B>',
        shopBusinessName: 'Krishna Store',
        version: 1,
        syncStatus: 'synced',
        createdAt: '2026-11-15T12:00:00.000Z',
        updatedAt: '2026-11-15T12:00:00.000Z',
      },
    ];

    const allFiltered = filterCustomerTransactions(txs, { mode: 'all' });
    expect(allFiltered).toHaveLength(3);

    const afterTag = filterCustomerTransactions(txs, { mode: 'prev_calculated' });
    expect(afterTag.map((t) => t.id)).toEqual(['t3']);

    const novMonth = filterCustomerTransactions(txs, { mode: 'month', selectedMonth: '2026-11' });
    expect(novMonth.map((t) => t.id)).toEqual(['t3', 't2']);

    const rangeFiltered = filterCustomerTransactions(txs, {
      mode: 'date_range',
      startDate: '2026-10-01',
      endDate: '2026-11-02',
    });
    expect(rangeFiltered.map((t) => t.id)).toEqual(['t2', 't1']);

    const stats = computeAnalyticsFromTransactions(afterTag);
    expect(stats.totalGave).toBe(1200);
    expect(stats.totalGot).toBe(0);
    expect(stats.netBalance).toBe(1200);

    const periodLabel = formatStatementPeriodLabel({ mode: 'prev_calculated' }, txs[1]);
    expect(periodLabel).toContain('After Prev Tag');

    const html = ReportService.buildCustomerStatementHtml({
      customerName: 'Rahul & Sons',
      phoneNumber: '9876543210',
      periodLabel,
      analytics: stats,
      transactions: afterTag,
    });

    expect(html).toContain('Rahul &amp; Sons');
    expect(html).toContain('Milk &amp; Supplies &lt;A&amp;B&gt;');
    expect(html).toContain('Krishna Store');
    expect(html).toContain('Period Totals:');
  });

  it('filters circle expenses by all, month, and date_range and computes circle analytics', () => {
    const members: GroupMember[] = [
      {
        id: 'm1',
        groupId: 'g1',
        userId: 'u1',
        userEmail: 'krishna@test.com',
        displayName: 'Krishna',
        status: 'accepted',
        role: 'owner',
        invitedAt: '2026-10-01T00:00:00Z',
        syncStatus: 'synced',
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-10-01T00:00:00Z',
      },
      {
        id: 'm2',
        groupId: 'g1',
        userId: 'u2',
        userEmail: 'rohit@test.com',
        displayName: 'Rohit',
        status: 'accepted',
        role: 'member',
        invitedAt: '2026-10-01T00:00:00Z',
        syncStatus: 'synced',
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-10-01T00:00:00Z',
      },
    ];

    const exps: GroupExpense[] = [
      {
        id: 'e1',
        cycleId: 'cy1',
        payerProfileId: 'u1',
        totalAmount: 1000,
        description: 'Oct Groceries',
        expenseDate: '2026-10-12T10:00:00.000Z',
        splitType: 'equal',
        isReversed: false,
        version: 1,
        syncStatus: 'synced',
        createdAt: '2026-10-12T10:00:00.000Z',
        updatedAt: '2026-10-12T10:00:00.000Z',
      },
      {
        id: 'e2',
        cycleId: 'cy1',
        payerProfileId: 'u2',
        totalAmount: 600,
        description: 'Nov Internet',
        expenseDate: '2026-11-05T10:00:00.000Z',
        splitType: 'equal',
        isReversed: false,
        version: 1,
        syncStatus: 'synced',
        createdAt: '2026-11-05T10:00:00.000Z',
        updatedAt: '2026-11-05T10:00:00.000Z',
      },
    ];

    const parts: ExpenseParticipant[] = [
      { id: 'p1', expenseId: 'e1', profileId: 'u1', allocatedShare: 500, isManualOverride: false, createdAt: '', updatedAt: '' },
      { id: 'p2', expenseId: 'e1', profileId: 'u2', allocatedShare: 500, isManualOverride: false, createdAt: '', updatedAt: '' },
      { id: 'p3', expenseId: 'e2', profileId: 'u1', allocatedShare: 300, isManualOverride: false, createdAt: '', updatedAt: '' },
      { id: 'p4', expenseId: 'e2', profileId: 'u2', allocatedShare: 300, isManualOverride: false, createdAt: '', updatedAt: '' },
    ];

    expect(filterCircleExpenses(exps, { mode: 'all' })).toHaveLength(2);
    const novOnly = filterCircleExpenses(exps, { mode: 'month', selectedMonth: '2026-11' });
    expect(novOnly.map((e) => e.id)).toEqual(['e2']);
    expect(formatCirclePeriodLabel({ mode: 'month', selectedMonth: '2026-11' })).toBe('Nov 2026');

    const circleStats = computeCircleAnalyticsFromExpenses({
      groupId: 'g1',
      cycleId: 'cy1',
      expenses: novOnly,
      members,
      participants: parts,
    });
    expect(circleStats.totalSpending).toBe(600);
    expect(circleStats.settlementOverview.instructions).toHaveLength(1);
    expect(circleStats.settlementOverview.instructions[0]?.fromProfileId).toBe('u1');
    expect(circleStats.settlementOverview.instructions[0]?.toProfileId).toBe('u2');
    expect(circleStats.settlementOverview.instructions[0]?.amountRupees).toBe(300);
  });
});
