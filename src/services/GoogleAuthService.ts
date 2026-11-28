/**
 * KhataCircle — Google Authentication Service
 * Manages OAuth credentials, session restoration, token refreshes, and seamless offline-to-cloud promotion.
 */

import { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseClient } from './SupabaseClient';
import { ProfileRepository } from '../repositories/ProfileRepository';
import { MigrationService } from './MigrationService';
import { SecureStorageService } from './SecureStorageService';
import { LocalProfile } from '../types/index';

const STORAGE_KEY_AUTH_SESSION = 'kc_cloud_auth_session';

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  userId: string;
  email: string;
  displayName: string;
  avatarUrl?: string;
}

export class GoogleAuthService {
  private client: SupabaseClient | null = null;

  constructor(
    private profileRepo: ProfileRepository,
    private migrationService: MigrationService,
    private secureStorage: SecureStorageService,
    customClient?: SupabaseClient
  ) {
    this.client = customClient || getSupabaseClient();
  }

  /**
   * Signs in with Google credentials or OAuth token.
   * If existing offline data is present, automatically migrates local data.
   */
  async signInWithGoogle(params: {
    idToken?: string;
    email: string;
    userId: string;
    displayName: string;
    avatarUrl?: string;
    accessToken?: string;
    refreshToken?: string;
  }): Promise<{ profile: LocalProfile; isFirstCloudSync: boolean }> {
    const existingProfile = await this.profileRepo.getProfile();

    // Persist session tokens securely
    if (params.accessToken) {
      await this.secureStorage.set(
        STORAGE_KEY_AUTH_SESSION,
        JSON.stringify({
          accessToken: params.accessToken,
          refreshToken: params.refreshToken || '',
          userId: params.userId,
          email: params.email,
          displayName: params.displayName,
          avatarUrl: params.avatarUrl
        })
      );
    }

    let isFirstCloudSync = false;

    if (existingProfile && existingProfile.authMode === 'offline') {
      // Offline profile exists -> promote and migrate local data seamlessly
      await this.migrationService.linkGoogleAndMigrateData({
        googleEmail: params.email,
        cloudUserId: params.userId,
        displayName: params.displayName
      });
      isFirstCloudSync = true;
    } else if (!existingProfile) {
      // First launch directly with Google -> create profile as google authenticated
      await this.profileRepo.createOfflineProfile(params.displayName);
      const created = await this.profileRepo.getProfile();
      if (created) {
        await this.profileRepo.linkGoogleAccount({
          profileId: created.id,
          googleEmail: params.email,
          cloudUserId: params.userId,
          displayName: params.displayName
        });
      }
      isFirstCloudSync = true;
    }

    const finalProfile = await this.profileRepo.getProfile();
    if (!finalProfile) {
      throw new Error('Failed to resolve profile after Google sign in');
    }

    return { profile: finalProfile, isFirstCloudSync };
  }

  /**
   * Restores existing cloud session from secure storage.
   */
  async restoreSession(): Promise<AuthSession | null> {
    const stored = await this.secureStorage.get(STORAGE_KEY_AUTH_SESSION);
    if (!stored) {
      return null;
    }
    try {
      const session = JSON.parse(stored) as AuthSession;
      return session;
    } catch {
      await this.secureStorage.remove(STORAGE_KEY_AUTH_SESSION);
      return null;
    }
  }

  /**
   * Signs out: clears cloud tokens but preserves local database integrity.
   */
  async signOut(): Promise<void> {
    await this.secureStorage.remove(STORAGE_KEY_AUTH_SESSION);
    if (this.client) {
      try {
        await this.client.auth.signOut();
      } catch (err) {
        console.warn('Supabase remote sign out failed (continuing local sign out):', err);
      }
    }
  }
}

