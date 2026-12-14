/**
 * KhataCircle — Safe Cross-Platform Avatar Image Picker
 * Uses expo-image-picker with 1:1 square crop and lightweight compression.
 */

import { Alert, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { runWithoutAutoLock } from './appLockGuard';

export interface CompressedReceiptAsset {
  localUri: string;
  mimeType: string;
  fileName: string;
  fileSize: number;
}

/**
 * Formats a clean, filesystem-safe receipt filename as `<note>_<YYYY-MM-DD>.jpg`
 * (stripping any `[via ...]` payment prefix, falling back to `Receipt` if note is empty).
 */
export function formatReceiptFileName(
  note?: string | null,
  dateInput?: string | Date | null,
  index?: number,
  ext = 'jpg'
): string {
  const cleanedNote = (note || '')
    .replace(/^\[via\s+[^\]]+\]\s*/i, '')
    .trim()
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 36);

  const label = cleanedNote || 'Receipt';

  let datePart = '';
  if (dateInput instanceof Date && !isNaN(dateInput.getTime())) {
    const y = dateInput.getFullYear();
    const m = String(dateInput.getMonth() + 1).padStart(2, '0');
    const d = String(dateInput.getDate()).padStart(2, '0');
    datePart = `${y}-${m}-${d}`;
  } else if (typeof dateInput === 'string' && dateInput.trim()) {
    const parsed = new Date(dateInput);
    if (!isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, '0');
      const d = String(parsed.getDate()).padStart(2, '0');
      datePart = `${y}-${m}-${d}`;
    } else {
      datePart = dateInput.slice(0, 10);
    }
  } else {
    const now = new Date();
    datePart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  const suffix = index && index > 1 ? `_${index}` : '';
  return `${label}_${datePart}${suffix}.${ext}`;
}

/**
 * Downscales and compresses an image on-device (max 1080px wide, 60% JPEG quality)
 * so receipt attachments stay ~100-180 KB instead of multi-megabyte camera originals.
 */
export async function compressImageOnDevice(
  uri: string,
  originalWidth?: number,
  maxWidth = 1080,
  compress = 0.6
): Promise<{ uri: string; base64?: string }> {
  try {
    const actions: ImageManipulator.Action[] = [];
    if (!originalWidth || originalWidth > maxWidth) {
      actions.push({ resize: { width: maxWidth } });
    }
    const manipulated = await ImageManipulator.manipulateAsync(uri, actions, {
      compress,
      format: ImageManipulator.SaveFormat.JPEG,
      base64: Platform.OS === 'web',
    });
    return { uri: manipulated.uri, base64: manipulated.base64 };
  } catch (err) {
    console.warn('Image compression fallback to original URI:', err);
    return { uri };
  }
}

export async function pickCompressedReceiptImage(
  defaultFileName: string
): Promise<CompressedReceiptAsset | null> {
  return runWithoutAutoLock(async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.8,
    });

    if (res.canceled || !res.assets || res.assets.length === 0) {
      return null;
    }

    const asset = res.assets[0];
    if (!asset?.uri) return null;

    const compressed = await compressImageOnDevice(asset.uri, asset.width, 1080, 0.6);
    const finalUri =
      Platform.OS === 'web' && compressed.base64
        ? `data:image/jpeg;base64,${compressed.base64}`
        : compressed.uri;

    const baseName = (asset.fileName || defaultFileName).replace(/\.[^.]+$/, '');
    return {
      localUri: finalUri,
      mimeType: 'image/jpeg',
      fileName: `${baseName}.jpg`,
      fileSize: asset.fileSize || 0,
    };
  });
}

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
