/**
 * KhataCircle — Transaction Repository
 * Records "Maine Diye" (Gave) and "Maine Liye" (Got) personal ledger entries.
 * Maintains immutable event history and updates customer balances within a transaction.
 */

import { DatabaseAdapter } from '../database/DatabaseAdapter';
import { PersonalTransaction, TransactionEdit, TransactionType } from '../types/index';
import { generateUUID } from '../utils/crypto';
import { CustomerRepository } from './CustomerRepository';
import { SyncQueueRepository } from './SyncQueueRepository';
import { PersonalBalanceEngine } from '../services/PersonalBalanceEngine';
import { dataEventHub } from '../core/DataEventHub';

export class TransactionRepository {
  constructor(
    private db: DatabaseAdapter,
    private customerRepo: CustomerRepository,
    private syncQueue?: SyncQueueRepository
  ) {}

  async createTransaction(data: {
    customerId: string;
    type: TransactionType;
    amount: number;
    currency?: string;
    transactionDate?: string;
    note?: string;
    shopBusinessName?: string;
    locationAddress?: string;
    locationLat?: number;
    locationLng?: number;
    attachmentId?: string;
  }): Promise<PersonalTransaction> {
    if (data.amount <= 0) {
      throw new Error('Transaction amount must be strictly greater than zero');
    }

    const now = new Date().toISOString();
    const txDate = data.transactionDate || now;
    const tx: PersonalTransaction = {
      id: generateUUID(),
      customerId: data.customerId,
      type: data.type,
      amount: data.amount,
      currency: data.currency || 'INR',
      transactionDate: txDate,
      note: data.note,
      shopBusinessName: data.shopBusinessName,
      locationAddress: data.locationAddress,
      locationLat: data.locationLat,
      locationLng: data.locationLng,
      attachmentId: data.attachmentId,
      version: 1,
      syncStatus: 'pending',
      createdAt: now,
      updatedAt: now
    };

    const balanceDelta = PersonalBalanceEngine.getTransactionDelta(data.type, data.amount);

    await this.db.transaction(async (adapter) => {
      // 1. Insert transaction
      await adapter.run(
        `INSERT INTO personal_transactions (id, customer_id, type, amount, transaction_date, note, shop_business_name, location_address, location_lat, location_lng, version, sync_status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          tx.id,
          tx.customerId,
          tx.type,
          tx.amount,
          tx.transactionDate,
          tx.note || null,
          tx.shopBusinessName || null,
          tx.locationAddress || null,
          tx.locationLat || null,
          tx.locationLng || null,
          tx.version,
          tx.syncStatus,
          tx.createdAt,
          tx.updatedAt
        ]
      );

      // 2. Update customer balance and last transaction timestamp
      await this.customerRepo.updateBalanceAndActivity(tx.customerId, balanceDelta, tx.transactionDate);
    });

    // 3. Register in background sync queue
    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'CREATE',
        entityType: 'personal_transaction',
        entityId: tx.id,
        payload: { ...tx },
        version: tx.version
      });
    }

    // 4. Notify reactive UI subscribers immediately
    dataEventHub.emit('transactions:changed', { customerId: tx.customerId, transactionId: tx.id });
    dataEventHub.emit('customers:changed', { customerId: tx.customerId });

    return tx;
  }

  async getTransactionsByCustomer(customerId: string): Promise<PersonalTransaction[]> {
    const rows = await this.db.all<{
      id: string;
      customer_id: string;
      type: TransactionType;
      amount: number;
      transaction_date: string;
      note?: string;
      shop_business_name?: string;
      location_address?: string;
      location_lat?: number;
      location_lng?: number;
      is_edited?: number;
      is_calculated?: number;
      calculated_at?: string;
      is_deleted?: number;
      deleted_at?: string;
      deleted_by?: string;
      deletion_reason?: string;
      version: number;
      sync_status: string;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT * FROM personal_transactions WHERE customer_id = ? AND (is_deleted IS NULL OR is_deleted = 0) ORDER BY transaction_date DESC, created_at DESC`,
      [customerId]
    );

    const transactions = rows.map(r => ({
      id: r.id,
      customerId: r.customer_id,
      type: r.type,
      amount: r.amount,
      currency: 'INR',
      transactionDate: r.transaction_date,
      note: r.note,
      shopBusinessName: r.shop_business_name,
      locationAddress: r.location_address,
      locationLat: r.location_lat,
      locationLng: r.location_lng,
      isEdited: r.is_edited === 1,
      isCalculated: r.is_calculated === 1,
      calculatedAt: r.calculated_at,
      isDeleted: r.is_deleted === 1,
      deletedAt: r.deleted_at,
      deletedBy: r.deleted_by,
      deletionReason: r.deletion_reason,
      version: r.version,
      syncStatus: r.sync_status as PersonalTransaction['syncStatus'],
      createdAt: r.created_at,
      updatedAt: r.updated_at
    }));

    return transactions.sort((a, b) => {
      const dateDiff = new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime();
      if (dateDiff !== 0) return dateDiff;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
  }

  /**
   * Customer Recycle Bin: retrieve soft-deleted transactions
   */
  async getDeletedTransactionsByCustomer(customerId: string): Promise<PersonalTransaction[]> {
    const rows = await this.db.all<{
      id: string;
      customer_id: string;
      type: TransactionType;
      amount: number;
      transaction_date: string;
      note?: string;
      shop_business_name?: string;
      location_address?: string;
      location_lat?: number;
      location_lng?: number;
      is_edited?: number;
      is_calculated?: number;
      calculated_at?: string;
      is_deleted?: number;
      deleted_at?: string;
      deleted_by?: string;
      deletion_reason?: string;
      version: number;
      sync_status: string;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT * FROM personal_transactions WHERE customer_id = ? AND is_deleted = 1 ORDER BY deleted_at DESC`,
      [customerId]
    );

    return rows.map(r => ({
      id: r.id,
      customerId: r.customer_id,
      type: r.type,
      amount: r.amount,
      currency: 'INR',
      transactionDate: r.transaction_date,
      note: r.note,
      shopBusinessName: r.shop_business_name,
      locationAddress: r.location_address,
      locationLat: r.location_lat,
      locationLng: r.location_lng,
      isDeleted: true,
      deletedAt: r.deleted_at,
      deletedBy: r.deleted_by,
      deletionReason: r.deletion_reason,
      version: r.version,
      syncStatus: r.sync_status as PersonalTransaction['syncStatus'],
      createdAt: r.created_at,
      updatedAt: r.updated_at
    }));
  }

  async getTransactionById(id: string): Promise<PersonalTransaction | null> {
    const r = await this.db.get<{
      id: string;
      customer_id: string;
      type: TransactionType;
      amount: number;
      transaction_date: string;
      note?: string;
      shop_business_name?: string;
      location_address?: string;
      location_lat?: number;
      location_lng?: number;
      is_edited?: number;
      is_calculated?: number;
      calculated_at?: string;
      is_deleted?: number;
      deleted_at?: string;
      deleted_by?: string;
      deletion_reason?: string;
      version: number;
      sync_status: string;
      created_at: string;
      updated_at: string;
    }>(`SELECT * FROM personal_transactions WHERE id = ?`, [id]);

    if (!r) return null;

    return {
      id: r.id,
      customerId: r.customer_id,
      type: r.type,
      amount: r.amount,
      currency: 'INR',
      transactionDate: r.transaction_date,
      note: r.note,
      shopBusinessName: r.shop_business_name,
      locationAddress: r.location_address,
      locationLat: r.location_lat,
      locationLng: r.location_lng,
      isEdited: r.is_edited === 1,
      isCalculated: r.is_calculated === 1,
      calculatedAt: r.calculated_at,
      isDeleted: r.is_deleted === 1,
      deletedAt: r.deleted_at,
      deletedBy: r.deleted_by,
      deletionReason: r.deletion_reason,
      version: r.version,
      syncStatus: r.sync_status as PersonalTransaction['syncStatus'],
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  }

  async updateTransaction(id: string, updates: {
    amount?: number;
    type?: TransactionType;
    transactionDate?: string;
    note?: string;
    shopBusinessName?: string;
  }): Promise<PersonalTransaction> {
    const existing = await this.getTransactionById(id);
    if (!existing) throw new Error(`Transaction ${id} not found`);

    if (updates.amount !== undefined && updates.amount <= 0) {
      throw new Error('Transaction amount must be strictly greater than zero');
    }

    const newAmount = updates.amount !== undefined ? updates.amount : existing.amount;
    const newType = updates.type !== undefined ? updates.type : existing.type;
    const newDate = updates.transactionDate !== undefined ? updates.transactionDate : existing.transactionDate;
    const newNote = updates.note !== undefined ? updates.note : existing.note;
    const newShop = updates.shopBusinessName !== undefined ? updates.shopBusinessName : existing.shopBusinessName;

    // Calculate net delta adjustment:
    // Subtract old delta, add new delta
    const oldDelta = PersonalBalanceEngine.getTransactionDelta(existing.type, existing.amount);
    const newDelta = PersonalBalanceEngine.getTransactionDelta(newType, newAmount);
    const balanceAdjustment = newDelta - oldDelta;

    const newVersion = existing.version + 1;
    const now = new Date().toISOString();

    const hasChanged = 
      (updates.amount !== undefined && updates.amount !== existing.amount) ||
      (updates.type !== undefined && updates.type !== existing.type) ||
      (updates.transactionDate !== undefined && updates.transactionDate !== existing.transactionDate) ||
      (updates.note !== undefined && updates.note !== existing.note);

    const isEditedValue = (hasChanged || existing.isEdited) ? 1 : 0;

    await this.db.transaction(async (adapter) => {
      if (hasChanged) {
        const editId = generateUUID();
        await adapter.run(
          `INSERT INTO transaction_edits (id, transaction_id, previous_amount, previous_type, previous_date, previous_note, edited_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            editId,
            existing.id,
            existing.amount,
            existing.type,
            existing.transactionDate,
            existing.note || null,
            now,
            now
          ]
        );
      }

      await adapter.run(
        `UPDATE personal_transactions 
         SET amount = ?, type = ?, transaction_date = ?, note = ?, shop_business_name = ?, is_edited = ?, version = ?, updated_at = ?, sync_status = 'pending'
         WHERE id = ?`,
        [newAmount, newType, newDate, newNote || null, newShop || null, isEditedValue, newVersion, now, id]
      );

      if (balanceAdjustment !== 0) {
        await this.customerRepo.updateBalanceAndActivity(existing.customerId, balanceAdjustment, newDate);
      }
    });

    const updated = await this.getTransactionById(id);
    if (!updated) throw new Error(`Failed to update transaction ${id}`);

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'UPDATE',
        entityType: 'personal_transaction',
        entityId: id,
        payload: { ...updated },
        version: newVersion
      });
    }

    dataEventHub.emit('transactions:changed', { customerId: existing.customerId, transactionId: id });
    dataEventHub.emit('customers:changed', { customerId: existing.customerId });

    return updated;
  }

  /**
   * Toggle 'Calculated Till This Transaction' milestone flag
   */
  async toggleCalculatedCheckpoint(id: string): Promise<PersonalTransaction> {
    const tx = await this.getTransactionById(id);
    if (!tx) throw new Error('Transaction not found');

    const newCalculated = !tx.isCalculated;
    const now = new Date().toISOString();
    const calculatedAt = newCalculated ? now : null;
    const newVersion = (tx.version || 1) + 1;

    await this.db.run(
      `UPDATE personal_transactions 
       SET is_calculated = ?, calculated_at = ?, version = ?, updated_at = ?, sync_status = 'pending'
       WHERE id = ?`,
      [newCalculated ? 1 : 0, calculatedAt, newVersion, now, id]
    );

    dataEventHub.emit('transactions:changed', { customerId: tx.customerId, transactionId: id });
    const updated = await this.getTransactionById(id);
    if (!updated) throw new Error('Failed to retrieve updated transaction');
    return updated;
  }

  /**
   * Soft Delete Transaction: Moves to Customer Recycle Bin and reverses customer balance impact immediately.
   */
  async softDeleteTransaction(id: string, deletedBy?: string, reason?: string): Promise<PersonalTransaction> {
    const existing = await this.getTransactionById(id);
    if (!existing) throw new Error(`Transaction ${id} not found`);
    if (existing.isDeleted) return existing;

    const reverseDelta = -PersonalBalanceEngine.getTransactionDelta(existing.type, existing.amount);
    const now = new Date().toISOString();
    const newVersion = existing.version + 1;

    await this.db.transaction(async (adapter) => {
      await adapter.run(
        `UPDATE personal_transactions 
         SET is_deleted = 1, deleted_at = ?, deleted_by = ?, deletion_reason = ?, version = ?, updated_at = ?, sync_status = 'pending'
         WHERE id = ?`,
        [now, deletedBy || 'user', reason || null, newVersion, now, id]
      );
      await this.customerRepo.updateBalanceAndActivity(existing.customerId, reverseDelta, now);
    });

    const updated = await this.getTransactionById(id);
    if (!updated) throw new Error(`Failed to soft-delete transaction ${id}`);

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'UPDATE',
        entityType: 'personal_transaction',
        entityId: id,
        payload: { ...updated },
        version: newVersion
      });
    }

    dataEventHub.emit('transactions:changed', { customerId: existing.customerId, transactionId: id });
    dataEventHub.emit('customers:changed', { customerId: existing.customerId });

    return updated;
  }

  /**
   * Restore Transaction: Restores from Customer Recycle Bin and reapplies customer balance impact immediately.
   */
  async restoreTransaction(id: string): Promise<PersonalTransaction> {
    const existing = await this.getTransactionById(id);
    if (!existing) throw new Error(`Transaction ${id} not found`);
    if (!existing.isDeleted) return existing;

    const restoreDelta = PersonalBalanceEngine.getTransactionDelta(existing.type, existing.amount);
    const now = new Date().toISOString();
    const newVersion = existing.version + 1;

    await this.db.transaction(async (adapter) => {
      await adapter.run(
        `UPDATE personal_transactions 
         SET is_deleted = 0, deleted_at = NULL, deleted_by = NULL, deletion_reason = NULL, version = ?, updated_at = ?, sync_status = 'pending'
         WHERE id = ?`,
        [newVersion, now, id]
      );
      await this.customerRepo.updateBalanceAndActivity(existing.customerId, restoreDelta, now);
    });

    const updated = await this.getTransactionById(id);
    if (!updated) throw new Error(`Failed to restore transaction ${id}`);

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'UPDATE',
        entityType: 'personal_transaction',
        entityId: id,
        payload: { ...updated },
        version: newVersion
      });
    }

    dataEventHub.emit('transactions:changed', { customerId: existing.customerId, transactionId: id });
    dataEventHub.emit('customers:changed', { customerId: existing.customerId });

    return updated;
  }

  /**
   * Permanent Delete: Completely removes from Recycle Bin
   */
  async deleteTransaction(id: string): Promise<void> {
    const existing = await this.getTransactionById(id);
    if (!existing) return;

    // Only adjust balance if not already soft-deleted
    const needsBalanceReverse = !existing.isDeleted;
    const reverseDelta = needsBalanceReverse
      ? -PersonalBalanceEngine.getTransactionDelta(existing.type, existing.amount)
      : 0;
    const now = new Date().toISOString();

    await this.db.transaction(async (adapter) => {
      await adapter.run(`DELETE FROM personal_transactions WHERE id = ?`, [id]);
      if (needsBalanceReverse) {
        await this.customerRepo.updateBalanceAndActivity(existing.customerId, reverseDelta, now);
      }
    });

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'DELETE',
        entityType: 'personal_transaction',
        entityId: id,
        payload: { id, customerId: existing.customerId },
        version: existing.version + 1
      });
    }

    dataEventHub.emit('transactions:changed', { customerId: existing.customerId, transactionId: id });
    dataEventHub.emit('customers:changed', { customerId: existing.customerId });
  }

  /**
   * Empty Customer Recycle Bin: Permanently deletes all soft-deleted transactions for a customer
   */
  async emptyCustomerRecycleBin(customerId: string): Promise<number> {
    const deletedTxs = await this.getDeletedTransactionsByCustomer(customerId);
    if (deletedTxs.length === 0) return 0;

    await this.db.run(
      `DELETE FROM personal_transactions WHERE customer_id = ? AND is_deleted = 1`,
      [customerId]
    );

    if (this.syncQueue) {
      for (const tx of deletedTxs) {
        await this.syncQueue.enqueue({
          operationType: 'DELETE',
          entityType: 'personal_transaction',
          entityId: tx.id,
          payload: { id: tx.id, customerId },
          version: tx.version + 1
        });
      }
    }

    dataEventHub.emit('transactions:changed', { customerId });
    dataEventHub.emit('customers:changed', { customerId });

    return deletedTxs.length;
  }

  /**
   * Retrieves previous edits for an edited transaction (up to limit, defaults to 2)
   */
  async getTransactionEdits(transactionId: string, limit = 2): Promise<TransactionEdit[]> {
    const rows = await this.db.all<{
      id: string;
      transaction_id: string;
      previous_amount: number;
      previous_type: TransactionType;
      previous_date: string;
      previous_note?: string;
      edited_at: string;
      created_at: string;
    }>(
      `SELECT * FROM transaction_edits WHERE transaction_id = ? ORDER BY edited_at DESC LIMIT ?`,
      [transactionId, limit]
    );

    const mapped = rows.map(r => ({
      id: r.id,
      transactionId: r.transaction_id,
      previousAmount: r.previous_amount,
      previousType: r.previous_type,
      previousDate: r.previous_date,
      previousNote: r.previous_note,
      editedAt: r.edited_at,
      createdAt: r.created_at
    }));

    mapped.sort((a, b) => new Date(b.editedAt).getTime() - new Date(a.editedAt).getTime());
    return mapped.slice(0, limit);
  }
}
