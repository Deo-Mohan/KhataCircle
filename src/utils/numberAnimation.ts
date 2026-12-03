/**
 * KhataCircle — Numeric Animation Curve Utilities
 * Pure math helpers shared by AnimatedNumber UI and unit tests.
 */

/** Smooth deceleration curve: fast initial sweep, gentle precision settle. */
export function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

/** Computes an eased intermediate number between `from` and `to` for normalized progress [0..1]. */
export function interpolateAnimatedValue(from: number, to: number, progress: number): number {
  if (progress >= 1) return to;
  if (progress <= 0) return from;
  return from + (to - from) * easeOutCubic(progress);
}
