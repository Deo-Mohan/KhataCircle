/**
 * KhataCircle — Secure Platform Storage Service
 * Abstraction over Expo SecureStore / Keychain / Keystore.
 * Never logs or exposes plaintext authentication credentials or financial secrets.
 */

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

export class SecureStorageService {
  constructor(private provider: SecureStorageProvider = new MemorySecureStorageProvider()) {}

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

