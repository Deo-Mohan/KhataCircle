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
  const url = process.env['EXPO_PUBLIC_SUPABASE_URL'] || process.env['SUPABASE_URL'];
  const anonKey = process.env['EXPO_PUBLIC_SUPABASE_ANON_KEY'] || process.env['SUPABASE_ANON_KEY'];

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

