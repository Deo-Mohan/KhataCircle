/**
 * KhataCircle — Cross-Platform Clipboard & WhatsApp Share Utilities
 */

import { Platform, Share, Linking } from 'react-native';
import { runWithoutAutoLock } from './appLockGuard';

/**
 * Copies text to the clipboard on web (including non-HTTPS LAN fallbacks)
 * and falls back to native Share sheet if native clipboard APIs aren't available.
 */
export async function copyTextWithFallback(text: string): Promise<'copied' | 'shared' | 'failed'> {
  if (Platform.OS === 'web') {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return 'copied';
      }
    } catch {
      // Fall through to execCommand fallback for HTTP LAN URLs
    }

    try {
      if (typeof document !== 'undefined') {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (ok) return 'copied';
      }
    } catch {
      // Ignore and try Share fallback
    }
  }

  // Native fallback: RN Share sheet allows 1-tap Copy or direct paste into WhatsApp
  try {
    await runWithoutAutoLock(() => Share.share({ message: text }));
    return 'shared';
  } catch {
    return 'failed';
  }
}

/**
 * Normalizes a phone number for wa.me / whatsapp://send deep links.
 * 10-digit Indian mobile numbers get '91' prepended automatically.
 */
export function normalizeWhatsAppPhone(phoneNumber?: string): string | undefined {
  if (!phoneNumber) return undefined;
  const digits = phoneNumber.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return undefined;
}

/**
 * Opens WhatsApp with pre-filled text (and optional phone number) when possible,
 * or falls back to system Share.
 */
export async function shareToWhatsAppOrSystem(
  text: string,
  title?: string,
  phoneNumber?: string
): Promise<void> {
  const normalizedPhone = normalizeWhatsAppPhone(phoneNumber);
  const phoneParam = normalizedPhone ? `phone=${normalizedPhone}&` : '';

  if (Platform.OS === 'web') {
    try {
      if (!normalizedPhone && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title, text });
        return;
      }
    } catch {
      // Fall through to WhatsApp Web
    }
    if (typeof window !== 'undefined') {
      const targetUrl = normalizedPhone
        ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(text)}`
        : `https://wa.me/?text=${encodeURIComponent(text)}`;
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    }
    return;
  }

  const waUrl = `whatsapp://send?${phoneParam}text=${encodeURIComponent(text)}`;
  try {
    const canOpen = await Linking.canOpenURL(waUrl);
    if (canOpen) {
      await Linking.openURL(waUrl);
      return;
    }
  } catch {
    // Fall back to system Share sheet
  }

  try {
    await runWithoutAutoLock(() => Share.share({ message: text, title }));
  } catch (err) {
    console.warn('Share failed:', err);
  }
}
