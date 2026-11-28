/**
 * KhataCircle — Network Connectivity Detection Service
 * Detects online/offline transitions, emits events, and drives background sync without intrusive alerts.
 */

export type ConnectivityStatus = 'online' | 'offline';

export type ConnectivityListener = (status: ConnectivityStatus) => void;

export class ConnectivityService {
  private currentStatus: ConnectivityStatus = 'online';
  private listeners: Set<ConnectivityListener> = new Set();

  constructor(initialStatus: ConnectivityStatus = 'online') {
    this.currentStatus = initialStatus;
  }

  getStatus(): ConnectivityStatus {
    return this.currentStatus;
  }

  isOnline(): boolean {
    return this.currentStatus === 'online';
  }

  isOffline(): boolean {
    return this.currentStatus === 'offline';
  }

  /**
   * Status indicator string per UX mandate:
   * Subtle, reassuring, never alarming.
   */
  getStatusLabel(): string {
    return this.currentStatus === 'offline'
      ? 'Offline — changes saved on this device'
      : 'Synced';
  }

  setStatus(status: ConnectivityStatus): void {
    if (this.currentStatus !== status) {
      this.currentStatus = status;
      this.notifyListeners();
    }
  }

  subscribe(listener: ConnectivityListener): () => void {
    this.listeners.add(listener);
    // Immediately invoke with current state
    listener(this.currentStatus);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      try {
        listener(this.currentStatus);
      } catch (err) {
        console.error('Error in connectivity listener:', err);
      }
    }
  }
}

