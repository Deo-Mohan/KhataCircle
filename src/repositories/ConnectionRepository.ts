/**
 * KhataCircle — User Connection Repository
 * Secure user-to-user connection handshake: Request -> Pending -> Accepted.
 * Enforces privacy boundary before financial data can be shared.
 */

import { DatabaseAdapter } from '../database/DatabaseAdapter';
import { UserConnection, ConnectionStatus, SyncStatus } from '../types/index';
import { generateUUID } from '../utils/crypto';
import { SyncQueueRepository } from './SyncQueueRepository';
import { dataEventHub } from '../core/DataEventHub';

export class ConnectionRepository {
  constructor(
    private db: DatabaseAdapter,
    private syncQueue?: SyncQueueRepository
  ) {}

  async createConnectionRequest(data: {
    requesterProfileId: string;
    targetEmail: string;
    targetName?: string;
    targetAvatarUrl?: string;
    targetProfileId?: string;
    originDeviceId?: string;
  }): Promise<UserConnection> {
    const cleanEmail = data.targetEmail.toLowerCase().trim();
    const existing = await this.findConnection(data.requesterProfileId, cleanEmail);

    if (existing && existing.status !== 'cancelled' && existing.status !== 'rejected') {
      throw new Error(`A connection or pending request already exists with ${cleanEmail}`);
    }

    const now = new Date().toISOString();
    const conn: UserConnection = {
      id: existing ? existing.id : generateUUID(),
      requesterProfileId: data.requesterProfileId,
      targetEmail: cleanEmail,
      targetProfileId: data.targetProfileId,
      targetName: data.targetName,
      targetAvatarUrl: data.targetAvatarUrl,
      status: 'pending',
      syncStatus: 'pending',
      originDeviceId: data.originDeviceId,
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now
    };

    if (existing) {
      await this.db.run(
        `UPDATE user_connections 
         SET status = 'pending', target_name = ?, target_avatar_url = ?, updated_at = ?, sync_status = 'pending'
         WHERE id = ?`,
        [conn.targetName || null, conn.targetAvatarUrl || null, now, conn.id]
      );
    } else {
      await this.db.run(
        `INSERT INTO user_connections (id, requester_profile_id, target_email, target_profile_id, target_name, target_avatar_url, status, sync_status, origin_device_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          conn.id,
          conn.requesterProfileId,
          conn.targetEmail,
          conn.targetProfileId || null,
          conn.targetName || null,
          conn.targetAvatarUrl || null,
          conn.status,
          conn.syncStatus,
          conn.originDeviceId || null,
          conn.createdAt,
          conn.updatedAt
        ]
      );
    }

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: existing ? 'UPDATE' : 'CREATE',
        entityType: 'user_connection',
        entityId: conn.id,
        payload: { ...conn }
      });
    }

    dataEventHub.emit('connections:changed', {
      profileId: conn.requesterProfileId,
      connectionId: conn.id
    });

    return conn;
  }

  async findConnection(requesterProfileId: string, targetEmail: string): Promise<UserConnection | null> {
    const r = await this.db.get<{
      id: string;
      requester_profile_id: string;
      target_email: string;
      target_profile_id?: string;
      target_name?: string;
      target_avatar_url?: string;
      status: ConnectionStatus;
      sync_status: SyncStatus;
      origin_device_id?: string;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT * FROM user_connections WHERE requester_profile_id = ? AND target_email = ? LIMIT 1`,
      [requesterProfileId, targetEmail.toLowerCase().trim()]
    );

    if (!r) return null;

    return {
      id: r.id,
      requesterProfileId: r.requester_profile_id,
      targetEmail: r.target_email,
      targetProfileId: r.target_profile_id,
      targetName: r.target_name,
      targetAvatarUrl: r.target_avatar_url,
      status: r.status,
      syncStatus: r.sync_status,
      originDeviceId: r.origin_device_id,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  }

  async getConnectionById(id: string): Promise<UserConnection | null> {
    const r = await this.db.get<{
      id: string;
      requester_profile_id: string;
      target_email: string;
      target_profile_id?: string;
      target_name?: string;
      target_avatar_url?: string;
      status: ConnectionStatus;
      sync_status: SyncStatus;
      origin_device_id?: string;
      created_at: string;
      updated_at: string;
    }>(`SELECT * FROM user_connections WHERE id = ?`, [id]);

    if (!r) return null;

    return {
      id: r.id,
      requesterProfileId: r.requester_profile_id,
      targetEmail: r.target_email,
      targetProfileId: r.target_profile_id,
      targetName: r.target_name,
      targetAvatarUrl: r.target_avatar_url,
      status: r.status,
      syncStatus: r.sync_status,
      originDeviceId: r.origin_device_id,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  }

  async getConnections(profileId: string, filterStatus?: ConnectionStatus): Promise<UserConnection[]> {
    let sql = `SELECT * FROM user_connections WHERE requester_profile_id = ?`;
    const params: unknown[] = [profileId];

    if (filterStatus) {
      sql += ` AND status = ?`;
      params.push(filterStatus);
    }
    sql += ` ORDER BY updated_at DESC`;

    const rows = await this.db.all<{
      id: string;
      requester_profile_id: string;
      target_email: string;
      target_profile_id?: string;
      target_name?: string;
      target_avatar_url?: string;
      status: ConnectionStatus;
      sync_status: SyncStatus;
      origin_device_id?: string;
      created_at: string;
      updated_at: string;
    }>(sql, params);

    return rows.map(r => ({
      id: r.id,
      requesterProfileId: r.requester_profile_id,
      targetEmail: r.target_email,
      targetProfileId: r.target_profile_id,
      targetName: r.target_name,
      targetAvatarUrl: r.target_avatar_url,
      status: r.status,
      syncStatus: r.sync_status,
      originDeviceId: r.origin_device_id,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    }));
  }

  async updateConnectionStatus(params: {
    id: string;
    status: ConnectionStatus;
    targetProfileId?: string;
    targetName?: string;
  }): Promise<UserConnection> {
    const existing = await this.getConnectionById(params.id);
    if (!existing) {
      throw new Error(`Connection ${params.id} not found`);
    }

    const now = new Date().toISOString();
    await this.db.run(
      `UPDATE user_connections 
       SET status = ?, target_profile_id = COALESCE(?, target_profile_id), target_name = COALESCE(?, target_name), updated_at = ?, sync_status = 'pending'
       WHERE id = ?`,
      [params.status, params.targetProfileId || null, params.targetName || null, now, params.id]
    );

    const updated = await this.getConnectionById(params.id);
    if (!updated) {
      throw new Error(`Failed to update connection ${params.id}`);
    }

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'UPDATE',
        entityType: 'user_connection',
        entityId: params.id,
        payload: { ...updated }
      });
    }

    dataEventHub.emit('connections:changed', {
      profileId: updated.requesterProfileId,
      connectionId: updated.id
    });

    return updated;
  }

  async removeConnection(id: string): Promise<void> {
    const existing = await this.getConnectionById(id);
    if (!existing) return;

    await this.db.run(`DELETE FROM user_connections WHERE id = ?`, [id]);

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'DELETE',
        entityType: 'user_connection',
        entityId: id,
        payload: { id, requesterProfileId: existing.requesterProfileId }
      });
    }

    dataEventHub.emit('connections:changed', {
      profileId: existing.requesterProfileId,
      connectionId: id
    });
  }
}
