import { describe, it, expect, beforeEach } from 'vitest';
import { AppLockService } from '../src/services/AppLockService';
import { SecureStorageService, MemorySecureStorageProvider } from '../src/services/SecureStorageService';

describe('KhataCircle — App Lock, PIN Hashing & Biometrics', () => {
  let appLock: AppLockService;
  let secureProvider: MemorySecureStorageProvider;

  beforeEach(() => {
    secureProvider = new MemorySecureStorageProvider();
    const secureStorage = new SecureStorageService(secureProvider);
    appLock = new AppLockService(secureStorage);
  });

  it('rejects invalid PIN lengths or non-numeric characters', async () => {
    await expect(appLock.setPin('12', '12')).rejects.toThrow('PIN must be 4 to 6 numeric digits');
    await expect(appLock.setPin('1234567', '1234567')).rejects.toThrow('PIN must be 4 to 6 numeric digits');
    await expect(appLock.setPin('abcd', 'abcd')).rejects.toThrow('PIN must be 4 to 6 numeric digits');
    await expect(appLock.setPin('1234', '5678')).rejects.toThrow('PIN confirmation does not match');
  });

  it('stores PIN only as a salted cryptographic hash and never in plaintext', async () => {
    const rawPin = '7890';
    await appLock.setPin(rawPin, rawPin);

    // Verify raw PIN does not exist anywhere in storage
    const storedHash = await secureProvider.getItemAsync('kc_app_lock_pin_hash');
    const storedSalt = await secureProvider.getItemAsync('kc_app_lock_pin_salt');

    expect(storedHash).not.toBeNull();
    expect(storedSalt).not.toBeNull();
    expect(storedHash).not.toBe(rawPin);
    expect(storedHash?.length).toBe(64); // SHA-256 64-char hex

    // Verify correct PIN unlocks
    const isCorrect = await appLock.verifyPin('7890');
    expect(isCorrect).toBe(true);

    // Verify incorrect PIN rejects
    const isWrong = await appLock.verifyPin('0000');
    expect(isWrong).toBe(false);
  });

  it('supports biometric unlock when enabled', async () => {
    await appLock.setPin('4321', '4321');
    await appLock.setBiometricsEnabled(true);

    expect(await appLock.isBiometricsEnabled()).toBe(true);
    expect(appLock.isBiometricHardwareAvailable()).toBe(true);

    appLock.lockManually();
    expect(appLock.getLockState()).toBe(true);

    const unlocked = await appLock.unlockWithBiometrics();
    expect(unlocked).toBe(true);
    expect(appLock.getLockState()).toBe(false);
  });

  it('locks immediately upon background resume when timeout is immediate', async () => {
    await appLock.setPin('1122', '1122');
    await appLock.setAutoLockTimeout('immediate');

    const shouldLock = await appLock.handleAppResume();
    expect(shouldLock).toBe(true);
    expect(appLock.getLockState()).toBe(true);
  });

  it('respects 1-minute auto-lock timeout threshold', async () => {
    await appLock.setPin('1122', '1122');
    await appLock.setAutoLockTimeout('1m');

    // Recent activity within 10 seconds -> should not lock
    await appLock.recordActivity();
    const shouldLockRecent = await appLock.handleAppResume();
    expect(shouldLockRecent).toBe(false);

    // Expired activity (simulate 70 seconds ago)
    const oldTimestamp = Date.now() - 70000;
    await secureProvider.setItemAsync('kc_app_lock_last_active', oldTimestamp.toString());

    const shouldLockExpired = await appLock.handleAppResume();
    expect(shouldLockExpired).toBe(true);
  });
});

