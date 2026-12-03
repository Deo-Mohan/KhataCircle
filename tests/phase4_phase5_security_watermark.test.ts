/**
 * KhataCircle — Phase 4 (Validation, Security, Scoped Queries) &
 * Phase 5 (Deep Watermarking & Integrity Guard) Verification Suite
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('expo-print', () => ({
  printToFileAsync: vi.fn().mockResolvedValue({ uri: 'file:///mock/report.pdf' }),
}));
vi.mock('expo-sharing', () => ({
  isAvailableAsync: vi.fn().mockResolvedValue(true),
  shareAsync: vi.fn().mockResolvedValue(undefined),
}));
import {
  validateAmountInput,
  validateRequiredText,
  validateOptionalPhone,
  validateSplitReconciliation,
  findDuplicateMemberNames,
  sanitizeDiagnosticPayload,
} from '../src/utils/validators';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import {
  verifyCreatorIntegrity,
  CREATOR_NAME,
  EMBEDDED_CREATOR_SIGNATURE,
} from '../src/core/CreatorWatermark';
import { ReportService } from '../src/services/ReportService';
import { ExportService } from '../src/services/ExportService';

describe('Phase 4 & 5: Validators, Security, Performance & Deep Watermarking', () => {
  let app: KhataCircleApp;

  beforeEach(async () => {
    const db = new MemoryDatabaseAdapter();
    app = new KhataCircleApp();
    await app.initialize({ dbAdapter: db });
  });

  it('validates amounts, required text, phones, splits, and diagnostic scrubbing', () => {
    expect(validateAmountInput('0').isValid).toBe(false);
    expect(validateAmountInput('12.345').isValid).toBe(false);
    expect(validateAmountInput('10000001').isValid).toBe(false);
    expect(validateAmountInput('250.75')).toEqual({ isValid: true, numericValue: 250.75 });

    expect(validateRequiredText('   ', 'Name').isValid).toBe(false);
    expect(validateRequiredText('Rahul', 'Name').isValid).toBe(true);

    expect(validateOptionalPhone('').isValid).toBe(true);
    expect(validateOptionalPhone('9876543210').isValid).toBe(true);
    expect(validateOptionalPhone('123').isValid).toBe(false);

    expect(
      validateSplitReconciliation({
        splitType: 'custom',
        totalAmount: 100,
        selectedParticipantIds: ['a', 'b'],
        customShares: { a: '60', b: '30' },
      }).isValid
    ).toBe(false);

    expect(
      validateSplitReconciliation({
        splitType: 'percentage',
        totalAmount: 100,
        selectedParticipantIds: ['a', 'b'],
        percentages: { a: '40', b: '60' },
      }).isValid
    ).toBe(true);

    expect(findDuplicateMemberNames(['Rahul', 'Priya', 'rahul'])).toEqual(['rahul']);

    const scrubbed = sanitizeDiagnosticPayload({
      id: 'u1',
      pinHash: 'abc',
      upiId: 'test@upi',
      nested: { phoneNumber: '9999999999', label: 'ok' },
    });
    expect(scrubbed.pinHash).toBe('[REDACTED]');
    expect(scrubbed.upiId).toBe('[REDACTED]');
    expect(scrubbed.nested.phoneNumber).toBe('[REDACTED]');
    expect(scrubbed.nested.label).toBe('ok');
  });

  it('enforces 30-second brute-force PIN lockout after 5 failed attempts', async () => {
    await app.appLock.setPin('1234', '1234');

    for (let i = 0; i < 4; i++) {
      expect(await app.appLock.verifyPin('9999')).toBe(false);
      const midStatus = await app.appLock.getLockoutStatus();
      expect(midStatus.isLockedOut).toBe(false);
    }

    // 5th failed attempt triggers lockout
    expect(await app.appLock.verifyPin('9999')).toBe(false);
    const lockedStatus = await app.appLock.getLockoutStatus();
    expect(lockedStatus.isLockedOut).toBe(true);
    expect(lockedStatus.remainingSeconds).toBeGreaterThan(0);

    // Even the correct PIN is rejected while locked out
    expect(await app.appLock.verifyPin('1234')).toBe(false);
  });

  it('strictly validates backup package schema before restoration', async () => {
    const badVersion = await app.backupRecoveryService.inspectBackup({
      schemaVersion: 99,
      user: { id: 'u1', displayName: 'Test' },
    } as any);
    expect(badVersion.valid).toBe(false);

    const badTx = await app.backupRecoveryService.inspectBackup({
      schemaVersion: 2,
      backupCreatedAt: new Date().toISOString(),
      user: { id: 'u1', displayName: 'Test' },
      customers: [],
      personalTransactions: [{ id: 'tx1', amount: 'not-a-number' }],
      groups: [],
      groupMembers: [],
      expenseCycles: [],
      expenses: [],
      expenseParticipants: [],
      metadata: { customerCount: 0, transactionCount: 1, circleCount: 0, expenseCount: 0 },
    } as any);
    expect(badTx.valid).toBe(false);
  });

  it('scopes expense participants lookup strictly to requested expense IDs', async () => {
    const profile = await app.profileRepo.createOfflineProfile('Krishna Mohan');
    const { initialCycle: c1 } = await app.groupRepo.createGroup({
      title: 'G1',
      creatorProfileId: profile.id,
    });
    const { initialCycle: c2 } = await app.groupRepo.createGroup({
      title: 'G2',
      creatorProfileId: profile.id,
    });

    const e1 = await app.expenseRepo.createExpense({
      cycleId: c1.id,
      payerProfileId: profile.id,
      totalAmount: 100,
      description: 'Lunch',
      participantProfileIds: [profile.id],
    });
    await app.expenseRepo.createExpense({
      cycleId: c2.id,
      payerProfileId: profile.id,
      totalAmount: 200,
      description: 'Dinner',
      participantProfileIds: [profile.id],
    });

    const scoped = await app.expenseRepo.getParticipantsForExpenses([e1.expense.id]);
    expect(scoped).toHaveLength(1);
    expect(scoped[0]?.expenseId).toBe(e1.expense.id);
  });

  it('verifies Krishna Mohan integrity signature and embeds deep watermarks across exports', async () => {
    const authentic = verifyCreatorIntegrity();
    expect(authentic.isAuthentic).toBe(true);
    expect(authentic.creatorName).toBe('Krishna Mohan');
    expect(authentic.signature).toBe(EMBEDDED_CREATOR_SIGNATURE);
    expect(app.creatorIntegrity.isAuthentic).toBe(true);

    // Tampering invalidates the integrity check
    const tampered = verifyCreatorIntegrity({ creatorName: 'Fake Creator' });
    expect(tampered.isAuthentic).toBe(false);

    // Backup attribution
    const profile = await app.profileRepo.createOfflineProfile(CREATOR_NAME);
    const pkg = await app.backupRecoveryService.createBackupPackage(profile.id);
    expect(pkg.metadata.creatorAttribution?.author).toBe('Krishna Mohan');
    expect(pkg.metadata.creatorAttribution?.verified).toBe(true);

    // PDF HTML watermark
    const html = ReportService.buildCustomerStatementHtml({
      customerName: 'Rahul',
      periodLabel: 'All Time',
      analytics: {
        customerId: 'c1',
        customerName: 'Rahul',
        period: 'all_time',
        periodLabel: 'All Time',
        totalGave: 500,
        totalGot: 200,
        netBalance: 300,
        transactionCount: 2,
        gaveCount: 1,
        gotCount: 1,
        monthlyTrend: [],
        topShops: [],
      },
      transactions: [],
    });
    expect(html).toContain('<meta name="author" content="Krishna Mohan" />');
    expect(html).toContain('<meta name="x-kc-sig"');
    expect(html).not.toContain('kc-watermark');

    // Tally XML header comment watermark
    const xml = ExportService.exportCustomerToTallyXml(
      {
        id: 'c1',
        ownerProfileId: profile.id,
        name: 'Rahul',
        currentNetBalance: 100,
        version: 1,
        syncStatus: 'pending',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      []
    );
    expect(xml).toContain('Author: Krishna Mohan');
  });
});
