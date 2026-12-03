/**
 * KhataCircle — Customer Repository (Personal Khata)
 * Local-First read/write with automatic sync queue registration.
 */

import { DatabaseAdapter } from '../database/DatabaseAdapter';
import { Customer } from '../types/index';
import { generateUUID } from '../utils/crypto';
import { SyncQueueRepository } from './SyncQueueRepository';
import { dataEventHub } from '../core/DataEventHub';

export class CustomerRepository {
  constructor(
    private db: DatabaseAdapter,
    private syncQueue?: SyncQueueRepository
  ) {}

  async createCustomer(data: {
    ownerProfileId: string;
    name: string;
    phoneNumber?: string;
    email?: string;
    notes?: string;
    defaultShopName?: string;
    avatarUrl?: string;
    initialBalance?: number;
  }): Promise<Customer> {
    const now = new Date().toISOString();
    const customer: Customer = {
      id: generateUUID(),
      ownerProfileId: data.ownerProfileId,
      name: data.name.trim(),
      phoneNumber: data.phoneNumber?.trim(),
      email: data.email?.trim(),
      notes: data.notes?.trim(),
      defaultShopName: data.defaultShopName?.trim(),
      avatarUrl: data.avatarUrl?.trim() || undefined,
      currentNetBalance: data.initialBalance ?? 0,
      isArchived: false,
      version: 1,
      syncStatus: 'pending',
      createdAt: now,
      updatedAt: now
    };

    await this.db.run(
      `INSERT INTO customers (id, owner_profile_id, name, phone_number, default_shop_name, avatar_url, current_net_balance, version, sync_status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        customer.id,
        customer.ownerProfileId,
        customer.name,
        customer.phoneNumber || null,
        customer.defaultShopName || null,
        customer.avatarUrl || null,
        customer.currentNetBalance,
        customer.version,
        customer.syncStatus,
        customer.createdAt,
        customer.updatedAt
      ]
    );

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'CREATE',
        entityType: 'customer',
        entityId: customer.id,
        payload: { ...customer },
        version: customer.version
      });
    }

    dataEventHub.emit('customers:changed', {
      customerId: customer.id,
      ownerProfileId: customer.ownerProfileId
    });

    return customer;
  }

  async getCustomers(ownerProfileId: string): Promise<Customer[]> {
    const rows = await this.db.all<{
      id: string;
      owner_profile_id: string;
      name: string;
      phone_number?: string;
      default_shop_name?: string;
      avatar_url?: string;
      notes?: string;
      current_net_balance: number;
      last_transaction_at?: string;
      is_pinned?: number;
      pinned_at?: string;
      version: number;
      sync_status: string;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT * FROM customers WHERE owner_profile_id = ? ORDER BY is_pinned DESC, pinned_at DESC, name ASC`,
      [ownerProfileId]
    );

    return rows.map(r => ({
      id: r.id,
      ownerProfileId: r.owner_profile_id,
      name: r.name,
      phoneNumber: r.phone_number,
      defaultShopName: r.default_shop_name,
      avatarUrl: r.avatar_url,
      notes: r.notes,
      currentNetBalance: r.current_net_balance,
      lastTransactionAt: r.last_transaction_at,
      isPinned: r.is_pinned === 1,
      pinnedAt: r.pinned_at,
      version: r.version,
      syncStatus: r.sync_status as Customer['syncStatus'],
      createdAt: r.created_at,
      updatedAt: r.updated_at
    }));
  }

