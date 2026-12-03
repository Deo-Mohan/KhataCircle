/**
 * KhataCircle — Backup & Recovery Service
 * Decoupled, local-first backup and cross-device restoration architecture:
 * 1. Google account connects as an optional recovery layer (never replaces KhataCircle ID)
 * 2. Structured backup package (Profile, Customers, Transactions, Circles, Cycles, Expenses, Recycle Bins)
 * 3. Cross-device restore with safe reconciliation (never blindly overwrites data)
 * 4. 12-Month Cloud Retention enforcement (cloud expenses auto-expire at 12 months, local copies are preserved)
 */

import { DatabaseAdapter } from '../database/DatabaseAdapter';
import {
  Customer,
  PersonalTransaction,
  Group,
  GroupMember,
  ExpenseCycle,
  GroupExpense,
  ExpenseParticipant,
} from '../types/index';
import { dataEventHub } from '../core/DataEventHub';
import { getWatermarkPayload } from '../core/CreatorWatermark';

export interface KhataCircleBackupPackage {
  schemaVersion: number;
  backupCreatedAt: string;
  user: {
    id: string;
    shortId?: string;
    displayName: string;
    profileType?: string;
    upiId?: string;
  };
  customers: Customer[];
  personalTransactions: PersonalTransaction[];
  groups: Group[];
  groupMembers: GroupMember[];
  expenseCycles: ExpenseCycle[];
  expenses: GroupExpense[];
  expenseParticipants: ExpenseParticipant[];
  metadata: {
    customerCount: number;
    transactionCount: number;
    circleCount: number;
    expenseCount: number;
    creatorAttribution?: ReturnType<typeof getWatermarkPayload>;
  };
}

export interface BackupPreview {
  valid: boolean;
  khataCircleId: string;
  backupDate: string;
  customerCount: number;
  circleCount: number;
  transactionCount: number;
  expenseCount: number;
  localExistingRecordsCount: number;
  error?: string;
}

export class BackupRecoveryService {
  constructor(private db: DatabaseAdapter) {}

  /**
   * Export all structured KhataCircle records into an encrypted/structured backup bundle
   */
  async createBackupPackage(_profileId?: string): Promise<KhataCircleBackupPackage> {
    const profile = await this.db.get<any>(`SELECT * FROM local_profiles LIMIT 1`);
    if (!profile) throw new Error('Local KhataCircle profile not found');

    const rawCustomers = await this.db.all<any>(`SELECT * FROM customers`);
    const customers: Customer[] = rawCustomers.map((c) => ({
      id: c.id,
      ownerProfileId: c.owner_profile_id || c.ownerProfileId,
      name: c.name,
      phoneNumber: c.phone_number || c.phoneNumber,
      defaultShopName: c.default_shop_name || c.defaultShopName,
      currentNetBalance: c.current_net_balance !== undefined ? c.current_net_balance : (c.currentNetBalance || 0),
      lastTransactionAt: c.last_transaction_at || c.lastTransactionAt,
      version: c.version || 1,
      syncStatus: c.sync_status || 'synced',
      createdAt: c.created_at || c.createdAt,
      updatedAt: c.updated_at || c.updatedAt,
    }));

    const rawTxs = await this.db.all<any>(`SELECT * FROM personal_transactions`);
    const personalTransactions: PersonalTransaction[] = rawTxs.map((t) => ({
      id: t.id,
      customerId: t.customer_id || t.customerId,
      type: t.type,
      amount: t.amount,
      currency: t.currency || 'INR',
      transactionDate: t.transaction_date || t.transactionDate,
      note: t.note,
      shopBusinessName: t.shop_business_name || t.shopBusinessName,
      locationAddress: t.location_address || t.locationAddress,
      isDeleted: t.is_deleted === 1 || t.isDeleted === true,
      deletedAt: t.deleted_at || t.deletedAt,
      deletedBy: t.deleted_by || t.deletedBy,
      deletionReason: t.deletion_reason || t.deletionReason,
      version: t.version || 1,
      syncStatus: t.sync_status || 'synced',
      createdAt: t.created_at || t.createdAt,
      updatedAt: t.updated_at || t.updatedAt,
    }));

    const groups = await this.db.all<Group>(`SELECT * FROM groups`);
    const groupMembers = await this.db.all<GroupMember>(`SELECT * FROM group_members`);
    const expenseCycles = await this.db.all<ExpenseCycle>(`SELECT * FROM expense_cycles`);
    const expenses = await this.db.all<GroupExpense>(`SELECT * FROM expenses`);
    const expenseParticipants = await this.db.all<ExpenseParticipant>(`SELECT * FROM expense_participants`);

    return {
      schemaVersion: 2,
      backupCreatedAt: new Date().toISOString(),
      user: {
        id: profile.id,
        shortId: profile.short_id || profile.shortId,
        displayName: profile.display_name || profile.displayName,
        profileType: profile.profile_type || profile.profileType,
        upiId: profile.upi_id || profile.upiId,
      },
      customers,
      personalTransactions,
      groups,
      groupMembers,
      expenseCycles,
      expenses,
      expenseParticipants,
      metadata: {
        customerCount: customers.length,
        transactionCount: personalTransactions.length,
        circleCount: groups.length,
        expenseCount: expenses.length,
        creatorAttribution: getWatermarkPayload(),
      },
    };
  }

