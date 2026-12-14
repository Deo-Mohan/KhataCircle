/**
 * KhataCircle — On-Demand Language Pack Downloader & Cache
 * Fetches tiny (~4 KB) JSON translation packs from GitHub Raw / CDN on demand
 * and caches them on-device so the base app binary stays lightweight.
 */

import { SecureStorageService } from './SecureStorageService';
import {
  DownloadableLanguage,
  DOWNLOADABLE_LANGUAGE_OPTIONS,
} from '../i18n/translations';

const LANG_PACK_BASE_URL =
  'https://raw.githubusercontent.com/Deo-Mohan/KhataCircle/master/assets/lang';

const STORAGE_KEY_PREFIX = 'kc_lang_pack_';

export async function loadCachedLanguagePacks(
  secureStorage?: SecureStorageService | null
): Promise<Record<string, Record<string, string>>> {
  const packs: Record<string, Record<string, string>> = {};

  for (const opt of DOWNLOADABLE_LANGUAGE_OPTIONS) {
    const storageKey = `${STORAGE_KEY_PREFIX}${opt.code}`;
    let raw: string | null = null;

    if (secureStorage) {
      try {
        raw = await secureStorage.get(storageKey);
      } catch {
        raw = null;
      }
    }

    if (!raw && typeof window !== 'undefined' && window.localStorage) {
      try {
        raw = window.localStorage.getItem(storageKey);
      } catch {
        raw = null;
      }
    }

    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Record<string, string>;
        if (parsed && typeof parsed === 'object') {
          packs[opt.code] = parsed;
        }
      } catch {
        // Ignore corrupted cache entry
      }
    }
  }

  return packs;
}

export async function fetchAndSaveLanguagePack(
  code: DownloadableLanguage,
  secureStorage?: SecureStorageService | null
): Promise<Record<string, string>> {
  const url = `${LANG_PACK_BASE_URL}/${code}.json`;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Could not download ${code} language pack (HTTP ${resp.status}).`);
  }

  const parsed = (await resp.json()) as Record<string, string>;
  if (!parsed || typeof parsed !== 'object' || Object.keys(parsed).length === 0) {
    throw new Error('Downloaded language pack is invalid or empty.');
  }

  const serialized = JSON.stringify(parsed);
  const storageKey = `${STORAGE_KEY_PREFIX}${code}`;

  if (secureStorage) {
    await secureStorage.set(storageKey, serialized);
  }
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(storageKey, serialized);
    } catch {}
  }

  return parsed;
}

export async function deleteCachedLanguagePack(
  code: DownloadableLanguage,
  secureStorage?: SecureStorageService | null
): Promise<void> {
  const storageKey = `${STORAGE_KEY_PREFIX}${code}`;
  if (secureStorage) {
    await secureStorage.remove(storageKey);
  }
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(storageKey);
    } catch {}
  }
}
