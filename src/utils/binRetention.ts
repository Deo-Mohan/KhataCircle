/**
 * KhataCircle — Recycle Bin 30-Day Retention Helper
 * Automatically purges bin items older than 30 days and formats remaining days.
 */

export const BIN_RETENTION_DAYS = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function getBinDaysElapsed(deletedAt?: string): number {
  if (!deletedAt) return 0;
  const deletedMs = new Date(deletedAt).getTime();
  if (Number.isNaN(deletedMs)) return 0;
  return Math.max(0, Math.floor((Date.now() - deletedMs) / MS_PER_DAY));
}

export function isExpiredInBin(deletedAt?: string): boolean {
  if (!deletedAt) return false;
  const deletedMs = new Date(deletedAt).getTime();
  if (Number.isNaN(deletedMs)) return false;
  return Date.now() - deletedMs >= BIN_RETENTION_DAYS * MS_PER_DAY;
}

export function getRemainingBinDays(deletedAt?: string): number {
  return Math.max(0, BIN_RETENTION_DAYS - getBinDaysElapsed(deletedAt));
}

export function formatRemainingBinDays(deletedAt?: string): string {
  const days = getRemainingBinDays(deletedAt);
  if (days <= 0) return 'Deletes today';
  if (days === 1) return '1 day left';
  return `${days}d left`;
}
