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
   * Launches Supabase Google OAuth flow (Web / redirect-based).
   */
  async signInWithGoogleOAuth(redirectTo?: string): Promise<{ started: boolean; error?: string }> {
    const client = this.client || getSupabaseClient();
    if (!client) {
      return { started: false, error: 'Supabase is not configured.' };
    }
    const resolvedRedirect =
      redirectTo || (typeof window !== 'undefined' ? window.location.origin : undefined);
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: resolvedRedirect ? { redirectTo: resolvedRedirect } : undefined,
    });
    if (error) {
      return { started: false, error: error.message };
    }
    return { started: true };
  }

  /**
   * Restores an active Supabase OAuth session (e.g., after Google redirect) and links local profile.
   */
  async syncAuthSessionFromSupabase(): Promise<{ profile: LocalProfile; isFirstCloudSync: boolean } | null> {
    const client = this.client || getSupabaseClient();
    if (!client) return null;
    const { data } = await client.auth.getSession();
    const session = data?.session;
    if (!session?.user?.email) return null;

    const meta = (session.user.user_metadata || {}) as Record<string, unknown>;
    const displayName =
      (meta['full_name'] as string) ||
      (meta['name'] as string) ||
      (meta['display_name'] as string) ||
      session.user.email.split('@')[0] ||
      'KhataCircle User';

    return this.signInWithGoogle({
      email: session.user.email,
      userId: session.user.id,
      displayName,
      avatarUrl: meta['avatar_url'] as string | undefined,
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
    });
  }

  /**
   * Signs in an existing user with Email + Password via Supabase Auth.
   */
  async signInWithEmail(
    email: string,
    password: string
  ): Promise<{ profile: LocalProfile; isFirstCloudSync: boolean }> {
    const client = this.client || getSupabaseClient();
    if (!client) {
      throw new Error('Supabase is not configured. Please check .env.local.');
    }
    const cleanEmail = email.toLowerCase().trim();
    const { data, error } = await client.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error || !data.user) {
      throw new Error(error?.message || 'Invalid email or password.');
    }
    const meta = (data.user.user_metadata || {}) as Record<string, unknown>;
    const displayName =
      (meta['display_name'] as string) ||
      (meta['full_name'] as string) ||
      cleanEmail.split('@')[0] ||
      'KhataCircle User';

    return this.signInWithGoogle({
      email: data.user.email || cleanEmail,
      userId: data.user.id,
      displayName,
      accessToken: data.session?.access_token,
      refreshToken: data.session?.refresh_token,
    });
  }

  /**
   * Creates a new account with Email + Password via Supabase Auth.
   */
  async signUpWithEmail(
    email: string,
    password: string,
    displayName: string
  ): Promise<{ profile?: LocalProfile; needsEmailConfirmation: boolean }> {
    const client = this.client || getSupabaseClient();
    if (!client) {
      throw new Error('Supabase is not configured. Please check .env.local.');
    }
    const cleanEmail = email.toLowerCase().trim();
    const cleanName = displayName.trim() || cleanEmail.split('@')[0] || 'KhataCircle User';
    const { data, error } = await client.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: { display_name: cleanName },
      },
    });
    if (error || !data.user) {
      throw new Error(error?.message || 'Failed to create account.');
    }
    if (!data.session) {
      return { needsEmailConfirmation: true };
    }
    const res = await this.signInWithGoogle({
      email: data.user.email || cleanEmail,
      userId: data.user.id,
      displayName: cleanName,
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
    });
    return { profile: res.profile, needsEmailConfirmation: false };
  }

  /**
   * Sends a password reset email via Supabase Auth (works for Email & Google-linked email accounts).
   */
  async sendPasswordReset(email: string, redirectTo?: string): Promise<void> {
    const client = this.client || getSupabaseClient();
    if (!client) {
      throw new Error('Supabase is not configured. Please check .env.local.');
    }
    const cleanEmail = email.toLowerCase().trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Please enter a valid email address.');
    }
    const resolvedRedirect =
      redirectTo || (typeof window !== 'undefined' ? window.location.origin : undefined);
    const { error } = await client.auth.resetPasswordForEmail(
      cleanEmail,
      resolvedRedirect ? { redirectTo: resolvedRedirect } : undefined
    );
    if (error) {
      throw new Error(error.message);
    }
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

