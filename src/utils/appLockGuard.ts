/**
 * KhataCircle — Auto-Lock Suppression Guard for OS System Pickers & Share Sheets
 *
 * When Android/iOS opens an external system activity (ImagePicker, DocumentPicker,
 * native Share sheet, Camera), AppState temporarily transitions to 'background' and
 * back to 'active'. Wrapping those calls in `runWithoutAutoLock` prevents RootNavigator
 * from falsely locking the app or flickering AppLockScreen on return.
 */

let activeSuppressionCount = 0;
let lastSuppressionEndedAt = 0;
const POST_CLOSE_GRACE_MS = 4000;

export function isAutoLockSuppressed(): boolean {
  if (activeSuppressionCount > 0) return true;
  if (lastSuppressionEndedAt > 0 && Date.now() - lastSuppressionEndedAt < POST_CLOSE_GRACE_MS) {
    return true;
  }
  return false;
}

export async function runWithoutAutoLock<T>(fn: () => Promise<T>): Promise<T> {
  activeSuppressionCount += 1;
  try {
    return await fn();
  } finally {
    activeSuppressionCount = Math.max(0, activeSuppressionCount - 1);
    lastSuppressionEndedAt = Date.now();
  }
}
