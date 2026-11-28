import { describe, it, expect } from 'vitest';
import { ConflictResolver } from '../src/services/ConflictResolver';

describe('KhataCircle — Non-Destructive Conflict Resolution', () => {
  const resolver = new ConflictResolver();

  it('resolves metadata conflicts by preferring highest version or newer timestamp', () => {
    const localCustomer = {
      id: 'cust-1',
      name: 'Ramesh Store',
      version: 1,
      updatedAt: '2026-11-01T10:00:00Z'
    };

    const remoteCustomer = {
      id: 'cust-1',
      name: 'Ramesh General Store Updated',
      version: 2,
      updatedAt: '2026-11-02T10:00:00Z'
    };

    const resolution = resolver.resolve('customer', localCustomer, remoteCustomer);
    expect(resolution.type).toBe('USE_REMOTE');
    if (resolution.type === 'USE_REMOTE') {
      expect(resolution.entity.name).toBe('Ramesh General Store Updated');
    }
  });

  it('NEVER silently overwrites financial transactions when amounts differ: flags as MANUAL_CONFLICT', () => {
    const localTx = {
      id: 'tx-123',
      amount: 1500,
      type: 'gave',
      version: 2,
      updatedAt: '2026-11-05T12:00:00Z'
    };

    const remoteTx = {
      id: 'tx-123',
      amount: 2000, // Conflicting remote edit
      type: 'gave',
      version: 3,
      updatedAt: '2026-11-05T12:30:00Z'
    };

    const resolution = resolver.resolve('personal_transaction', localTx, remoteTx);
    expect(resolution.type).toBe('MANUAL_CONFLICT');
    if (resolution.type === 'MANUAL_CONFLICT') {
      expect(resolution.reason).toContain('Financial conflict detected');
      expect(resolution.localEntity.amount).toBe(1500);
      expect(resolution.remoteEntity.amount).toBe(2000);
    }
  });
});

