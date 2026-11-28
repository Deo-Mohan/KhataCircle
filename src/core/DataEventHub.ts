/**
 * KhataCircle — Lightweight Reactive Event Hub
 * Emits local domain change events when SQLite mutations occur, allowing
 * active screens and custom hooks to invalidate queries and update UI immediately.
 */

export type DataEventType =
  | 'transactions:changed'
  | 'transaction:added_toast'
  | 'customers:changed'
  | 'expenses:changed'
  | 'groups:changed'
  | 'cycles:changed'
  | 'connections:changed'
  | 'notifications:changed'
  | 'circle_join_token_generated'
  | 'circle_join_token_revoked'
  | 'circle_members_updated'
  | 'group_updated'
  | 'join_request_created'
  | 'join_request_responded';

export interface DataEventPayloads {
  'transactions:changed': { customerId?: string; transactionId?: string };
  'transaction:added_toast': {
    name: string;
    description: string;
    icon: string;
    color: string;
    time: string;
    customerId?: string;
  };
  'customers:changed': { customerId?: string; ownerProfileId?: string };
  'expenses:changed': { groupId?: string; cycleId?: string; expenseId?: string };
  'groups:changed': { groupId?: string };
  'cycles:changed': { groupId?: string; cycleId?: string };
  'connections:changed': { profileId?: string; connectionId?: string };
  'notifications:changed': { userId?: string };
  'circle_join_token_generated': { circleId?: string; tokenCode?: string };
  'circle_join_token_revoked': { circleId?: string };
  'circle_members_updated': { groupId?: string };
  'group_updated': { groupId?: string };
  'join_request_created': { circleId?: string; requesterUserId?: string };
  'join_request_responded': { circleId?: string; requestId?: string; action?: string };
}

type EventCallback<T extends DataEventType> = (payload: DataEventPayloads[T]) => void;

export class DataEventHub {
  private listeners: Map<DataEventType, Set<EventCallback<any>>> = new Map();

  /**
   * Subscribe to a data change event. Returns an unsubscribe function.
   */
  on<T extends DataEventType>(event: T, callback: EventCallback<T>): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    const set = this.listeners.get(event)!;
    set.add(callback);

    return () => {
      set.delete(callback);
    };
  }

  /**
   * Emit a data change event to all active subscribers.
   */
  emit<T extends DataEventType>(event: T, payload: DataEventPayloads[T]): void {
    const set = this.listeners.get(event);
    if (!set || set.size === 0) return;

    for (const callback of set) {
      try {
        callback(payload);
      } catch (err) {
        console.warn(`Error in DataEventHub listener for ${event}:`, err);
      }
    }
  }

  /**
   * Clear all active listeners (useful for testing)
   */
  clear(): void {
    this.listeners.clear();
  }
}

// Global singleton instance for app-wide reactive communication
export const dataEventHub = new DataEventHub();

