/**
 * KhataCircle — User Connection & Discovery Service
 * Privacy-preserving user search, connection requests, and handshake workflows.
 */

import { ConnectionRepository } from '../repositories/ConnectionRepository';
import { UserConnection } from '../types/index';
import { ConnectivityService } from './ConnectivityService';
import { NotificationService } from './NotificationService';

export interface PublicUserDiscoveryResult {
  userId: string;
  email: string;
  displayName: string;
  avatarUrl?: string;
}

export class UserConnectionService {
  constructor(
    private connectionRepo: ConnectionRepository,
    private connectivity: ConnectivityService,
    private notificationService?: NotificationService
  ) {}

  /**
   * Privacy-conscious discovery:
   * Returns only public non-sensitive identifying data for a specific email.
   * Never leaks private transactions or balances.
   */
  async searchUserByEmail(email: string, mockDirectory?: PublicUserDiscoveryResult[]): Promise<PublicUserDiscoveryResult | null> {
    const cleanEmail = email.toLowerCase().trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return null;
    }

    if (mockDirectory) {
      const found = mockDirectory.find(u => u.email.toLowerCase() === cleanEmail);
      if (found) {
        return {
          userId: found.userId,
          email: found.email,
          displayName: found.displayName,
          avatarUrl: found.avatarUrl
        };
      }
    }

    // Default privacy-safe stub when offline or query is executed
    return {
      userId: `user_${cleanEmail.replace(/[^a-z0-9]/g, '')}`,
      email: cleanEmail,
      displayName: cleanEmail.split('@')[0] || 'KhataCircle User'
    };
  }

  /**
   * Sends a connection request to User B.
   */
  async sendConnectionRequest(params: {
    requesterProfileId: string;
    requesterName: string;
    targetEmail: string;
    targetName?: string;
    targetAvatarUrl?: string;
    originDeviceId?: string;
  }): Promise<{ connection: UserConnection; statusLabel: string }> {
    const connection = await this.connectionRepo.createConnectionRequest({
      requesterProfileId: params.requesterProfileId,
      targetEmail: params.targetEmail,
      targetName: params.targetName,
      targetAvatarUrl: params.targetAvatarUrl,
      originDeviceId: params.originDeviceId
    });

    // Notify target user if notification service is bound
    if (this.notificationService) {
      await this.notificationService.createNotification({
        userId: params.targetEmail,
        type: 'connection_request',
        title: 'New Connection Request',
        message: `${params.requesterName} wants to connect with you on KhataCircle`,
        data: { connectionId: connection.id, requesterEmail: params.requesterProfileId }
      });
    }

    const statusLabel = this.connectivity.isOffline()
      ? 'Waiting to send'
      : 'Invitation sent';

    return { connection, statusLabel };
  }

  /**
   * Accepts an incoming connection request.
   */
  async acceptConnection(connectionId: string, currentUserId: string): Promise<UserConnection> {
    const updated = await this.connectionRepo.updateConnectionStatus({
      id: connectionId,
      status: 'accepted',
      targetProfileId: currentUserId
    });

    if (this.notificationService) {
      await this.notificationService.createNotification({
        userId: updated.requesterProfileId,
        type: 'connection_accepted',
        title: 'Connection Accepted',
        message: `You and ${updated.targetName || updated.targetEmail} are now connected`,
        data: { connectionId: updated.id }
      });
    }

    return updated;
  }

  /**
   * Rejects an incoming connection request.
   */
  async rejectConnection(connectionId: string): Promise<UserConnection> {
    return this.connectionRepo.updateConnectionStatus({
      id: connectionId,
      status: 'rejected'
    });
  }

  /**
   * Cancels a pending outgoing request.
   */
  async cancelRequest(connectionId: string): Promise<UserConnection> {
    return this.connectionRepo.updateConnectionStatus({
      id: connectionId,
      status: 'cancelled'
    });
  }

  /**
   * Blocks a user.
   */
  async blockUser(connectionId: string): Promise<UserConnection> {
    return this.connectionRepo.updateConnectionStatus({
      id: connectionId,
      status: 'blocked'
    });
  }

  /**
   * Human-readable connection status indicator.
   */
  getConnectionStatusLabel(conn: UserConnection): string {
    if (conn.status === 'accepted') {
      return 'Connected';
    }
    if (conn.status === 'pending') {
      return conn.syncStatus === 'pending' && this.connectivity.isOffline()
        ? 'Waiting to send'
        : 'Pending approval';
    }
    if (conn.status === 'rejected') {
      return 'Declined';
    }
    if (conn.status === 'blocked') {
      return 'Blocked';
    }
    return 'Cancelled';
  }
}
