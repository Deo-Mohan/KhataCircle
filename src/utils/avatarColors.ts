/**
 * KhataCircle — Deterministic Circular Avatar Color Palette
 * Assigns distinct, accessible background/text/border colors based on name hash
 * so each customer or member avatar stands out cleanly.
 */

export interface AvatarColorPair {
  bg: string;
  text: string;
  border: string;
}

const LIGHT_AVATAR_PALETTE: AvatarColorPair[] = [
  { bg: '#EEF2FF', text: '#4338CA', border: '#C7D2FE' }, // Indigo
  { bg: '#ECFDF5', text: '#047857', border: '#A7F3D0' }, // Emerald
  { bg: '#FFFBEB', text: '#B45309', border: '#FDE68A' }, // Amber
  { bg: '#FFF1F2', text: '#BE123C', border: '#FECDD3' }, // Rose
  { bg: '#F5F3FF', text: '#6D28D9', border: '#DDD6FE' }, // Violet
  { bg: '#ECFEFF', text: '#0E7490', border: '#A5F3FC' }, // Cyan
  { bg: '#F0FDFA', text: '#0F766E', border: '#99F6E4' }, // Teal
  { bg: '#FFF7ED', text: '#C2410C', border: '#FED7AA' }, // Orange
  { bg: '#FDF2F8', text: '#BE185D', border: '#FBCFE8' }, // Pink
  { bg: '#F0F9FF', text: '#0369A1', border: '#BAE6FD' }, // Sky
];

const DARK_AVATAR_PALETTE: AvatarColorPair[] = [
  { bg: 'rgba(99, 102, 241, 0.22)', text: '#A5B4FC', border: '#4F46E5' },
  { bg: 'rgba(16, 185, 129, 0.22)', text: '#6EE7B7', border: '#059669' },
  { bg: 'rgba(245, 158, 11, 0.22)', text: '#FCD34D', border: '#D97706' },
  { bg: 'rgba(244, 63, 94, 0.22)', text: '#FDA4AF', border: '#E11D48' },
  { bg: 'rgba(139, 92, 246, 0.22)', text: '#C4B5FD', border: '#7C3AED' },
  { bg: 'rgba(6, 182, 212, 0.22)', text: '#67E8F9', border: '#0891B2' },
  { bg: 'rgba(20, 184, 166, 0.22)', text: '#5EEAD4', border: '#0D9488' },
  { bg: 'rgba(249, 115, 22, 0.22)', text: '#FDBA74', border: '#EA580C' },
  { bg: 'rgba(236, 72, 153, 0.22)', text: '#F9A8D4', border: '#DB2777' },
  { bg: 'rgba(14, 165, 233, 0.22)', text: '#7DD3FC', border: '#0284C7' },
];

export function hashNameIndex(name: string, length: number): number {
  const normalized = name.trim().toLowerCase();
  if (!normalized || length <= 0) return 0;
  let hash = 5381;
  for (let i = 0; i < normalized.length; i++) {
    hash = ((hash << 5) + hash + normalized.charCodeAt(i)) >>> 0;
  }
  return hash % length;
}

export function getAvatarPalette(name: string, isDarkMode = false): AvatarColorPair {
  const palette = isDarkMode ? DARK_AVATAR_PALETTE : LIGHT_AVATAR_PALETTE;
  const idx = hashNameIndex(name, palette.length);
  return palette[idx]!;
}

export function getAvatarInitial(name: string): string {
  const clean = name.trim();
  return clean ? clean.charAt(0).toUpperCase() : '?';
}
