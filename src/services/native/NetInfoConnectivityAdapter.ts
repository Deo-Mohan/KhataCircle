/**
 * KhataCircle — Native NetInfo Connectivity Adapter
 * Bridges @react-native-community/netinfo to KhataCircle ConnectivityService.
 */

import { ConnectivityService } from '../ConnectivityService';

export interface NetInfoState {
  isConnected: boolean | null;
  isInternetReachable?: boolean | null;
}

export type NetInfoSubscription = () => void;

export interface NativeNetInfoModule {
  addEventListener(listener: (state: NetInfoState) => void): NetInfoSubscription;
  fetch(): Promise<NetInfoState>;
}

export class NetInfoConnectivityAdapter {
  private subscription: NetInfoSubscription | null = null;

  constructor(
    private connectivityService: ConnectivityService,
    private customNetInfo?: NativeNetInfoModule
  ) {}

  async initialize(): Promise<void> {
    let netInfo: NativeNetInfoModule | null = this.customNetInfo || null;

    if (!netInfo) {
      try {
        // @ts-expect-error optional peer dependency on mobile
        netInfo = await import('@react-native-community/netinfo');
      } catch {
        // Fallback for Node/test environments
        return;
      }
    }

    if (!netInfo) return;

    // Initial state check
    const initialState = await netInfo.fetch();
    this.updateStatus(initialState);

    // Event listener
    this.subscription = netInfo.addEventListener((state) => {
      this.updateStatus(state);
    });
  }

  private updateStatus(state: NetInfoState): void {
    const isOnline = Boolean(state.isConnected && (state.isInternetReachable ?? true));
    this.connectivityService.setStatus(isOnline ? 'online' : 'offline');
  }

  destroy(): void {
    if (this.subscription) {
      this.subscription();
      this.subscription = null;
    }
  }
}

