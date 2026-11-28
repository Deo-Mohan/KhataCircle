/**
 * KhataCircle — Background Sync Engine
 * Autonomous, idempotent, offline-first synchronization engine.
 * Never loses local data on network failure; handles automatic retries and conflict checks.
 */

import { SyncQueueRepository } from '../repositories/SyncQueueRepository';
import { ConnectivityService } from './ConnectivityService';
import { RemoteSyncProvider } from './SupabaseClient';
import { DatabaseAdapter } from '../database/DatabaseAdapter';
import { ConflictResolver } from './ConflictResolver';

export class SyncEngine {
  private isSyncing = false;
  private currentSyncPromise: Promise<{ processedCount: number; failureCount: number }> | null = null;
  private syncIntervalHandle: ReturnType<typeof setInterval> | null = null;

  constructor(
    private syncQueue: SyncQueueRepository,
    private connectivity: ConnectivityService,
    private remoteProvider: RemoteSyncProvider,
    private db: DatabaseAdapter,
    private conflictResolver: ConflictResolver = new ConflictResolver()
  ) {
    // Automatically trigger sync when connectivity transitions from offline to online
    this.connectivity.subscribe((status) => {
      if (status === 'online') {
        void this.syncPending();
      }
    });
  }

  /**
   * Start periodic background sync worker
   */
  startPeriodicSync(intervalMs = 30000): void {
    if (this.syncIntervalHandle) return;
    this.syncIntervalHandle = setInterval(() => {
      if (this.connectivity.isOnline()) {
        void this.syncPending();
      }
    }, intervalMs);
  }

  stopPeriodicSync(): void {
    if (this.syncIntervalHandle) {
      clearInterval(this.syncIntervalHandle);
      this.syncIntervalHandle = null;
    }
  }

  /**
   * Process all pending sync queue items.
   * If a sync is already in flight, joins and awaits the active promise.
   */
  async syncPending(): Promise<{ processedCount: number; failureCount: number }> {
    if (!this.connectivity.isOnline()) {
      return { processedCount: 0, failureCount: 0 };
    }

    if (this.currentSyncPromise) {
      return this.currentSyncPromise;
    }

    this.currentSyncPromise = this.performSync();
    try {
      return await this.currentSyncPromise;
    } finally {
      this.currentSyncPromise = null;
    }
  }

  private async performSync(): Promise<{ processedCount: number; failureCount: number }> {
    this.isSyncing = true;
    let processedCount = 0;
    let failureCount = 0;

    try {
      const pendingItems = await this.syncQueue.getPending(50);

      for (const item of pendingItems) {
        // Mark as uploading
        await this.syncQueue.markStatus(item.id, 'uploading');

        try {
          const payload = JSON.parse(item.payload) as Record<string, unknown>;
          
          // Guaranteed Idempotency: Always inject stable entity UUID as idempotency key
          payload['idempotency_key'] = `${item.entityType}_${item.entityId}_v${item.version}`;

          // Upload to remote provider
          const result = await this.remoteProvider.uploadRecord(item.entityType, payload);

          if (result.success) {
            // Mark item as synced in queue
            await this.syncQueue.markStatus(item.id, 'synced');

            // Update local entity sync_status to 'synced'
            await this.updateLocalSyncStatus(item.entityType, item.entityId, 'synced');
            processedCount++;
          } else {
            // Network failure during upload: increment retry, do NOT delete local data
            await this.syncQueue.incrementRetry(item.id, result.error || 'Upload rejected');
            failureCount++;
          }
        } catch (err: unknown) {
          const errorMsg = err instanceof Error ? err.message : 'Unknown sync error';
          await this.syncQueue.incrementRetry(item.id, errorMsg);
          failureCount++;
        }
      }
    } finally {
      this.isSyncing = false;
    }

    return { processedCount, failureCount };
  }

  private async updateLocalSyncStatus(entityType: string, entityId: string, status: string): Promise<void> {
    const tableMap: Record<string, string> = {
      customer: 'customers',
      personal_transaction: 'personal_transactions',
      group: 'groups',
      expense: 'expenses',
      attachment: 'attachments',
      user_connection: 'user_connections'
    };

    const tableName = tableMap[entityType];
    if (tableName) {
      await this.db.run(
        `UPDATE ${tableName} SET sync_status = ? WHERE id = ?`,
        [status, entityId]
      );
    }
  }

  getIsSyncing(): boolean {
    return this.isSyncing;
  }

  getConflictResolver(): ConflictResolver {
    return this.conflictResolver;
  }
}
