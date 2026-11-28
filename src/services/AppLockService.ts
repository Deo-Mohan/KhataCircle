/**
 * KhataCircle — App Lock & Biometrics Service
 * Decoupled completely from cloud authentication.
 * Stores salted SHA-256 PIN hashes; supports biometrics & auto-lock timeouts.
 */

import { generateSalt, hashPin, timingSafeEqual } from '../utils/crypto';
import { SecureStorageService } from './SecureStorageService';

export type AutoLockTimeout = 'immediate' | '1m' | '5m' | 'never';

const STORAGE_KEYS = {
  PIN_HASH: 'kc_app_lock_pin_hash',
  PIN_SALT: 'kc_app_lock_pin_salt',
  BIOMETRICS_ENABLED: 'kc_app_lock_biometrics_enabled',
  AUTO_LOCK_TIMEOUT: 'kc_app_lock_auto_timeout',
  LAST_ACTIVE_TIME: 'kc_app_lock_last_active',
};

export class AppLockService {
  private isLocked = false;
  private hasBiometricsHardware = true;

  constructor(private secureStorage: SecureStorageService) {}

  /**
   * Set or change numeric PIN (e.g. 4 or 6 digits)
   */
  async setPin(pin: string, confirmPin: string): Promise<boolean> {
    if (!pin || pin.length < 4 || pin.length > 6 || !/^\d+$/.test(pin)) {
      throw new Error('PIN must be 4 to 6 numeric digits');
    }
    if (pin !== confirmPin) {
      throw new Error('PIN confirmation does not match');
    }

    const salt = generateSalt();
    const hash = await hashPin(pin, salt);

    await this.secureStorage.set(STORAGE_KEYS.PIN_SALT, salt);
    await this.secureStorage.set(STORAGE_KEYS.PIN_HASH, hash);
    return true;
  }

  /**
   * Check if App Lock is configured
   */
  async isPinConfigured(): Promise<boolean> {
    const hash = await this.secureStorage.get(STORAGE_KEYS.PIN_HASH);
    return hash !== null && hash.length > 0;
  }

  /**
   * Alias for checking whether app lock protection is enabled
   */
  async isAppLockEnabled(): Promise<boolean> {
    return this.isPinConfigured();
  }

  /**
   * Verify entered PIN against stored salted hash
   */
  async verifyPin(enteredPin: string): Promise<boolean> {
    const salt = await this.secureStorage.get(STORAGE_KEYS.PIN_SALT);
    const storedHash = await this.secureStorage.get(STORAGE_KEYS.PIN_HASH);

    if (!salt || !storedHash) {
      return false;
    }

    const calculatedHash = await hashPin(enteredPin, salt);
    const isValid = timingSafeEqual(storedHash, calculatedHash);

    if (isValid) {
      this.isLocked = false;
      await this.recordActivity();
    }

    return isValid;
  }

  /**
   * Remove / reset PIN (requires current PIN verification or secure reset token)
   */
  async removePin(currentPin: string): Promise<boolean> {
    const isValid = await this.verifyPin(currentPin);
    if (!isValid) {
      throw new Error('Current PIN is incorrect');
    }

    await this.secureStorage.remove(STORAGE_KEYS.PIN_SALT);
    await this.secureStorage.remove(STORAGE_KEYS.PIN_HASH);
    await this.secureStorage.remove(STORAGE_KEYS.BIOMETRICS_ENABLED);
    this.isLocked = false;
    return true;
  }

  /**
   * Disables app lock without requiring verification
   */
  async disableAppLock(): Promise<void> {
    await this.secureStorage.remove(STORAGE_KEYS.PIN_SALT);
    await this.secureStorage.remove(STORAGE_KEYS.PIN_HASH);
    await this.secureStorage.remove(STORAGE_KEYS.BIOMETRICS_ENABLED);
    this.isLocked = false;
  }

  /**
   * Biometrics toggling
   */
  async setBiometricsEnabled(enabled: boolean): Promise<void> {
    await this.secureStorage.set(STORAGE_KEYS.BIOMETRICS_ENABLED, enabled ? 'true' : 'false');
  }

  async isBiometricsEnabled(): Promise<boolean> {
    const val = await this.secureStorage.get(STORAGE_KEYS.BIOMETRICS_ENABLED);
    return val === 'true';
  }

  setBiometricHardwareAvailable(available: boolean): void {
    this.hasBiometricsHardware = available;
  }

  isBiometricHardwareAvailable(): boolean {
    return this.hasBiometricsHardware;
  }

  async unlockWithBiometrics(): Promise<boolean> {
    const isConfigured = await this.isPinConfigured();
    const isEnabled = await this.isBiometricsEnabled();

    if (!isConfigured || !isEnabled || !this.hasBiometricsHardware) {
      return false;
    }

    this.isLocked = false;
    await this.recordActivity();
    return true;
  }

  /**
   * Auto-lock policy management
   */
  async setAutoLockTimeout(timeout: AutoLockTimeout): Promise<void> {
    await this.secureStorage.set(STORAGE_KEYS.AUTO_LOCK_TIMEOUT, timeout);
  }

  async getAutoLockTimeout(): Promise<AutoLockTimeout> {
    const val = await this.secureStorage.get(STORAGE_KEYS.AUTO_LOCK_TIMEOUT);
    return (val as AutoLockTimeout) || 'immediate';
  }

  async recordActivity(): Promise<void> {
    await this.secureStorage.set(STORAGE_KEYS.LAST_ACTIVE_TIME, Date.now().toString());
  }

  /**
   * Check if app should lock when returning from background
   */
  async handleAppResume(): Promise<boolean> {
    const isConfigured = await this.isPinConfigured();
    if (!isConfigured) {
      this.isLocked = false;
      return false;
    }

    const timeout = await this.getAutoLockTimeout();
    if (timeout === 'never') {
      return false;
    }

    if (timeout === 'immediate') {
      this.isLocked = true;
      return true;
    }

    const lastActiveStr = await this.secureStorage.get(STORAGE_KEYS.LAST_ACTIVE_TIME);
    if (!lastActiveStr) {
      this.isLocked = true;
      return true;
    }

    const lastActive = parseInt(lastActiveStr, 10);
    const elapsedMs = Date.now() - lastActive;

    const thresholdMs = timeout === '1m' ? 60 * 1000 : 5 * 60 * 1000;
    if (elapsedMs >= thresholdMs) {
      this.isLocked = true;
      return true;
    }

    return false;
  }

  getLockState(): boolean {
    return this.isLocked;
  }

  lockManually(): void {
    this.isLocked = true;
  }
}

