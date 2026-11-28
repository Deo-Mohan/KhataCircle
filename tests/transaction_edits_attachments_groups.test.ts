import { describe, it, expect, beforeEach } from 'vitest';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import { MockRemoteSyncProvider } from '../src/services/SupabaseClient';

describe('KhataCircle — Transaction Edits, Attachments & Custom Group Members', () => {
  let app: KhataCircleApp;
  let remoteProvider: MockRemoteSyncProvider;

  beforeEach(async () => {
    remoteProvider = new MockRemoteSyncProvider();
    app = new KhataCircleApp();
    await app.initialize({
      dbAdapter: new MemoryDatabaseAdapter(),
      remoteProvider,
      initialOnlineStatus: 'offline',
    });
  });

  describe('1. Transaction Creation with Custom Date, Note & Attachments', () => {
    it('creates a transaction with specific date, note and attaches up to 2 images and 1 PDF', async () => {
      const profile = await app.profileRepo.createOfflineProfile();
      const customer = await app.customerRepo.createCustomer({
        ownerProfileId: profile.id,
        name: 'Sharma General Store',
      });

      const customDate = new Date('2026-11-20T10:30:00.000Z').toISOString();
      const tx = await app.transactionRepo.createTransaction({
        customerId: customer.id,
        type: 'gave',
        amount: 500,
        transactionDate: customDate,
        note: 'Purchased rice and spices',
      });

      expect(tx.id).toBeDefined();
      expect(tx.amount).toBe(500);
      expect(tx.transactionDate).toBe(customDate);
      expect(tx.note).toBe('Purchased rice and spices');
      expect(tx.isEdited).toBeFalsy();

      // Attach 2 images
      const img1 = await app.attachmentRepo.saveAttachment({
        parentEntityType: 'personal_transaction',
        parentEntityId: tx.id,
        localUri: 'file:///data/cache/bill_page_1.jpg',
        mimeType: 'image/jpeg',
        fileSize: 102400,
      });

      const img2 = await app.attachmentRepo.saveAttachment({
        parentEntityType: 'personal_transaction',
        parentEntityId: tx.id,
        localUri: 'file:///data/cache/bill_page_2.jpg',
        mimeType: 'image/jpeg',
        fileSize: 115000,
      });

      // Attach 1 PDF
      const pdf = await app.attachmentRepo.saveAttachment({
        parentEntityType: 'personal_transaction',
        parentEntityId: tx.id,
        localUri: 'file:///data/cache/tax_invoice.pdf',
        mimeType: 'application/pdf',
        fileSize: 245000,
      });

      const attachments = await app.attachmentRepo.getAttachmentsForEntity(tx.id);
      expect(attachments.length).toBe(3);

      const images = attachments.filter((a) => a.mimeType.startsWith('image/'));
      const pdfs = attachments.filter((a) => a.mimeType === 'application/pdf');

      expect(images.length).toBe(2);
      expect(pdfs.length).toBe(1);
      expect(images[0]?.id).toBe(img1.id);
      expect(images[1]?.id).toBe(img2.id);
      expect(pdfs[0]?.id).toBe(pdf.id);
    });
  });

  describe('2. Editing Transaction: Changing Date & Recording Previous 2 Edits', () => {
    it('tracks changes to date, amount, and note, marking isEdited and storing last 2 edits', async () => {
      const profile = await app.profileRepo.createOfflineProfile();
      const customer = await app.customerRepo.createCustomer({
        ownerProfileId: profile.id,
        name: 'Priya Hardware',
      });

      const initialDate = new Date('2026-11-20T10:00:00.000Z').toISOString();
      const tx = await app.transactionRepo.createTransaction({
        customerId: customer.id,
        type: 'gave',
        amount: 1000,
        transactionDate: initialDate,
        note: 'First installment',
      });

      expect(tx.isEdited).toBeFalsy();

      // Edit #1: Change date and amount
      await new Promise((r) => setTimeout(r, 20));
      const editedDate1 = new Date('2026-11-21T14:00:00.000Z').toISOString();
      const updated1 = await app.transactionRepo.updateTransaction(tx.id, {
        amount: 1200,
        transactionDate: editedDate1,
        note: 'First installment revised',
      });

      expect(updated1.isEdited).toBe(true);
      expect(updated1.amount).toBe(1200);
      expect(updated1.transactionDate).toBe(editedDate1);

      // Verify edit history after 1st edit
      const editsAfter1 = await app.transactionRepo.getTransactionEdits(tx.id, 2);
      expect(editsAfter1.length).toBe(1);
      expect(editsAfter1[0]?.previousAmount).toBe(1000);
      expect(editsAfter1[0]?.previousDate).toBe(initialDate);
      expect(editsAfter1[0]?.previousNote).toBe('First installment');

      // Edit #2: Change date again and change note
      await new Promise((r) => setTimeout(r, 20));
      const editedDate2 = new Date('2026-11-22T16:30:00.000Z').toISOString();
      const updated2 = await app.transactionRepo.updateTransaction(tx.id, {
        amount: 1500,
        transactionDate: editedDate2,
        note: 'Final negotiated amount',
      });

      expect(updated2.isEdited).toBe(true);
      expect(updated2.amount).toBe(1500);
      expect(updated2.transactionDate).toBe(editedDate2);

      // Verify edit history after 2nd edit
      const editsAfter2 = await app.transactionRepo.getTransactionEdits(tx.id, 2);
      expect(editsAfter2.length).toBe(2);
      // Most recent previous edit (edit #2)
      expect(editsAfter2[0]?.previousAmount).toBe(1200);
      expect(editsAfter2[0]?.previousDate).toBe(editedDate1);
      expect(editsAfter2[0]?.previousNote).toBe('First installment revised');
      // Older previous edit (edit #1)
      expect(editsAfter2[1]?.previousAmount).toBe(1000);
      expect(editsAfter2[1]?.previousDate).toBe(initialDate);

      // Edit #3: A third edit occurs, but getTransactionEdits(tx.id, 2) returns ONLY the previous 2 edits
      await new Promise((r) => setTimeout(r, 20));
      const editedDate3 = new Date('2026-11-23T11:00:00.000Z').toISOString();
      await app.transactionRepo.updateTransaction(tx.id, {
        amount: 1800,
        transactionDate: editedDate3,
      });

      const editsAfter3 = await app.transactionRepo.getTransactionEdits(tx.id, 2);
      expect(editsAfter3.length).toBe(2);
      // Most recent edit was from updated2 (amount 1500)
      expect(editsAfter3[0]?.previousAmount).toBe(1500);
      expect(editsAfter3[0]?.previousDate).toBe(editedDate2);
      // Second most recent was from updated1 (amount 1200)
      expect(editsAfter3[1]?.previousAmount).toBe(1200);
      expect(editsAfter3[1]?.previousDate).toBe(editedDate1);
    });
  });

  describe('3. Group Creation with Custom Member Names & Adding Transactions', () => {
    it('creates a circle, adds custom member names on its own for personal tracking, and records shared expenses', async () => {
      const profile = await app.profileRepo.createOfflineProfile();

      // User creates a group titled "Goa Roadtrip 2026"
      const { group, initialCycle } = await app.groupRepo.createGroup({
        title: 'Goa Roadtrip 2026',
        category: 'trip',
        creatorProfileId: profile.id,
        creatorEmail: `${profile.id}@offline.khatacircle.local`,
        creatorDisplayName: profile.displayName || 'Owner',
      });

      expect(group.id).toBeDefined();

      // User writes member names on their own without needing external accounts
      const memberNames = ['Rahul Sharma', 'Priya Verma', 'Amit Kumar'];
      const createdMembers = [];

      for (const name of memberNames) {
        const clean = name.trim();
        const slug = clean.toLowerCase().replace(/[^a-z0-9]/g, '_');
        const email = `${slug}_test@circle.local`;
        const m = await app.groupRepo.addMember({
          groupId: group.id,
          displayName: clean,
          userEmail: email,
          status: 'accepted',
          role: 'member',
        });
        createdMembers.push(m);
      }

      // Check all members in group
      const allMembers = await app.groupRepo.getMembers(group.id, 'accepted');
      expect(allMembers.length).toBe(4); // Owner + 3 custom named members
      expect(allMembers.map((m) => m.displayName)).toEqual(
        expect.arrayContaining(['Rahul Sharma', 'Priya Verma', 'Amit Kumar'])
      );

      // Now add a group transaction split equally among all 4 members
      const rahul = createdMembers.find((m) => m.displayName === 'Rahul Sharma')!;
      const expenseDate = new Date('2026-11-25T20:00:00.000Z').toISOString();

      const participantsWithShares = allMembers.map((m) => ({
        profileId: m.userId || m.profileId || m.userEmail,
        allocatedShare: 300, // ₹1200 / 4
        isManualOverride: false,
      }));

      const { expense: exp } = await app.expenseRepo.createExpense({
        cycleId: initialCycle.id,
        payerProfileId: rahul.userId || rahul.profileId || rahul.userEmail,
        totalAmount: 1200,
        description: 'Beach Resort Dinner & Drinks',
        expenseDate,
        splitType: 'equal',
        participantsWithShares,
      });

      expect(exp.id).toBeDefined();
      expect(exp.totalAmount).toBe(1200);
      expect(exp.expenseDate).toBe(expenseDate);

      // Verify cycle total spending updated
      const updatedCycle = await app.groupRepo.getActiveCycle(group.id);
      expect(updatedCycle?.totalSpending).toBe(1200);

      // Verify active join token exists so user can connect other persons later
      const token = await app.groupRepo.getActiveJoinToken(group.id);
      expect(token).toBeDefined();
      expect(token?.tokenCode).toBeDefined();
    });

    it('parses comma-separated custom member names and correctly partitions custom vs live members', async () => {
      const profile = await app.profileRepo.createOfflineProfile();

      const { group } = await app.groupRepo.createGroup({
        title: 'Flat 301 Expenses',
        category: 'flatmates',
        creatorProfileId: profile.id,
        creatorEmail: `${profile.id}@offline.khatacircle.local`,
        creatorDisplayName: 'Flat Owner',
      });

      // User enters comma-separated input: "Amit, Sneha, Rohan, Vikram "
      const rawInput = 'Amit, Sneha, Rohan, Vikram, , Amit';
      const parsedNames = rawInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      // De-duplicate
      const uniqueNames = Array.from(new Set(parsedNames));
      expect(uniqueNames).toEqual(['Amit', 'Sneha', 'Rohan', 'Vikram']);

      for (const name of uniqueNames) {
        const safeSlug = name.toLowerCase().replace(/[^a-z0-9]/g, '_');
        const email = `${safeSlug}_custom@circle.local`;
        await app.groupRepo.addMember({
          groupId: group.id,
          displayName: name,
          userEmail: email,
          status: 'accepted',
          role: 'member',
        });
      }

      // Add a live member who joined via QR/Join Code
      await app.groupRepo.addMember({
        groupId: group.id,
        displayName: 'Live Friend',
        userEmail: 'live.friend@gmail.com',
        userId: 'usr_live_98765',
        status: 'accepted',
        role: 'member',
      });

      const allMembers = await app.groupRepo.getMembers(group.id, 'accepted');
      expect(allMembers.length).toBe(6); // 1 owner + 4 custom + 1 live

      // Member partition helper logic matching GroupMembersScreen
      const isCustomMember = (m: any) => {
        if (m.role === 'owner') return false;
        return m.userEmail.endsWith('@circle.local') || (!m.userId && m.userEmail.includes('@offline'));
      };

      const liveMembers = allMembers.filter((m) => !isCustomMember(m));
      const customMembers = allMembers.filter((m) => isCustomMember(m));

      expect(liveMembers.length).toBe(2); // Owner + Live Friend
      expect(customMembers.length).toBe(4); // Amit, Sneha, Rohan, Vikram

      expect(liveMembers.map((m) => m.displayName)).toEqual(['Flat Owner', 'Live Friend']);
      expect(customMembers.map((m) => m.displayName)).toEqual(['Amit', 'Sneha', 'Rohan', 'Vikram']);
    });
  });
});
