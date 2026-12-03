import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

/**
 * Safely triggers a light tactile impact when Haptic Feedback is enabled.
 * No-ops gracefully on Web or when disabled in Settings.
 */
export function triggerLightHaptic(enabled: boolean): void {
  if (!enabled || Platform.OS === 'web') return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function triggerMediumHaptic(enabled: boolean): void {
  if (!enabled || Platform.OS === 'web') return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

export function triggerSuccessHaptic(enabled: boolean): void {
  if (!enabled || Platform.OS === 'web') return;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

export function triggerErrorHaptic(enabled: boolean): void {
  if (!enabled || Platform.OS === 'web') return;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}