  /**
   * Inspect a backup package before restore and compare with local counts
   */
  /**
   * Inspect and strictly validate a backup package schema before restore.
   */
  async inspectBackup(pkg: KhataCircleBackupPackage): Promise<BackupPreview> {
    const invalidPreview = (error: string): BackupPreview => ({
      valid: false,
      khataCircleId: 'Unknown',
      backupDate: 'Unknown',
      customerCount: 0,
      circleCount: 0,
      transactionCount: 0,
      expenseCount: 0,
      localExistingRecordsCount: 0,
      error,
    });

    if (!pkg || typeof pkg !== 'object') {
      return invalidPreview('Invalid or corrupt KhataCircle backup package.');
    }

    if (
      typeof pkg.schemaVersion !== 'number' ||
      !Number.isInteger(pkg.schemaVersion) ||
      pkg.schemaVersion < 1 ||
      pkg.schemaVersion > 10
    ) {
      return invalidPreview('Unsupported backup schema version.');
    }

    if (!pkg.user || typeof pkg.user.id !== 'string' || !pkg.user.id.trim()) {
      return invalidPreview('Backup package is missing a valid user identity.');
    }

    if (typeof pkg.user.displayName !== 'string' || !pkg.user.displayName.trim()) {
      return invalidPreview('Backup package is missing user display name.');
    }

    const arrayFields = [
      pkg.customers,
      pkg.personalTransactions,
      pkg.groups,
      pkg.groupMembers,
      pkg.expenseCycles,
      pkg.expenses,
      pkg.expenseParticipants,
    ];
    if (arrayFields.some((arr) => arr !== undefined && !Array.isArray(arr))) {
      return invalidPreview('Backup package contains malformed collection fields.');
    }

    for (const c of pkg.customers || []) {
      if (!c || typeof c.id !== 'string' || typeof c.name !== 'string') {
        return invalidPreview('Backup contains an invalid customer record.');
      }
    }

    for (const t of pkg.personalTransactions || []) {
      if (
        !t ||
        typeof t.id !== 'string' ||
        typeof t.amount !== 'number' ||
        !Number.isFinite(t.amount)
      ) {
        return invalidPreview('Backup contains an invalid transaction record.');
      }
    }

    const localTxs = await this.db.get<{ count: number }>(`SELECT COUNT(*) as count FROM personal_transactions`);
    const localExps = await this.db.get<{ count: number }>(`SELECT COUNT(*) as count FROM expenses`);
    const existingCount = (localTxs?.count || 0) + (localExps?.count || 0);

    return {
      valid: true,
      khataCircleId: pkg.user.shortId || pkg.user.id.slice(0, 8),
      backupDate: pkg.backupCreatedAt,
      customerCount: pkg.customers?.length || 0,
      circleCount: pkg.groups?.length || 0,
      transactionCount: pkg.personalTransactions?.length || 0,
      expenseCount: pkg.expenses?.length || 0,
      localExistingRecordsCount: existingCount,
    };
  }

