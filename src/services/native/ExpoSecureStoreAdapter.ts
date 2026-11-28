/**
 * KhataCircle — Native Expo SecureStore Adapter
 * Wraps expo-secure-store behind the SecureStorageProvider interface.
 * Falls back gracefully in non-native / test environments.
 */

import { SecureStorageProvider } from '../SecureStorageService';

export interface NativeExpoSecureStoreModule {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

export class ExpoSecureStoreAdapter implements SecureStorageProvider {
  private module: NativeExpoSecureStoreModule | null = null;

  constructor(customModule?: NativeExpoSecureStoreModule) {
    if (customModule) {
      this.module = customModule;
    }
  }

  private async getModule(): Promise<NativeExpoSecureStoreModule | null> {
    if (this.module) return this.module;
    try {
      // Dynamic import to avoid runtime crashes in Node / test environments
      // @ts-expect-error optional peer dependency on mobile
      const mod = await import('expo-secure-store');
      this.module = mod;
      return this.module;
    } catch {
      return null;
    }
  }

  async getItemAsync(key: string): Promise<string | null> {
    const mod = await this.getModule();
    if (!mod) return null;
    return mod.getItemAsync(key);
  }

  async setItemAsync(key: string, value: string): Promise<void> {
    const mod = await this.getModule();
    if (!mod) return;
    await mod.setItemAsync(key, value);
  }

  async deleteItemAsync(key: string): Promise<void> {
    const mod = await this.getModule();
    if (!mod) return;
    await mod.deleteItemAsync(key);
  }
}

