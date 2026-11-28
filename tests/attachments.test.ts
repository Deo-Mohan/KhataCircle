import { describe, it, expect, beforeEach } from 'vitest';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import { MockRemoteSyncProvider } from '../src/services/SupabaseClient';

describe('KhataCircle — Offline Receipts & Attachment Pipeline', () => {
  let app: KhataCircleApp;
  let remoteProvider: MockRemoteSyncProvider;

  beforeEach(async () => {
    remoteProvider = new MockRemoteSyncProvider();
    app = new KhataCircleApp();
    await app.initialize({
      dbAdapter: new MemoryDatabaseAdapter(),
      remoteProvider,
      initialOnlineStatus: 'offline'
    });
  });

  it('saves local receipt attachment offline without blocking transaction saving', async () => {
    const profile = await app.profileRepo.createOfflineProfile();
    const customer = await app.customerRepo.createCustomer({
      ownerProfileId: profile.id,
      name: 'Indiranagar Dhaba'
    });

    // 1. Create Transaction
    const tx = await app.transactionRepo.createTransaction({
      customerId: customer.id,
      type: 'gave',
      amount: 1450,
      note: 'Dinner with receipt'
    });

    // 2. Attach local bill image while completely offline
    const attachment = await app.attachmentRepo.saveAttachment({
      parentEntityType: 'personal_transaction',
      parentEntityId: tx.id,
      localUri: 'file:///data/user/0/com.khatacircle/cache/receipt_123.jpg',
      fileSize: 145200,
      mimeType: 'image/jpeg'
    });

    expect(attachment.id).toBeDefined();
    expect(attachment.uploadStatus).toBe('pending');
    expect(attachment.localUri).toBe('file:///data/user/0/com.khatacircle/cache/receipt_123.jpg');

    // 3. Verify attachment retrieved locally
    const savedAttachments = await app.attachmentRepo.getAttachmentsForEntity(tx.id);
    expect(savedAttachments.length).toBe(1);
    expect(savedAttachments[0]?.localUri).toBe(attachment.localUri);

    // 4. Later when online, background sync uploads attachment
    app.connectivity.setStatus('online');
    const syncRes = await app.syncEngine.syncPending();
    expect(syncRes.processedCount).toBeGreaterThanOrEqual(2); // tx + attachment
  });
});

