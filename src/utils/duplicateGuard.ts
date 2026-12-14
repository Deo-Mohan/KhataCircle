/**
 * KhataCircle — Accidental Double-Entry Guard
 * Prompts for confirmation if the exact same amount was just recorded
 * for the same customer or circle within the last 2 minutes.
 */

import { Alert, Platform } from 'react-native';

export const DUPLICATE_WINDOW_MS = 2 * 60 * 1000;

export function isWithinDuplicateWindow(createdAt?: string): boolean {
  if (!createdAt) return false;
  const createdMs = new Date(createdAt).getTime();
  if (Number.isNaN(createdMs)) return false;
  const diff = Date.now() - createdMs;
  return diff >= 0 && diff <= DUPLICATE_WINDOW_MS;
}

export async function confirmDuplicateEntry(
  title: string,
  message: string
): Promise<boolean> {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return window.confirm(`${title}\n\n${message}`);
  }

  return new Promise<boolean>((resolve) => {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Save Anyway', onPress: () => resolve(true) },
    ]);
  });
}
