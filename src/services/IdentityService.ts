/**
 * KhataCircle — User & Device Identity Service
 * Resolves and maintains the tripartite identity model:
 * 1. deviceId: Stable physical device installation identifier.
 * 2. localProfileId: SQLite-backed local profile ID.
 * 3. cloudUserId: Authenticated Supabase cloud user ID.
 */

import { SecureStorageService } from './SecureStorageService';
import { ProfileRepository } from '../repositories/ProfileRepository';
import { UserIdentityContext, AuthMode } from '../types/index';
import { generateUUID } from '../utils/crypto';

const STORAGE_KEY_DEVICE_ID = 'kc_device_unique_id';

export class IdentityService {
  private cachedDeviceId: string | null = null;

  constructor(
    private secureStorage: SecureStorageService,
    private profileRepo: ProfileRepository
  ) {}

  /**
   * Retrieves or initializes the stable physical device identifier.
   */
  async getDeviceId(): Promise<string> {
    if (this.cachedDeviceId) {
      return this.cachedDeviceId;
    }

    let deviceId = await this.secureStorage.get(STORAGE_KEY_DEVICE_ID);
    if (!deviceId) {
      deviceId = generateUUID();
      await this.secureStorage.set(STORAGE_KEY_DEVICE_ID, deviceId);
    }

    this.cachedDeviceId = deviceId;
    return deviceId;
  }

  /**
   * Resolves the current execution identity context.
   */
  async getCurrentIdentity(): Promise<UserIdentityContext | null> {
    const deviceId = await this.getDeviceId();
    const profile = await this.profileRepo.getProfile();

    if (!profile) {
      return null;
    }

    return {
      deviceId,
      localProfileId: profile.id,
      cloudUserId: profile.cloudUserId,
      email: profile.googleEmail,
      displayName: profile.displayName,
      authMode: profile.authMode as AuthMode
    };
  }

  /**
   * Returns whether the current user is signed in to a cloud account.
   */
  async isCloudAuthenticated(): Promise<boolean> {
    const identity = await this.getCurrentIdentity();
    return Boolean(identity && identity.authMode === 'google' && identity.cloudUserId);
  }
}

