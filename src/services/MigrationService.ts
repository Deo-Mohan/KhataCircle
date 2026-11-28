/**
 * KhataCircle — Account Migration Service
 * Seamlessly promotes an Offline Profile to a Google Cloud Profile.
 * Preserves all local customers, transactions, and groups without data loss or duplicate IDs.
 */

import { ProfileRepository } from '../repositories/ProfileRepository';
import { SyncQueueRepository } from '../repositories/SyncQueueRepository';
import { DatabaseAdapter } from '../database/DatabaseAdapter';
import { SyncEngine } from './SyncEngine';

export class MigrationService {
  constructor(
    private profileRepo: ProfileRepository,
    private syncQueue: SyncQueueRepository,
    private db: DatabaseAdapter,
    private syncEngine: SyncEngine
  ) {}

  /**
   * Migrate offline device data to authenticated Google account
   */
  async linkGoogleAndMigrateData(params: {
    googleEmail: string;
    cloudUserId: string;
    displayName?: string;
  }): Promise<{ migratedCustomers: number; migratedTransactions: number; migratedGroups: number }> {
    const profile = await this.profileRepo.getProfile();
    if (!profile) {
      throw new Error('No local profile found to migrate');
    }

    // 1. Update local profile to Google authenticated mode
    await this.profileRepo.linkGoogleAccount({
      profileId: profile.id,
      googleEmail: params.googleEmail,
      cloudUserId: params.cloudUserId,
      displayName: params.displayName
    });

    // 2. Fetch all unsynced customers and enqueue for cloud upload
    const customers = await this.db.all<{ id: string; name: string }>(
      `SELECT * FROM customers WHERE owner_profile_id = ?`,
      [profile.id]
    );

    for (const c of customers) {
      await this.syncQueue.enqueue({
        operationType: 'CREATE',
        entityType: 'customer',
        entityId: c.id,
        payload: { ...c, owner_cloud_user_id: params.cloudUserId }
      });
    }

    // 3. Fetch all personal transactions and enqueue
    const transactions = await this.db.all<{ id: string }>(
      `SELECT * FROM personal_transactions`
    );

    for (const tx of transactions) {
      await this.syncQueue.enqueue({
        operationType: 'CREATE',
        entityType: 'personal_transaction',
        entityId: tx.id,
        payload: { ...tx, cloud_user_id: params.cloudUserId }
      });
    }

    // 4. Fetch all groups and enqueue
    const groups = await this.db.all<{ id: string }>(
      `SELECT * FROM groups WHERE creator_profile_id = ?`,
      [profile.id]
    );

    for (const g of groups) {
      await this.syncQueue.enqueue({
        operationType: 'CREATE',
        entityType: 'group',
        entityId: g.id,
        payload: { ...g, creator_cloud_user_id: params.cloudUserId }
      });
    }

    // 5. Trigger immediate background sync
    await this.syncEngine.syncPending();

    return {
      migratedCustomers: customers.length,
      migratedTransactions: transactions.length,
      migratedGroups: groups.length
    };
  }
}

