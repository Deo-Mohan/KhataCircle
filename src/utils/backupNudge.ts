/**
 * KhataCircle — 30-Day Local Backup Safety Nudge Helper
 * Tracks the last local/cloud backup timestamp and nudges users with active data
 * if no backup has been created in the last 30 days (with 7-day snooze on dismiss).
 */

const KEY_LAST_BACKUP = 'kc_last_backup_at';
const KEY_NUDGE_DISMISSED = 'kc_backup_nudge_dismissed_at';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const BACKUP_NUDGE_DAYS = 30;
const DISMISS_SNOOZE_DAYS = 7;

export interface StorageLike {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string) => Promise<void>;
}

export async function recordBackupCompleted(storage: StorageLike): Promise<void> {
  await storage.set(KEY_LAST_BACKUP, new Date().toISOString());
}

export async function dismissBackupNudge(storage: StorageLike): Promise<void> {
  await storage.set(KEY_NUDGE_DISMISSED, new Date().toISOString());
}

export async function getLastBackupDays(storage: StorageLike): Promise<number | null> {
  const raw = await storage.get(KEY_LAST_BACKUP);
  if (!raw) return null;
  const ms = new Date(raw).getTime();
  if (Number.isNaN(ms)) return null;
  return Math.max(0, Math.floor((Date.now() - ms) / MS_PER_DAY));
}

export async function shouldShowBackupNudge(
  storage: StorageLike,
  hasLocalData: boolean
): Promise<{ show: boolean; daysSinceBackup: number | null }> {
  if (!hasLocalData) {
    return { show: false, daysSinceBackup: null };
  }

  const [lastBackupRaw, dismissedRaw] = await Promise.all([
    storage.get(KEY_LAST_BACKUP),
    storage.get(KEY_NUDGE_DISMISSED),
  ]);

  if (dismissedRaw) {
    const dismissedMs = new Date(dismissedRaw).getTime();
    if (!Number.isNaN(dismissedMs) && Date.now() - dismissedMs < DISMISS_SNOOZE_DAYS * MS_PER_DAY) {
      return { show: false, daysSinceBackup: null };
    }
  }

  if (!lastBackupRaw) {
    return { show: true, daysSinceBackup: null };
  }

  const lastMs = new Date(lastBackupRaw).getTime();
  if (Number.isNaN(lastMs)) {
    return { show: true, daysSinceBackup: null };
  }

  const days = Math.max(0, Math.floor((Date.now() - lastMs) / MS_PER_DAY));
  return {
    show: days >= BACKUP_NUDGE_DAYS,
    daysSinceBackup: days,
  };
}
