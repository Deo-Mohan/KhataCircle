/**
 * KhataCircle — Multi-User Realtime Synchronization Service
 * Coordinates bidirectional remote delta pulls, Supabase Realtime channel subscriptions,
 * conflict registration, and missed-event recovery for groups, expenses, and invitations.
 */

import { DatabaseAdapter } from '../database/DatabaseAdapter';
import { getSupabaseClient, RemoteSyncProvider } from './SupabaseClient';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { ConnectivityService } from './ConnectivityService';
import { ConflictResolver } from './ConflictResolver';
import { NotificationService } from './NotificationService';
import { SyncQueueRepository } from '../repositories/SyncQueueRepository';
import { generateUUID } from '../utils/crypto';

export interface RealtimeSyncEvent {
  entityType: string;
  eventType: 'INSERT' | 'UPDATE' | 'DELETE';
  payload: Record<string, unknown>;
  timestamp: string;
}

export type RealtimeEventSubscriber = (event: RealtimeSyncEvent) => void;

export class RealtimeSyncService {
  private lastSyncTimestamp: string = '1970-01-01T00:00:00.000Z';
  private subscribers: Set<RealtimeEventSubscriber> = new Set();
  private currentPullPromise: Promise<{ pulledCount: number; conflictCount: number; errors: string[] }> | null = null;
  private realtimeChannel: RealtimeChannel | null = null;

  constructor(
    private db: DatabaseAdapter,
    private remoteProvider: RemoteSyncProvider,
    private connectivity: ConnectivityService,
    private conflictResolver: ConflictResolver,
    private notificationService?: NotificationService,
    private _syncQueue?: SyncQueueRepository
  ) {
    // Suppress unused warning
    void this._syncQueue;
    // When reconnecting from offline to online, perform missed event delta pull
    let wasOffline = false;
    this.connectivity.subscribe((status) => {
      if (status === 'offline') {
        wasOffline = true;
      } else if (status === 'online' && wasOffline) {
        wasOffline = false;
        void this.pullRemoteChanges();
      }
    });
  }

  subscribe(callback: RealtimeEventSubscriber): () => void {
    this.subscribers.add(callback);
    return () => {
      this.subscribers.delete(callback);
    };
  }

  private notifySubscribers(event: RealtimeSyncEvent): void {
    for (const sub of this.subscribers) {
      try {
        sub(event);
      } catch (err) {
        console.error('Error in realtime subscriber:', err);
      }
    }
  }

  getLastSyncTimestamp(): string {
    return this.lastSyncTimestamp;
  }

  setLastSyncTimestamp(ts: string): void {
    this.lastSyncTimestamp = ts;
  }

