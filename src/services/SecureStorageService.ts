/**
 * KhataCircle — Secure Platform Storage Service
 * Abstraction over Expo SecureStore / Keychain / Keystore.
 * Never logs or exposes plaintext authentication credentials or financial secrets.
 */

import { ExpoSecureStoreAdapter } from './native/ExpoSecureStoreAdapter';

export interface SecureStorageProvider {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

export class MemorySecureStorageProvider implements SecureStorageProvider {
  private store: Map<string, string> = new Map();

  async getItemAsync(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async setItemAsync(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }

  async deleteItemAsync(key: string): Promise<void> {
    this.store.delete(key);
  }
}

export class LocalStorageSecureProvider implements SecureStorageProvider {
  private prefix = 'kc_sec_';
  private fallback = new MemorySecureStorageProvider();

  async getItemAsync(key: string): Promise<string | null> {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(`${this.prefix}${key}`);
      }
    } catch {
      // Fallback below
    }
    return this.fallback.getItemAsync(key);
  }

  async setItemAsync(key: string, value: string): Promise<void> {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(`${this.prefix}${key}`, value);
        return;
      }
    } catch {
      // Fallback below
    }
    await this.fallback.setItemAsync(key, value);
  }

  async deleteItemAsync(key: string): Promise<void> {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(`${this.prefix}${key}`);
        return;
      }
    } catch {
      // Fallback below
    }
    await this.fallback.deleteItemAsync(key);
  }
}

export function createPlatformSecureStorageProvider(): SecureStorageProvider {
  const isTest = typeof process !== 'undefined' && process.env?.NODE_ENV === 'test';
  if (isTest) {
    return new MemorySecureStorageProvider();
  }
  const isWebBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
  if (isWebBrowser) {
    return new LocalStorageSecureProvider();
  }
  return new ExpoSecureStoreAdapter();
}

export class SecureStorageService {
  constructor(private provider: SecureStorageProvider = createPlatformSecureStorageProvider()) {}

  async get(key: string): Promise<string | null> {
    return this.provider.getItemAsync(key);
  }

  async set(key: string, value: string): Promise<void> {
    await this.provider.setItemAsync(key, value);
  }

  async remove(key: string): Promise<void> {
    await this.provider.deleteItemAsync(key);
  }
}

