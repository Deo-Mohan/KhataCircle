/**
 * KhataCircle — Supabase Client Foundation & Remote Provider
 * Uses public anon key with strict PostgreSQL Row-Level Security (RLS).
 * Service-role keys are strictly forbidden on the mobile client.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';

export interface RemoteSyncProvider {
  uploadRecord(entityType: string, payload: Record<string, unknown>): Promise<{ success: boolean; error?: string }>;
  uploadAttachment(path: string, fileData: Blob | Uint8Array, mimeType: string): Promise<{ remoteUrl?: string; error?: string }>;
  fetchRemoteChanges(entityType: string, sinceTimestamp: string): Promise<Record<string, unknown>[]>;
}

export class MockRemoteSyncProvider implements RemoteSyncProvider {
  public uploadedRecords: Array<{ entityType: string; payload: Record<string, unknown> }> = [];
  public uploadedAttachments: Array<{ path: string; mimeType: string }> = [];
  public remoteDatabase: Map<string, Record<string, unknown>[]> = new Map();
  public shouldSimulateFailure = false;
  public failureMessage = 'Simulated network timeout';

  async uploadRecord(entityType: string, payload: Record<string, unknown>): Promise<{ success: boolean; error?: string }> {
    if (this.shouldSimulateFailure) {
      return { success: false, error: this.failureMessage };
    }
    // Idempotent upsert simulation by stable id
    const existingIdx = this.uploadedRecords.findIndex(r => r.entityType === entityType && r.payload['id'] === payload['id']);
    if (existingIdx >= 0) {
      this.uploadedRecords[existingIdx] = { entityType, payload };
    } else {
      this.uploadedRecords.push({ entityType, payload });
    }

    // Also mirror to remoteDatabase for multi-user sync / pull simulations
    const records = this.remoteDatabase.get(entityType) || [];
    const rIdx = records.findIndex(r => r['id'] === payload['id']);
    const recordPayload = {
      ...payload,
      updated_at: payload['updated_at'] || payload['updatedAt'] || new Date().toISOString()
    };
    if (rIdx >= 0) {
      records[rIdx] = recordPayload;
    } else {
      records.push(recordPayload);
    }
    this.remoteDatabase.set(entityType, records);

    return { success: true };
  }

  async uploadAttachment(path: string, _fileData: Blob | Uint8Array, mimeType: string): Promise<{ remoteUrl?: string; error?: string }> {
    if (this.shouldSimulateFailure) {
      return { error: this.failureMessage };
    }
    this.uploadedAttachments.push({ path, mimeType });
    return { remoteUrl: `https://mock.supabase.co/storage/v1/object/public/receipts/${path}` };
  }

  async fetchRemoteChanges(entityType: string, sinceTimestamp?: string): Promise<Record<string, unknown>[]> {
    if (this.shouldSimulateFailure) {
      throw new Error(this.failureMessage);
    }
    const records = this.remoteDatabase.get(entityType) || [];
    if (!sinceTimestamp || sinceTimestamp.startsWith('1970')) {
      return [...records];
    }
    return records.filter(r => {
      const up = (r['updated_at'] || r['updatedAt']) as string;
      return up && up >= sinceTimestamp;
    });
  }

  simulateIncomingRemoteRecord(entityType: string, record: Record<string, unknown>): void {
    const records = this.remoteDatabase.get(entityType) || [];
    const rIdx = records.findIndex(r => r['id'] === record['id']);
    const recordPayload = {
      ...record,
      updated_at: record['updated_at'] || record['updatedAt'] || new Date().toISOString()
    };
    if (rIdx >= 0) {
      records[rIdx] = recordPayload;
    } else {
      records.push(recordPayload);
    }
    this.remoteDatabase.set(entityType, records);
  }
}

let supabaseInstance: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL || process.env['SUPABASE_URL'];
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || process.env['SUPABASE_ANON_KEY'];

  if (!url || !anonKey) {
    return null;
  }

  if (!supabaseInstance) {
    supabaseInstance = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      }
    });
  }

  return supabaseInstance;
}

const ENTITY_TABLE_MAP: Record<string, string> = {
  profile: 'profiles',
  customer: 'customers',
  personal_transaction: 'personal_transactions',
  transaction: 'personal_transactions',
  group: 'groups',
  group_member: 'group_members',
  expense_cycle: 'expense_cycles',
  expense: 'expenses',
  expense_participant: 'expense_participants',
  attachment: 'attachments',
  user_connection: 'user_connections',
  group_invitation: 'group_invitations',
  notification: 'notifications',
  circle_join_token: 'circle_join_tokens',
  circle_join_request: 'circle_join_requests',
};

function toSnakeKey(key: string): string {
  return key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`);
}

function normalizeRecordForPostgres(payload: Record<string, unknown>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (k === 'idempotency_key' || v === undefined) continue;
    row[toSnakeKey(k)] = v;
  }
  return row;
}

/**
 * Live Supabase RemoteSyncProvider using @supabase/supabase-js REST & Storage APIs.
 */
export class SupabaseRemoteSyncProvider implements RemoteSyncProvider {
  constructor(private client: SupabaseClient) {}

  private resolveTable(entityType: string): string {
    return ENTITY_TABLE_MAP[entityType] || entityType;
  }

  async uploadRecord(
    entityType: string,
    payload: Record<string, unknown>
  ): Promise<{ success: boolean; error?: string }> {
    const table = this.resolveTable(entityType);
    const row = normalizeRecordForPostgres(payload);
    if (!row['updated_at']) {
      row['updated_at'] = new Date().toISOString();
    }

    const { error } = await this.client.from(table).upsert(row, { onConflict: 'id' });
    if (error) {
      return { success: false, error: error.message };
    }
    return { success: true };
  }

  async uploadAttachment(
    path: string,
    fileData: Blob | Uint8Array,
    mimeType: string
  ): Promise<{ remoteUrl?: string; error?: string }> {
    const { error } = await this.client.storage.from('receipts').upload(path, fileData, {
      contentType: mimeType,
      upsert: true,
    });
    if (error) {
      return { error: error.message };
    }
    const { data } = this.client.storage.from('receipts').getPublicUrl(path);
    return { remoteUrl: data.publicUrl };
  }

  async fetchRemoteChanges(
    entityType: string,
    sinceTimestamp?: string
  ): Promise<Record<string, unknown>[]> {
    const table = this.resolveTable(entityType);
    let query = this.client.from(table).select('*');
    if (sinceTimestamp && !sinceTimestamp.startsWith('1970')) {
      query = query.gte('updated_at', sinceTimestamp);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(error.message);
    }
    return (data as Record<string, unknown>[]) || [];
  }
}

/**
 * Returns a live SupabaseRemoteSyncProvider when EXPO_PUBLIC_SUPABASE_URL &
 * EXPO_PUBLIC_SUPABASE_ANON_KEY are configured; otherwise falls back to MockRemoteSyncProvider.
 */
export function createRemoteSyncProvider(): RemoteSyncProvider {
  const client = getSupabaseClient();
  if (client) {
    return new SupabaseRemoteSyncProvider(client);
  }
  return new MockRemoteSyncProvider();
}

