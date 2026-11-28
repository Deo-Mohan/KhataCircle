/**
 * KhataCircle — Sync Queue Repository
 * Manages atomic offline mutations destined for background cloud sync.
 */

import { DatabaseAdapter } from '../database/DatabaseAdapter';
import { SyncQueueItem, SyncStatus, OperationType } from '../types/index';
import { generateUUID } from '../utils/crypto';

export class SyncQueueRepository {
  constructor(private db: DatabaseAdapter) {}

  async enqueue(item: {
    operationType: OperationType;
    entityType: string;
    entityId: string;
    payload: Record<string, unknown>;
    version?: number;
  }): Promise<SyncQueueItem> {
    const queueItem: SyncQueueItem = {
      id: generateUUID(),
      operationType: item.operationType,
      entityType: item.entityType,
      entityId: item.entityId,
      payload: JSON.stringify(item.payload),
      version: item.version ?? 1,
      retryCount: 0,
      syncStatus: 'pending',
      createdAt: new Date().toISOString()
    };

    await this.db.run(
      `INSERT INTO sync_queue (id, operation_type, entity_type, entity_id, payload, version, retry_count, sync_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        queueItem.id,
        queueItem.operationType,
        queueItem.entityType,
        queueItem.entityId,
        queueItem.payload,
        queueItem.version,
        queueItem.retryCount,
        queueItem.syncStatus,
        queueItem.createdAt
      ]
    );

    return queueItem;
  }

  async getPending(limit = 50): Promise<SyncQueueItem[]> {
    const rows = await this.db.all<{
      id: string;
      operation_type: OperationType;
      entity_type: string;
      entity_id: string;
      payload: string;
      version: number;
      retry_count: number;
      sync_status: SyncStatus;
      last_error?: string;
      created_at: string;
    }>(
      `SELECT * FROM sync_queue WHERE sync_status = ? ORDER BY created_at ASC LIMIT ?`,
      ['pending', limit]
    );

    return rows.map(r => ({
      id: r.id,
      operationType: r.operation_type,
      entityType: r.entity_type,
      entityId: r.entity_id,
      payload: r.payload,
      version: r.version,
      retryCount: r.retry_count,
      syncStatus: r.sync_status,
      lastError: r.last_error,
      createdAt: r.created_at
    }));
  }

  async markStatus(id: string, status: SyncStatus, error?: string): Promise<void> {
    await this.db.run(
      `UPDATE sync_queue SET sync_status = ?, last_error = ? WHERE id = ?`,
      [status, error || null, id]
    );
  }

  async incrementRetry(id: string, error: string): Promise<void> {
    const current = await this.db.get<{ retry_count: number }>(
      `SELECT retry_count FROM sync_queue WHERE id = ?`,
      [id]
    );
    const newCount = (current?.retry_count ?? 0) + 1;
    const newStatus: SyncStatus = newCount >= 5 ? 'failed' : 'pending';

    await this.db.run(
      `UPDATE sync_queue SET retry_count = ?, sync_status = ?, last_error = ? WHERE id = ?`,
      [newCount, newStatus, error, id]
    );
  }

  async clearSynced(): Promise<number> {
    const res = await this.db.run(
      `DELETE FROM sync_queue WHERE sync_status = ?`,
      ['synced']
    );
    return res.changes;
  }
}

