/**
 * KhataCircle — Local Identity & Profile Repository
 * Manages local installation identity:
 * 1. Permanent internal UUID (id)
 * 2. Stable human-readable identifier (shortId, e.g. KC-7F4A9C2D)
 * 3. Editable Name / Business Name (changing name NEVER modifies User ID)
 * 4. Profile type (PERSONAL | BUSINESS)
 * 5. Device installation identifier (deviceId)
 */

import { DatabaseAdapter } from '../database/DatabaseAdapter';
import { LocalProfile, AuthMode, ProfileType } from '../types/index';
import { generateUUID, generateShortUserId } from '../utils/crypto';
import { SyncQueueRepository } from './SyncQueueRepository';
import { validateUpiId } from '../utils/upi';

export class ProfileRepository {
  constructor(
    private db: DatabaseAdapter,
    private syncQueue?: SyncQueueRepository
  ) {}

  async getProfile(): Promise<LocalProfile | null> {
    const row = await this.db.get<{
      id: string;
      short_id?: string;
      profile_type?: ProfileType;
      device_id?: string;
      auth_mode: AuthMode;
      display_name: string;
      google_email?: string;
      cloud_user_id?: string;
      avatar_url?: string;
      upi_id?: string;
      currency?: string;
      currency_symbol?: string;
      is_cloud_synced: number;
      last_synced_at?: string;
      created_at: string;
      updated_at: string;
    }>(`SELECT * FROM local_profiles LIMIT 1`);

    if (!row) return null;

    const shortId = row.short_id || generateShortUserId(row.id);

    // If short_id was missing in database, persist backfilled shortId
    if (!row.short_id) {
      try {
        await this.db.run(
          `UPDATE local_profiles SET short_id = ? WHERE id = ?`,
          [shortId, row.id]
        );
      } catch {
        // Ignored
      }
    }

    return {
      id: row.id,
      shortId,
      profileType: row.profile_type || 'PERSONAL',
      deviceId: row.device_id || row.id,
      authMode: row.auth_mode || 'offline',
      displayName: row.display_name,
      googleEmail: row.google_email,
      cloudUserId: row.cloud_user_id,
      avatarUrl: row.avatar_url,
      upiId: row.upi_id,
      currency: row.currency || 'INR',
      currencySymbol: row.currency_symbol || '₹',
      settlementEngine: (['classic', 'advance', 'pool', 'exact', 'direct'].includes((row as any).settlement_engine)
        ? (row as any).settlement_engine
        : 'classic'),
      defaultSplitMethod:
        (row as any).default_split_method === 'custom' || (row as any).default_split_method === 'percentage'
          ? (row as any).default_split_method
          : 'equal',
      isCloudSynced: row.is_cloud_synced === 1,
      lastSyncedAt: row.last_synced_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  /**
   * Create local KhataCircle identity once on first launch
   * Generates permanent User ID and readable KC-XXXXXXX identifier
   */
  async createLocalIdentity(data: {
    displayName: string;
    profileType?: ProfileType;
    deviceId?: string;
  }): Promise<LocalProfile> {
    const now = new Date().toISOString();
    const userId = generateUUID();
    const shortId = generateShortUserId(userId);
    const deviceId = data.deviceId || generateUUID();
    const profileType: ProfileType = data.profileType || 'PERSONAL';

    const profile: LocalProfile = {
      id: userId,
      shortId,
      profileType,
      deviceId,
      authMode: 'offline',
      displayName: data.displayName.trim(),
      currency: 'INR',
      currencySymbol: '₹',
      settlementEngine: 'classic',
      defaultSplitMethod: 'equal',
      isCloudSynced: false,
      createdAt: now,
      updatedAt: now
    };

    await this.db.run(
      `INSERT INTO local_profiles (id, short_id, profile_type, device_id, auth_mode, display_name, currency, currency_symbol, is_cloud_synced, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        profile.id,
        profile.shortId,
        profile.profileType,
        profile.deviceId,
        profile.authMode,
        profile.displayName,
        'INR',
        '₹',
        0,
        profile.createdAt,
        profile.updatedAt
      ]
    );

    return profile;
  }

  /**
   * Backward-compatible creator for tests and legacy callers
   */
  async createOfflineProfile(displayName = 'My Khata'): Promise<LocalProfile> {
    return this.createLocalIdentity({ displayName });
  }

  /**
   * Update Profile Details (Name, Business Type, UPI ID)
   * Important: id and shortId are permanent and NEVER changed
   * Strictly validates and normalizes UPI ID (strips all spaces, verifies banking format)
   */
  async updateProfile(updates: Partial<LocalProfile> & { id: string }): Promise<LocalProfile> {
    const now = new Date().toISOString();

    let finalUpi: string | null | undefined = undefined;
    if (updates.upiId !== undefined) {
      if (updates.upiId && updates.upiId.trim()) {
        const val = validateUpiId(updates.upiId);
        if (!val.isValid) {
          throw new Error(val.error || 'Invalid UPI ID format');
        }
        finalUpi = val.sanitizedUpiId;
      } else {
        finalUpi = null;
      }
    }

    if (updates.upiId !== undefined) {
      await this.db.run(
        `UPDATE local_profiles
         SET display_name = COALESCE(?, display_name),
             profile_type = COALESCE(?, profile_type),
             upi_id = ?,
             updated_at = ?
         WHERE id = ?`,
        [
          updates.displayName?.trim() || null,
          updates.profileType || null,
          finalUpi,
          now,
          updates.id
        ]
      );
    } else {
      await this.db.run(
        `UPDATE local_profiles
         SET display_name = COALESCE(?, display_name),
             profile_type = COALESCE(?, profile_type),
             updated_at = ?
         WHERE id = ?`,
        [
          updates.displayName?.trim() || null,
          updates.profileType || null,
          now,
          updates.id
        ]
      );
    }

    if (updates.settlementEngine !== undefined) {
      await this.db.run(
        `UPDATE local_profiles SET settlement_engine = ?, updated_at = ? WHERE id = ?`,
        [updates.settlementEngine, now, updates.id]
      );
    }

    if (updates.defaultSplitMethod !== undefined) {
      await this.db.run(
        `UPDATE local_profiles SET default_split_method = ?, updated_at = ? WHERE id = ?`,
        [updates.defaultSplitMethod, now, updates.id]
      );
    }

    if (updates.currency !== undefined) {
      await this.db.run(
        `UPDATE local_profiles SET currency = ?, currency_symbol = ?, updated_at = ? WHERE id = ?`,
        [updates.currency, updates.currencySymbol || '₹', now, updates.id]
      );
    }

    if (updates.avatarUrl !== undefined) {
      await this.db.run(
        `UPDATE local_profiles SET avatar_url = ?, updated_at = ? WHERE id = ?`,
        [updates.avatarUrl?.trim() || null, now, updates.id]
      );
    }

    const updated = await this.getProfile();
    if (!updated) {
      throw new Error('Profile not found');
    }

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'UPDATE',
        entityType: 'local_profile',
        entityId: updated.id,
        payload: { ...updated }
      });
    }

    return updated;
  }

  async linkGoogleAccount(params: {
    profileId: string;
    googleEmail: string;
    cloudUserId: string;
    displayName?: string;
  }): Promise<LocalProfile> {
    const now = new Date().toISOString();

    await this.db.run(
      `UPDATE local_profiles 
       SET auth_mode = 'google', google_email = ?, cloud_user_id = ?, display_name = COALESCE(?, display_name), is_cloud_synced = 1, updated_at = ?
       WHERE id = ?`,
      [params.googleEmail, params.cloudUserId, params.displayName || null, now, params.profileId]
    );

    const updated = await this.getProfile();
    if (!updated) {
      throw new Error('Profile not found after linking Google account');
    }

    // Queue profile update for cloud sync
    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'UPDATE',
        entityType: 'local_profile',
        entityId: updated.id,
        payload: { ...updated }
      });
    }

    return updated;
  }
}
