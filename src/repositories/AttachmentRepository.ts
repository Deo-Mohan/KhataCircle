/**
 * KhataCircle — Attachment Repository (Offline Receipt Storage)
 * Saves local photo receipts and decouples image capture from network uploads.
 */

import { DatabaseAdapter } from '../database/DatabaseAdapter';
import { Attachment, SyncStatus } from '../types/index';
import { generateUUID } from '../utils/crypto';
import { SyncQueueRepository } from './SyncQueueRepository';

export class AttachmentRepository {
  constructor(
    private db: DatabaseAdapter,
    private syncQueue?: SyncQueueRepository
  ) {}

  async saveAttachment(data: {
    parentEntityType: Attachment['parentEntityType'];
    parentEntityId: string;
    localUri: string;
    mimeType?: string;
    fileSize?: number;
  }): Promise<Attachment> {
    const now = new Date().toISOString();
    const attachment: Attachment = {
      id: generateUUID(),
      parentEntityType: data.parentEntityType,
      parentEntityId: data.parentEntityId,
      localUri: data.localUri,
      mimeType: data.mimeType || 'image/jpeg',
      fileSize: data.fileSize || 0,
      uploadStatus: 'pending',
      createdAt: now,
      updatedAt: now
    };

    await this.db.run(
      `INSERT INTO attachments (id, parent_entity_type, parent_entity_id, local_uri, mime_type, file_size, upload_status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        attachment.id,
        attachment.parentEntityType,
        attachment.parentEntityId,
        attachment.localUri,
        attachment.mimeType,
        attachment.fileSize,
        attachment.uploadStatus,
        attachment.createdAt,
        attachment.updatedAt
      ]
    );

    // Queue for background storage upload (without blocking UI transaction save)
    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'CREATE',
        entityType: 'attachment',
        entityId: attachment.id,
        payload: { ...attachment }
      });
    }

    return attachment;
  }

  async getAttachmentsForEntity(parentEntityId: string): Promise<Attachment[]> {
    const rows = await this.db.all<{
      id: string;
      parent_entity_type: Attachment['parentEntityType'];
      parent_entity_id: string;
      local_uri: string;
      remote_url?: string;
      mime_type: string;
      file_size: number;
      upload_status: SyncStatus;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT * FROM attachments WHERE parent_entity_id = ? ORDER BY created_at ASC`,
      [parentEntityId]
    );

    return rows.map(r => ({
      id: r.id,
      parentEntityType: r.parent_entity_type,
      parentEntityId: r.parent_entity_id,
      localUri: r.local_uri,
      remoteUrl: r.remote_url,
      mimeType: r.mime_type,
      fileSize: r.file_size,
      uploadStatus: r.upload_status,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    }));
  }

  async markUploaded(id: string, remoteUrl: string): Promise<void> {
    const now = new Date().toISOString();
    await this.db.run(
      `UPDATE attachments SET upload_status = 'synced', remote_url = ?, updated_at = ? WHERE id = ?`,
      [remoteUrl, now, id]
    );
  }

  async deleteAttachment(id: string): Promise<void> {
    await this.db.run(`DELETE FROM attachments WHERE id = ?`, [id]);
  }
}

