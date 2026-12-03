import { describe, it, expect, vi } from 'vitest';
import { ExpoSecureStoreAdapter } from '../src/services/native/ExpoSecureStoreAdapter';
import { ExpoLocalAuthAdapter } from '../src/services/native/ExpoLocalAuthAdapter';
import { NetInfoConnectivityAdapter, NetInfoState } from '../src/services/native/NetInfoConnectivityAdapter';
import { ConnectivityService } from '../src/services/ConnectivityService';
import { ExpoSQLiteAdapter, ExpoSQLiteDatabase } from '../src/database/ExpoSQLiteAdapter';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';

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

  it('ExpoSQLiteAdapter normalizes undefined params and supports nested transactions returning results', async () => {
    const runAsync = vi.fn(async () => ({ changes: 1, lastInsertRowId: 1 }));
    let txCount = 0;
    const mockDb: ExpoSQLiteDatabase = {
      execAsync: vi.fn(async () => {}),
      runAsync,
      getFirstAsync: vi.fn(async () => null),
      getAllAsync: vi.fn(async () => []),
      withTransactionAsync: vi.fn(async (task: () => Promise<void>) => {
        txCount++;
        await task();
      }),
      closeAsync: vi.fn(async () => {}),
    };

    const adapter = new ExpoSQLiteAdapter(mockDb);
    const txResult = await adapter.transaction(async (outer) => {
      await outer.run('INSERT INTO customers (id, notes) VALUES (?, ?)', ['c1', undefined]);
      const innerResult = await outer.transaction(async () => 'nested-ok');
      return `outer-${innerResult}`;
    });

    expect(txCount).toBe(1);
    expect(txResult).toBe('outer-nested-ok');
    expect(runAsync).toHaveBeenCalledWith('INSERT INTO customers (id, notes) VALUES (?, ?)', 'c1', null);
  });

  it('MemoryDatabaseAdapter handles multi-column ORDER BY, LIMIT, and SET NULL properly', async () => {
    const db = new MemoryDatabaseAdapter();
    await db.exec('CREATE TABLE items (id TEXT PRIMARY KEY, pinned INTEGER, name TEXT, note TEXT)');
    await db.run('INSERT INTO items (id, pinned, name, note) VALUES (?, ?, ?, ?)', ['1', 0, 'Zebra', 'n1']);
    await db.run('INSERT INTO items (id, pinned, name, note) VALUES (?, ?, ?, ?)', ['2', 1, 'Beta', 'n2']);
    await db.run('INSERT INTO items (id, pinned, name, note) VALUES (?, ?, ?, ?)', ['3', 1, 'Alpha', 'n3']);

    await db.run('UPDATE items SET note = NULL WHERE id = ?', ['2']);
    const updated = await db.get<{ note: string | null }>('SELECT * FROM items WHERE id = ?', ['2']);
    expect(updated?.note).toBeNull();

    const ordered = await db.all<{ id: string }>('SELECT * FROM items ORDER BY pinned DESC, name ASC LIMIT 2');
    expect(ordered.map((r) => r.id)).toEqual(['3', '2']);
  });
});

