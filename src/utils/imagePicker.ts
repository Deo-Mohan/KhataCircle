/**
 * KhataCircle — Safe Cross-Platform Avatar Image Picker
 * Uses expo-image-picker with 1:1 square crop and lightweight compression.
 */

import { Alert, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { runWithoutAutoLock } from './appLockGuard';

export async function pickAvatarImage(): Promise<string | null> {
  return runWithoutAutoLock(async () => {
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            'Permission Needed',
            'Please allow photo library access to set a profile or customer image.'
          );
          return null;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.65,
        base64: Platform.OS === 'web',
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return null;
      }

      const asset = result.assets[0];
      if (!asset) return null;

      if (Platform.OS === 'web' && asset.base64) {
        const mime = asset.mimeType || 'image/jpeg';
        return `data:${mime};base64,${asset.base64}`;
      }

      return asset.uri || null;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to select image';
      Alert.alert('Image Picker Error', msg);
      return null;
    }
  });
}
