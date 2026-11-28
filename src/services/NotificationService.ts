/**
 * KhataCircle — In-App Notification Service
 * Stores and dispatches financial & collaboration events to users.
 */

import { DatabaseAdapter } from '../database/DatabaseAdapter';
import { AppNotification, NotificationType } from '../types/index';
import { generateUUID } from '../utils/crypto';
import { dataEventHub } from '../core/DataEventHub';

export interface RemotePushNotificationDispatcher {
  dispatchPushNotification(notification: AppNotification): Promise<void>;
}

export class NotificationService {
  private remotePushDispatcher?: RemotePushNotificationDispatcher;

  constructor(private db: DatabaseAdapter, remotePushDispatcher?: RemotePushNotificationDispatcher) {
    this.remotePushDispatcher = remotePushDispatcher;
  }

  setRemotePushDispatcher(dispatcher: RemotePushNotificationDispatcher): void {
    this.remotePushDispatcher = dispatcher;
  }

  async createNotification(params: {
    userId: string;
    type: NotificationType;
    title: string;
    message: string;
    data?: Record<string, unknown>;
  }): Promise<AppNotification> {
    const notification: AppNotification = {
      id: generateUUID(),
      userId: params.userId,
      type: params.type,
      title: params.title,
      message: params.message,
      data: params.data ? JSON.stringify(params.data) : undefined,
      isRead: false,
      createdAt: new Date().toISOString()
    };

    await this.db.run(
      `INSERT INTO notifications (id, user_id, type, title, message, data, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        notification.id,
        notification.userId,
        notification.type,
        notification.title,
        notification.message,
        notification.data || null,
        0,
        notification.createdAt
      ]
    );

    if (this.remotePushDispatcher) {
      this.remotePushDispatcher.dispatchPushNotification(notification).catch((err) => {
        console.warn('Remote push notification dispatch deferred:', err);
      });
    }

    dataEventHub.emit('notifications:changed', { userId: notification.userId });

    return notification;
  }

  async getNotifications(userId: string, unreadOnly = false): Promise<AppNotification[]> {
    let sql = `SELECT * FROM notifications WHERE user_id = ?`;
    const params: unknown[] = [userId];

    if (unreadOnly) {
      sql += ` AND is_read = 0`;
    }
    sql += ` ORDER BY created_at DESC LIMIT 50`;

    const rows = await this.db.all<{
      id: string;
      user_id: string;
      type: NotificationType;
      title: string;
      message: string;
      data?: string;
      is_read: number;
      created_at: string;
    }>(sql, params);

    return rows.map(r => ({
      id: r.id,
      userId: r.user_id,
      type: r.type,
      title: r.title,
      message: r.message,
      data: r.data,
      isRead: r.is_read === 1,
      createdAt: r.created_at
    }));
  }

  async markAsRead(notificationId: string): Promise<void> {
    await this.db.run(`UPDATE notifications SET is_read = 1 WHERE id = ?`, [notificationId]);
    dataEventHub.emit('notifications:changed', {});
  }

  async markAllAsRead(userId: string): Promise<void> {
    await this.db.run(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`, [userId]);
    dataEventHub.emit('notifications:changed', { userId });
  }
}