  /**
   * Subscribes to live Supabase Postgres Changes across multi-user Circle tables.
   */
  startSupabaseRealtime(): void {
    const client = getSupabaseClient();
    if (!client || this.realtimeChannel) return;

    const tableEntityMap: Array<{ table: string; entityType: string }> = [
      { table: 'groups', entityType: 'group' },
      { table: 'group_members', entityType: 'group_member' },
      { table: 'expense_cycles', entityType: 'expense_cycle' },
      { table: 'expenses', entityType: 'expense' },
      { table: 'expense_participants', entityType: 'expense_participant' },
      { table: 'user_connections', entityType: 'user_connection' },
      { table: 'group_invitations', entityType: 'group_invitation' },
      { table: 'notifications', entityType: 'notification' },
    ];

    let channel = client.channel('khatacircle-realtime');
    for (const entry of tableEntityMap) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: entry.table },
        (change) => {
          const eventType = change.eventType as 'INSERT' | 'UPDATE' | 'DELETE';
          const payload = (
            eventType === 'DELETE' ? change.old : change.new
          ) as Record<string, unknown>;
          if (payload && typeof payload === 'object') {
            void this.handleRealtimeEvent(entry.entityType, eventType, payload);
          }
        }
      );
    }

    this.realtimeChannel = channel.subscribe();
  }

  stopSupabaseRealtime(): void {
    const client = getSupabaseClient();
    if (client && this.realtimeChannel) {
      void client.removeChannel(this.realtimeChannel);
      this.realtimeChannel = null;
    }
  }

  /**
   * Pulls remote changes across all multi-user tables since last sync.
   * Ingests deltas idempotently, detects version conflicts, and records them.
   */
  async pullRemoteChanges(sinceTimestamp?: string): Promise<{
    pulledCount: number;
    conflictCount: number;
    errors: string[];
  }> {
    if (!this.connectivity.isOnline()) {
      return { pulledCount: 0, conflictCount: 0, errors: ['Offline'] };
    }

    if (this.currentPullPromise) {
      return this.currentPullPromise;
    }

    this.currentPullPromise = this.performPull(sinceTimestamp);
    try {
      return await this.currentPullPromise;
    } finally {
      this.currentPullPromise = null;
    }
  }

  private async performPull(sinceTimestamp?: string): Promise<{
    pulledCount: number;
    conflictCount: number;
    errors: string[];
  }> {
    const fetchSince = sinceTimestamp || this.lastSyncTimestamp;
    let pulledCount = 0;
    let conflictCount = 0;
    const errors: string[] = [];

    const entityTypes = [
      'group',
      'group_member',
      'expense_cycle',
      'expense',
      'expense_participant',
      'user_connection',
      'group_invitation',
      'notification'
    ];

    for (const entityType of entityTypes) {
      try {
        const records = await this.remoteProvider.fetchRemoteChanges(entityType, fetchSince);
        for (const record of records) {
          const result = await this.ingestRemoteRecord(entityType, record);
          pulledCount++;
          if (result.hasConflict) {
            conflictCount++;
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`Error pulling ${entityType}: ${msg}`);
      }
    }

    this.lastSyncTimestamp = new Date().toISOString();
    return { pulledCount, conflictCount, errors };
  }

  /**
   * Directly ingest a realtime push event (e.g. from Supabase channel).
   */
  async handleRealtimeEvent(
    entityType: string,
    eventType: 'INSERT' | 'UPDATE' | 'DELETE',
    payload: Record<string, unknown>
  ): Promise<void> {
    if (eventType === 'DELETE') {
      const table = this.getTableName(entityType);
      const id = (payload['id'] as string) || '';
      if (table && id) {
        await this.db.run(`DELETE FROM ${table} WHERE id = ?`, [id]);
      }
    } else {
      await this.ingestRemoteRecord(entityType, payload);
    }

    this.notifySubscribers({
      entityType,
      eventType,
      payload,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Idempotently ingests a remote record into the local SQLite database.
   */
  private async ingestRemoteRecord(
    entityType: string,
    remote: Record<string, unknown>
  ): Promise<{ hasConflict: boolean }> {
    const table = this.getTableName(entityType);
    if (!table) return { hasConflict: false };

    const entityId = (remote['id'] as string) || '';
    if (!entityId) return { hasConflict: false };

    // Check if local record exists
    const existing = await this.db.get<Record<string, unknown>>(
      `SELECT * FROM ${table} WHERE id = ?`,
      [entityId]
    );

    let hasConflict = false;

    if (!existing) {
      // 1. New remote record -> Direct INSERT
      await this.insertLocalRecord(table, remote);
    } else {
      // 2. Existing local record -> Check for conflict or update
      const localSyncStatus = existing['sync_status'] || existing['syncStatus'];
      const localVersion = Number(existing['version'] || 1);
      const remoteVersion = Number(remote['version'] || 1);

      if (localSyncStatus === 'pending' && localVersion !== remoteVersion) {
        // Pending local edit conflicted with incoming remote update
        hasConflict = true;
        const resolution = this.conflictResolver.resolve(
          entityType,
          {
            id: entityId,
            version: localVersion,
            updatedAt: (existing['updated_at'] || existing['updatedAt'] || '') as string,
            ...existing
          },
          {
            id: entityId,
            version: remoteVersion,
            updatedAt: (remote['updated_at'] || remote['updatedAt'] || '') as string,
            ...remote
          }
        );

        const now = new Date().toISOString();

        // Record conflict in database
        await this.db.run(
          `INSERT INTO conflicts (id, entity_type, entity_id, client_version, server_version, conflict_data, resolution_strategy, resolved_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            generateUUID(),
            entityType,
            entityId,
            localVersion,
            remoteVersion,
            JSON.stringify({ client: existing, server: remote }),
            resolution.type,
            now,
            now
          ]
        );

        // Apply resolution payload locally
        if (resolution.type === 'USE_REMOTE') {
          await this.updateLocalRecord(table, entityId, resolution.entity);
        } else if (resolution.type === 'USE_LOCAL') {
          // Keep local version
        } else if (this.notificationService) {
          const targetUser = (existing['user_id'] || existing['owner_id'] || existing['profile_id'] || 'local_user') as string;
          await this.notificationService.createNotification({
            userId: targetUser,
            type: 'conflict_detected',
            title: 'Conflict Detected',
            message: `A conflict occurred while synchronizing ${entityType}. Local data was preserved.`,
            data: { entityType, entityId }
          });
        }
      } else {
        // Normal update from remote
        await this.updateLocalRecord(table, entityId, remote);
      }
    }

    return { hasConflict };
  }

  private getTableName(entityType: string): string | null {
    const tableMap: Record<string, string> = {
      group: 'groups',
      groups: 'groups',
      group_member: 'group_members',
      group_members: 'group_members',
      expense_cycle: 'expense_cycles',
      expense_cycles: 'expense_cycles',
      expense: 'expenses',
      expenses: 'expenses',
      expense_participant: 'expense_participants',
      expense_participants: 'expense_participants',
      user_connection: 'user_connections',
      user_connections: 'user_connections',
      group_invitation: 'group_invitations',
      group_invitations: 'group_invitations',
      notification: 'notifications',
      notifications: 'notifications'
    };
    return tableMap[entityType] || null;
  }

  private async insertLocalRecord(table: string, data: Record<string, unknown>): Promise<void> {
    const keys: string[] = [];
    const values: unknown[] = [];
    let nestedParticipants: Record<string, unknown>[] | null = null;

    for (const [rawKey, rawVal] of Object.entries(data)) {
      if (rawKey === 'idempotency_key') continue;
      if (rawKey === 'participants' && Array.isArray(rawVal)) {
        nestedParticipants = rawVal as Record<string, unknown>[];
        continue;
      }
      if (Array.isArray(rawVal)) continue;
      if (typeof rawVal === 'object' && rawVal !== null) {
        if (rawKey !== 'settlement_snapshot' && rawKey !== 'data' && rawKey !== 'conflict_data') {
          continue;
        }
      }

      // Map camelCase to snake_case column names and deduplicate
      const col = this.toSnakeCase(rawKey);
      const val = typeof rawVal === 'boolean' ? (rawVal ? 1 : 0) : rawVal;
      const existingIdx = keys.indexOf(col);
      if (existingIdx >= 0) {
        values[existingIdx] = val;
      } else {
        keys.push(col);
        values.push(val);
      }
    }

    // Ensure sync_status is 'synced'
    const syncIdx = keys.indexOf('sync_status');
    if (syncIdx >= 0) {
      values[syncIdx] = 'synced';
    } else {
      keys.push('sync_status');
      values.push('synced');
    }

    const placeholders = keys.map(() => '?').join(', ');
    await this.db.run(
      `INSERT OR REPLACE INTO ${table} (${keys.join(', ')}) VALUES (${placeholders})`,
      values
    );

    // If there were nested participants, insert them into expense_participants
    if (nestedParticipants && nestedParticipants.length > 0) {
      for (const p of nestedParticipants) {
        await this.insertLocalRecord('expense_participants', p);
      }
    }

    // If table is expenses, update cycle total spending
    if (table === 'expenses') {
      const cycleId = (data['cycle_id'] || data['cycleId']) as string;
      const isReversed = Number(data['is_reversed'] || data['isReversed'] || 0) === 1;
      if (cycleId && !isReversed) {
        const allExpenses = await this.db.all<{ total_amount?: number }>(
          `SELECT total_amount FROM expenses WHERE cycle_id = ? AND is_reversed = 0`,
          [cycleId]
        );
        const sum = allExpenses.reduce((acc, row) => acc + (row.total_amount || 0), 0);
        await this.db.run(
          `UPDATE expense_cycles SET total_spending = ?, updated_at = ? WHERE id = ?`,
          [sum, new Date().toISOString(), cycleId]
        );
      }
    }
  }

  private async updateLocalRecord(table: string, id: string, data: Record<string, unknown>): Promise<void> {
    const colMap = new Map<string, unknown>();
    let nestedParticipants: Record<string, unknown>[] | null = null;

    for (const [rawKey, rawVal] of Object.entries(data)) {
      if (rawKey.toLowerCase() === 'id' || rawKey === 'idempotency_key') continue;
      if (rawKey === 'participants' && Array.isArray(rawVal)) {
        nestedParticipants = rawVal as Record<string, unknown>[];
        continue;
      }
      if (Array.isArray(rawVal)) continue;
      if (typeof rawVal === 'object' && rawVal !== null) {
        if (rawKey !== 'settlement_snapshot' && rawKey !== 'data' && rawKey !== 'conflict_data') {
          continue;
        }
      }

      const col = this.toSnakeCase(rawKey);
      const val = typeof rawVal === 'boolean' ? (rawVal ? 1 : 0) : rawVal;
      colMap.set(col, val);
    }

    colMap.set('sync_status', 'synced');

    const setClauses: string[] = [];
    const values: unknown[] = [];

    for (const [col, val] of colMap.entries()) {
      setClauses.push(`${col} = ?`);
      values.push(val);
    }

    values.push(id);

    await this.db.run(
      `UPDATE ${table} SET ${setClauses.join(', ')} WHERE id = ?`,
      values
    );

    if (nestedParticipants && nestedParticipants.length > 0) {
      for (const p of nestedParticipants) {
        await this.insertLocalRecord('expense_participants', p);
      }
    }
  }

  private toSnakeCase(str: string): string {
    return str.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`).replace(/^_/, '');
  }
}
