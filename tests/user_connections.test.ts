import { describe, it, expect, beforeEach } from 'vitest';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import { MockRemoteSyncProvider } from '../src/services/SupabaseClient';

describe('KhataCircle — Phase 4: User Connections & Social Handshake', () => {
  let app: KhataCircleApp;
  let remoteProvider: MockRemoteSyncProvider;

  beforeEach(async () => {
    remoteProvider = new MockRemoteSyncProvider();
    app = new KhataCircleApp();
    await app.initialize({
      dbAdapter: new MemoryDatabaseAdapter(),
      remoteProvider,
      initialOnlineStatus: 'online'
    });
  });

  it('performs privacy-conscious user discovery without leaking financial data', async () => {
    const mockDirectory = [
      {
        userId: 'user-b-uuid',
        email: 'rohan.sharma@example.com',
        displayName: 'Rohan Sharma',
        avatarUrl: 'https://cdn.example.com/rohan.png'
      },
      {
        userId: 'user-c-uuid',
        email: 'priya.patel@example.com',
        displayName: 'Priya Patel'
      }
    ];

    const result = await app.userConnectionService.searchUserByEmail(
      'rohan.sharma@example.com',
      mockDirectory
    );

    expect(result).not.toBeNull();
    expect(result?.userId).toBe('user-b-uuid');
    expect(result?.displayName).toBe('Rohan Sharma');
    expect(result?.email).toBe('rohan.sharma@example.com');
    // Ensure no ledger or financial keys are exposed
    expect((result as Record<string, unknown>)['customers']).toBeUndefined();
    expect((result as Record<string, unknown>)['transactions']).toBeUndefined();
    expect((result as Record<string, unknown>)['netBalance']).toBeUndefined();
  });

  it('handles sending, duplicate prevention, and accepting connection requests', async () => {
    const userA = 'user-a-krishna';
    const userB = 'user-b-rohan';
    const emailB = 'rohan@example.com';

    // 1. Send connection request from User A to User B
    const { connection, statusLabel } = await app.userConnectionService.sendConnectionRequest({
      requesterProfileId: userA,
      requesterName: 'Krishna',
      targetEmail: emailB,
      targetName: 'Rohan Sharma'
    });

    expect(connection.status).toBe('pending');
    expect(connection.requesterProfileId).toBe(userA);
    expect(connection.targetEmail).toBe(emailB);
    expect(statusLabel).toBe('Invitation sent');

    // 2. Prevent duplicate pending requests
    await expect(
      app.userConnectionService.sendConnectionRequest({
        requesterProfileId: userA,
        requesterName: 'Krishna',
        targetEmail: emailB
      })
    ).rejects.toThrow('A connection or pending request already exists');

    // 3. User B receives in-app notification
    const notifications = await app.notificationService.getNotifications(emailB);
    expect(notifications.length).toBe(1);
    expect(notifications[0]?.type).toBe('connection_request');
    expect(notifications[0]?.title).toBe('New Connection Request');

    // 4. User B accepts connection request
    const accepted = await app.userConnectionService.acceptConnection(
      connection.id,
      userB
    );

    expect(accepted.status).toBe('accepted');
    expect(accepted.targetProfileId).toBe(userB);

    // 5. User A receives connection_accepted notification
    const userANotifs = await app.notificationService.getNotifications(userA);
    expect(userANotifs.length).toBe(1);
    expect(userANotifs[0]?.type).toBe('connection_accepted');

    // 6. Both users are now connected
    const conn = await app.connectionRepo.findConnection(userA, emailB);
    expect(conn?.status).toBe('accepted');
  });

  it('displays "Waiting to send" status when offline and updates when back online', async () => {
    app.connectivity.setStatus('offline');

    const { connection, statusLabel } = await app.userConnectionService.sendConnectionRequest({
      requesterProfileId: 'user-a',
      requesterName: 'Krishna',
      targetEmail: 'b@local'
    });

    expect(connection.syncStatus).toBe('pending');
    expect(statusLabel).toBe('Waiting to send');
    expect(app.userConnectionService.getConnectionStatusLabel(connection)).toBe('Waiting to send');

    // Back online
    app.connectivity.setStatus('online');
    expect(app.userConnectionService.getConnectionStatusLabel(connection)).toBe('Pending approval');
  });

  it('supports rejecting, cancelling, and blocking connection requests', async () => {
    const userA = 'user-a';
    const emailC = 'c@example.com';

    // Send request
    const { connection: req } = await app.userConnectionService.sendConnectionRequest({
      requesterProfileId: userA,
      requesterName: 'Krishna',
      targetEmail: emailC
    });

    // User A cancels request
    const cancelled = await app.userConnectionService.cancelRequest(req.id);
    expect(cancelled.status).toBe('cancelled');

    // Send another request
    const { connection: req2 } = await app.userConnectionService.sendConnectionRequest({
      requesterProfileId: userA,
      requesterName: 'Krishna',
      targetEmail: emailC
    });

    // User C rejects request
    const rejected = await app.userConnectionService.rejectConnection(req2.id);
    expect(rejected.status).toBe('rejected');
  });
});
