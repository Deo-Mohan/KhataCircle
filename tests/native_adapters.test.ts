import { describe, it, expect, vi } from 'vitest';
import { ExpoSecureStoreAdapter } from '../src/services/native/ExpoSecureStoreAdapter';
import { ExpoLocalAuthAdapter } from '../src/services/native/ExpoLocalAuthAdapter';
import { NetInfoConnectivityAdapter, NetInfoState } from '../src/services/native/NetInfoConnectivityAdapter';
import { ConnectivityService } from '../src/services/ConnectivityService';

describe('KhataCircle — Native Device Hardware Adapters', () => {
  it('bridges with Expo SecureStore without plaintext leaks', async () => {
    const memoryMap = new Map<string, string>();
    const mockNativeSecureStore = {
      getItemAsync: vi.fn(async (key: string) => memoryMap.get(key) ?? null),
      setItemAsync: vi.fn(async (key: string, val: string) => { memoryMap.set(key, val); }),
      deleteItemAsync: vi.fn(async (key: string) => { memoryMap.delete(key); })
    };

    const adapter = new ExpoSecureStoreAdapter(mockNativeSecureStore);

    await adapter.setItemAsync('secret_token', 'encrypted_payload_123');
    expect(mockNativeSecureStore.setItemAsync).toHaveBeenCalledWith('secret_token', 'encrypted_payload_123');

    const retrieved = await adapter.getItemAsync('secret_token');
    expect(retrieved).toBe('encrypted_payload_123');

    await adapter.deleteItemAsync('secret_token');
    expect(await adapter.getItemAsync('secret_token')).toBeNull();
  });

  it('handles biometric availability and prompt through Expo LocalAuth adapter', async () => {
    const mockNativeLocalAuth = {
      hasHardwareAsync: vi.fn(async () => true),
      isEnrolledAsync: vi.fn(async () => true),
      authenticateAsync: vi.fn(async () => ({ success: true }))
    };

    const adapter = new ExpoLocalAuthAdapter(mockNativeLocalAuth);

    expect(await adapter.checkHardwareAvailability()).toBe(true);
    expect(await adapter.isEnrolled()).toBe(true);

    const authResult = await adapter.authenticate('Verify fingerprint');
    expect(authResult.success).toBe(true);
    expect(mockNativeLocalAuth.authenticateAsync).toHaveBeenCalled();
  });

  it('updates connectivity state through NetInfo connectivity adapter', async () => {
    const connectivityService = new ConnectivityService('offline');
    let listenerCallback: ((state: NetInfoState) => void) | null = null;

    const mockNetInfo = {
      fetch: vi.fn(async () => ({ isConnected: false, isInternetReachable: false })),
      addEventListener: vi.fn((listener: (state: NetInfoState) => void) => {
        listenerCallback = listener;
        return () => { listenerCallback = null; };
      })
    };

    const adapter = new NetInfoConnectivityAdapter(connectivityService, mockNetInfo);
    await adapter.initialize();

    expect(connectivityService.isOffline()).toBe(true);

    // Simulate device regaining internet connection
    if (listenerCallback) {
      (listenerCallback as (state: NetInfoState) => void)({ isConnected: true, isInternetReachable: true });
    }

    expect(connectivityService.isOnline()).toBe(true);
    expect(connectivityService.getStatusLabel()).toBe('Synced');

    adapter.destroy();
  });
});