  async getCustomerById(id: string): Promise<Customer | null> {
    const r = await this.db.get<{
      id: string;
      owner_profile_id: string;
      name: string;
      phone_number?: string;
      default_shop_name?: string;
      avatar_url?: string;
      notes?: string;
      current_net_balance: number;
      last_transaction_at?: string;
      is_pinned?: number;
      pinned_at?: string;
      version: number;
      sync_status: string;
      created_at: string;
      updated_at: string;
    }>(`SELECT * FROM customers WHERE id = ?`, [id]);

    if (!r) return null;

    return {
      id: r.id,
      ownerProfileId: r.owner_profile_id,
      name: r.name,
      phoneNumber: r.phone_number,
      defaultShopName: r.default_shop_name,
      avatarUrl: r.avatar_url,
      notes: r.notes,
      currentNetBalance: r.current_net_balance,
      lastTransactionAt: r.last_transaction_at,
      isPinned: r.is_pinned === 1,
      pinnedAt: r.pinned_at,
      version: r.version,
      syncStatus: r.sync_status as Customer['syncStatus'],
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  }

  async updateCustomer(id: string, updates: {
    name?: string;
    phoneNumber?: string;
    defaultShopName?: string;
    notes?: string;
    avatarUrl?: string;
  }): Promise<Customer> {
    const customer = await this.getCustomerById(id);
    if (!customer) throw new Error(`Customer ${id} not found`);

    const newVersion = customer.version + 1;
    const now = new Date().toISOString();

    const updatedName = updates.name !== undefined ? updates.name.trim() : customer.name;
    const updatedPhone = updates.phoneNumber !== undefined ? updates.phoneNumber.trim() : customer.phoneNumber;
    const updatedShop = updates.defaultShopName !== undefined ? updates.defaultShopName.trim() : customer.defaultShopName;
    const updatedNotes = updates.notes !== undefined ? updates.notes.trim() : customer.notes;
    const updatedAvatarUrl = updates.avatarUrl !== undefined ? (updates.avatarUrl.trim() || undefined) : customer.avatarUrl;

    await this.db.run(
      `UPDATE customers 
       SET name = ?, phone_number = ?, default_shop_name = ?, notes = ?, avatar_url = ?, version = ?, updated_at = ?, sync_status = 'pending'
       WHERE id = ?`,
      [updatedName, updatedPhone || null, updatedShop || null, updatedNotes || null, updatedAvatarUrl || null, newVersion, now, id]
    );

    const updated = await this.getCustomerById(id);
    if (!updated) throw new Error(`Customer ${id} update failed`);

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'UPDATE',
        entityType: 'customer',
        entityId: id,
        payload: { ...updated },
        version: newVersion
      });
    }

    dataEventHub.emit('customers:changed', {
      customerId: id,
      ownerProfileId: updated.ownerProfileId
    });

    return updated;
  }

  async deleteCustomer(id: string): Promise<void> {
    const customer = await this.getCustomerById(id);
    if (!customer) return;

    await this.db.run(`DELETE FROM customers WHERE id = ?`, [id]);

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'DELETE',
        entityType: 'customer',
        entityId: id,
        payload: { id },
        version: customer.version + 1
      });
    }

    dataEventHub.emit('customers:changed', {
      customerId: id,
      ownerProfileId: customer.ownerProfileId
    });
  }

  /**
   * Toggle pin status for a customer (limit: max 3 pinned customers)
   */
  async togglePinCustomer(id: string): Promise<boolean> {
    const customer = await this.getCustomerById(id);
    if (!customer) throw new Error(`Customer ${id} not found`);

    if (!customer.isPinned) {
      // Check current pinned count (limit 3!)
      const pinned = await this.db.all<{ id: string }>(
        `SELECT id FROM customers WHERE owner_profile_id = ? AND is_pinned = 1`,
        [customer.ownerProfileId]
      );
      if (pinned.length >= 3) {
        throw new Error('Maximum 3 customers can be pinned');
      }

      const now = new Date().toISOString();
      await this.db.run(
        `UPDATE customers SET is_pinned = 1, pinned_at = ?, updated_at = ? WHERE id = ?`,
        [now, now, id]
      );
    } else {
      const now = new Date().toISOString();
      await this.db.run(
        `UPDATE customers SET is_pinned = 0, pinned_at = NULL, updated_at = ? WHERE id = ?`,
        [now, id]
      );
    }

    dataEventHub.emit('customers:changed', {
      customerId: id,
      ownerProfileId: customer.ownerProfileId
    });
    return !customer.isPinned;
  }

  async searchCustomers(ownerProfileId: string, query: string): Promise<Customer[]> {
    const all = await this.getCustomers(ownerProfileId);
    const q = query.toLowerCase().trim();
    if (!q) return all;

    return all.filter(c =>
      c.name.toLowerCase().includes(q) ||
      (c.phoneNumber && c.phoneNumber.includes(q)) ||
      (c.defaultShopName && c.defaultShopName.toLowerCase().includes(q))
    );
  }

  async updateBalanceAndActivity(customerId: string, balanceDelta: number, transactionDate: string): Promise<void> {
    const customer = await this.getCustomerById(customerId);
    if (!customer) throw new Error(`Customer ${customerId} not found`);

    const newBalance = customer.currentNetBalance + balanceDelta;
    const newVersion = customer.version + 1;
    const now = new Date().toISOString();

    await this.db.run(
      `UPDATE customers 
       SET current_net_balance = ?, last_transaction_at = ?, version = ?, updated_at = ?, sync_status = 'pending'
       WHERE id = ?`,
      [newBalance, transactionDate, newVersion, now, customerId]
    );

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'UPDATE',
        entityType: 'customer',
        entityId: customerId,
        payload: {
          id: customerId,
          currentNetBalance: newBalance,
          lastTransactionAt: transactionDate,
          version: newVersion,
          updatedAt: now
        },
        version: newVersion
      });
    }

    dataEventHub.emit('customers:changed', {
      customerId,
      ownerProfileId: customer.ownerProfileId
    });
  }
}