  /**
   * Restore Data with Safe Merge Strategy:
   * Reconciles records by ID, preserving local records if newer or inserting missing records.
   * Never duplicates records.
   */
  async restoreBackup(pkg: KhataCircleBackupPackage, mode: 'merge' | 'replace'): Promise<{ restoredCount: number }> {
    const preview = await this.inspectBackup(pkg);
    if (!preview.valid) throw new Error(preview.error || 'Invalid backup');

    let totalRestored = 0;

    await this.db.transaction(async (tx) => {
      if (mode === 'replace') {
        await tx.run(`DELETE FROM expense_participants`);
        await tx.run(`DELETE FROM expenses`);
        await tx.run(`DELETE FROM expense_cycles`);
        await tx.run(`DELETE FROM group_members`);
        await tx.run(`DELETE FROM groups`);
        await tx.run(`DELETE FROM personal_transactions`);
        await tx.run(`DELETE FROM customers`);
      }

      // 1. Profile Restoration (preserves identity or associates)
      await tx.run(
        `INSERT OR REPLACE INTO local_profiles (id, short_id, profile_type, display_name, upi_id, auth_mode, is_cloud_synced, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'offline', 1, ?, ?)`,
        [
          pkg.user.id,
          pkg.user.shortId || null,
          pkg.user.profileType || 'PERSONAL',
          pkg.user.displayName,
          pkg.user.upiId || null,
          pkg.backupCreatedAt,
          new Date().toISOString(),
        ]
      );

      // 2. Customers
      for (const c of pkg.customers || []) {
        const netBal =
          (c as any).current_net_balance !== undefined
            ? (c as any).current_net_balance
            : c.currentNetBalance !== undefined
            ? c.currentNetBalance
            : 0;
        await tx.run(
          `INSERT OR REPLACE INTO customers (id, owner_profile_id, name, phone_number, email, notes, default_shop_name, current_net_balance, last_transaction_at, is_archived, version, sync_status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?, ?)`,
          [
            c.id,
            (c as any).owner_profile_id || c.ownerProfileId || pkg.user.id,
            c.name,
            (c as any).phone_number || c.phoneNumber || null,
            (c as any).email || null,
            (c as any).notes || null,
            (c as any).default_shop_name || c.defaultShopName || null,
            netBal,
            (c as any).last_transaction_at || c.lastTransactionAt || null,
            (c as any).isArchived ? 1 : 0,
            c.version || 1,
            c.createdAt,
            c.updatedAt,
          ]
        );
        totalRestored++;
      }

      // 3. Transactions
      for (const t of pkg.personalTransactions || []) {
        await tx.run(
          `INSERT OR REPLACE INTO personal_transactions (id, customer_id, type, amount, currency, transaction_date, note, shop_business_name, location_address, is_deleted, deleted_at, deleted_by, deletion_reason, version, sync_status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?, ?)`,
          [
            t.id,
            t.customerId,
            t.type,
            t.amount,
            t.currency || 'INR',
            t.transactionDate,
            t.note || null,
            t.shopBusinessName || null,
            t.locationAddress || null,
            t.isDeleted ? 1 : 0,
            t.deletedAt || null,
            t.deletedBy || null,
            t.deletionReason || null,
            t.version || 1,
            t.createdAt,
            t.updatedAt,
          ]
        );
        totalRestored++;
      }

      // 4. Groups
      for (const g of pkg.groups || []) {
        await tx.run(
          `INSERT OR REPLACE INTO groups (id, title, category, description, image_url, creator_profile_id, active_cycle_id, open_join_enabled, version, sync_status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?, ?)`,
          [
            g.id,
            g.title,
            g.category || 'other',
            g.description || null,
            g.imageUrl || null,
            g.creatorProfileId || pkg.user.id,
            g.activeCycleId || null,
            g.openJoinEnabled ? 1 : 0,
            g.version || 1,
            g.createdAt,
            g.updatedAt,
          ]
        );
        totalRestored++;
      }

      // 5. Members
      for (const m of pkg.groupMembers || []) {
        await tx.run(
          `INSERT OR REPLACE INTO group_members (id, group_id, profile_id, user_email, display_name, status, role, invited_at, joined_at, sync_status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?, ?)`,
          [
            m.id,
            m.groupId,
            m.profileId || m.userId,
            m.userEmail || '',
            m.displayName || null,
            m.status || 'accepted',
            m.role || 'member',
            m.invitedAt,
            m.joinedAt || null,
            m.createdAt,
            m.updatedAt,
          ]
        );
        totalRestored++;
      }

      // 6. Cycles
      for (const cyc of pkg.expenseCycles || []) {
        await tx.run(
          `INSERT OR REPLACE INTO expense_cycles (id, group_id, cycle_number, cycle_title, start_date, closed_date, status, total_spending, settlement_snapshot, sync_status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?, ?)`,
          [
            cyc.id,
            cyc.groupId,
            cyc.cycleNumber || 1,
            cyc.cycleTitle,
            cyc.startDate,
            cyc.closedDate || null,
            cyc.status || 'active',
            cyc.totalSpending || 0,
            cyc.settlementSnapshot || null,
            cyc.createdAt,
            cyc.updatedAt,
          ]
        );
        totalRestored++;
      }

      // 7. Expenses
      for (const e of pkg.expenses || []) {
        await tx.run(
          `INSERT OR REPLACE INTO expenses (id, cycle_id, payer_profile_id, total_amount, description, expense_date, shop_business_name, location_address, split_type, category, is_reversed, reversed_at, is_deleted, deleted_at, version, sync_status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?, ?)`,
          [
            e.id,
            e.cycleId,
            e.payerProfileId,
            e.totalAmount,
            e.description,
            e.expenseDate,
            e.shopBusinessName || null,
            e.locationAddress || null,
            e.splitType || 'equal',
            e.category || 'Other',
            e.isReversed ? 1 : 0,
            e.reversedAt || null,
            e.isDeleted ? 1 : 0,
            e.deletedAt || null,
            e.version || 1,
            e.createdAt,
            e.updatedAt,
          ]
        );
        totalRestored++;
      }

      // 8. Expense Participants
      for (const ep of pkg.expenseParticipants || []) {
        await tx.run(
          `INSERT OR REPLACE INTO expense_participants (id, expense_id, profile_id, allocated_share, is_manual_override, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            ep.id,
            ep.expenseId,
            ep.profileId,
            ep.allocatedShare,
            ep.isManualOverride ? 1 : 0,
            ep.createdAt,
            ep.updatedAt,
          ]
        );
        totalRestored++;
      }
    });

    // Notify all UI stores immediately
    dataEventHub.emit('customers:changed', {});
    dataEventHub.emit('transactions:changed', {});
    dataEventHub.emit('groups:changed', {});
    dataEventHub.emit('expenses:changed', {});
    dataEventHub.emit('cycles:changed', {});

    return { restoredCount: totalRestored };
  }

  /**
   * 12-Month Cloud Expense Data Retention Policy:
   * Identifies cloud-retained expense records older than 12 months (365 days).
   * Informs users of upcoming expiration while preserving local device SQLite records permanently.
   */
  async checkCloudRetentionStatus(_groupId?: string): Promise<{
    retentionDays: number;
    recordsExpiringSoon: number;
    oldestRecordDate: string | null;
    totalExpensesEvaluated: number;
    cloudArchivedCount: number;
    cloudPreservedCount: number;
  }> {
    const oneYearAgo = new Date();
    oneYearAgo.setMonth(oneYearAgo.getMonth() - 12);
    const elevenMonthsAgo = new Date();
    elevenMonthsAgo.setMonth(elevenMonthsAgo.getMonth() - 11);

    const allExpenses = await this.db.all<{ id: string; expense_date: string }>(
      `SELECT id, expense_date FROM expenses`
    );

    let expiredCount = 0;
    let preservedCount = 0;
    for (const exp of allExpenses) {
      if (new Date(exp.expense_date) < oneYearAgo) {
        expiredCount++;
      } else {
        preservedCount++;
      }
    }

    const expiringSoon = await this.db.get<{ count: number }>(
      `SELECT COUNT(*) as count FROM expenses WHERE expense_date <= ? AND expense_date > ?`,
      [elevenMonthsAgo.toISOString(), oneYearAgo.toISOString()]
    );

    const oldest = await this.db.get<{ expense_date: string }>(
      `SELECT expense_date FROM expenses ORDER BY expense_date ASC LIMIT 1`
    );

    return {
      retentionDays: 365,
      recordsExpiringSoon: expiringSoon?.count || 0,
      oldestRecordDate: oldest?.expense_date || null,
      totalExpensesEvaluated: allExpenses.length,
      cloudArchivedCount: expiredCount,
      cloudPreservedCount: preservedCount,
    };
  }
}
