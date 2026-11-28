/**
 * KhataCircle — Conflict Resolution Engine
 * Never blindly applies Last-Write-Wins (LWW) to financial records.
 * Preserves event audit trails and detects concurrent mutations.
 */

export interface VersionedEntity {
  id: string;
  version: number;
  updatedAt: string;
  [key: string]: unknown;
}

export type ConflictResolution<T> = 
  | { type: 'USE_REMOTE'; entity: T }
  | { type: 'USE_LOCAL'; entity: T }
  | { type: 'MANUAL_CONFLICT'; localEntity: T; remoteEntity: T; reason: string };

export class ConflictResolver {
  /**
   * Resolves conflicts between a local record and an incoming remote record.
   */
  resolve<T extends VersionedEntity>(
    entityType: string,
    localEntity: T,
    remoteEntity: T
  ): ConflictResolution<T> {
    // 1. Identical versions -> No conflict
    if (localEntity.version === remoteEntity.version && localEntity.updatedAt === remoteEntity.updatedAt) {
      return { type: 'USE_LOCAL', entity: localEntity };
    }

    // 2. Financial Records Protection: NEVER silently overwrite amounts or transaction types
    const isFinancialEntity = ['personal_transaction', 'expense', 'settlement'].includes(entityType);
    if (isFinancialEntity) {
      const localAmount = Number(localEntity['amount'] ?? localEntity['totalAmount']);
      const remoteAmount = Number(remoteEntity['amount'] ?? remoteEntity['totalAmount']);

      // Check if both sides have different amounts or types
      if (localAmount !== remoteAmount || localEntity['type'] !== remoteEntity['type']) {
        return {
          type: 'MANUAL_CONFLICT',
          localEntity,
          remoteEntity,
          reason: `Financial conflict detected on ${entityType} ${localEntity.id}. Local amount ₹${localAmount} vs Remote amount ₹${remoteAmount}. Preserving both records to protect balance integrity.`
        };
      }
    }

    // 3. For metadata entities (e.g. customer name, profile upi_id), use highest version or newest timestamp
    if (remoteEntity.version > localEntity.version) {
      return { type: 'USE_REMOTE', entity: remoteEntity };
    } else if (localEntity.version > remoteEntity.version) {
      return { type: 'USE_LOCAL', entity: localEntity };
    }

    // Version tie-breaker: Compare ISO 8601 timestamps
    const localTime = new Date(localEntity.updatedAt).getTime();
    const remoteTime = new Date(remoteEntity.updatedAt).getTime();

    if (remoteTime > localTime) {
      return { type: 'USE_REMOTE', entity: remoteEntity };
    }

    return { type: 'USE_LOCAL', entity: localEntity };
  }
}

