/**
 * KhataCircle — Native Expo LocalAuthentication Adapter
 * Wraps expo-local-authentication behind a clean biometric interface.
 * Gracefully handles hardware absence, cancelled prompts, and PIN fallbacks.
 */

export interface NativeLocalAuthModule {
  hasHardwareAsync(): Promise<boolean>;
  isEnrolledAsync(): Promise<boolean>;
  authenticateAsync(options?: { promptMessage?: string; cancelLabel?: string; fallbackLabel?: string }): Promise<{ success: boolean; error?: string }>;
}

export class ExpoLocalAuthAdapter {
  private module: NativeLocalAuthModule | null = null;

  constructor(customModule?: NativeLocalAuthModule) {
    if (customModule) {
      this.module = customModule;
    }
  }

  private async getModule(): Promise<NativeLocalAuthModule | null> {
    if (this.module) return this.module;
    try {
      // @ts-expect-error optional peer dependency on mobile
      const mod = await import('expo-local-authentication');
      this.module = mod;
      return this.module;
    } catch {
      return null;
    }
  }

  async checkHardwareAvailability(): Promise<boolean> {
    const mod = await this.getModule();
    if (!mod) return false;
    return mod.hasHardwareAsync();
  }

  async isEnrolled(): Promise<boolean> {
    const mod = await this.getModule();
    if (!mod) return false;
    return mod.isEnrolledAsync();
  }

  async authenticate(promptMessage = 'Unlock KhataCircle'): Promise<{ success: boolean; error?: string }> {
    const mod = await this.getModule();
    if (!mod) {
      return { success: false, error: 'Biometric hardware not available on this platform' };
    }

    try {
      return await mod.authenticateAsync({
        promptMessage,
        cancelLabel: 'Use PIN',
        fallbackLabel: 'Enter PIN'
      });
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Biometric authentication failed'
      };
    }
  }
}

