/**
 * KhataCircle — Deterministic Circular Avatar Color Tests
 */

import { describe, it, expect } from 'vitest';
import { getAvatarInitial, getAvatarPalette, hashNameIndex } from '../src/utils/avatarColors';

describe('Avatar Colors & Initials', () => {
  it('assigns deterministic colors independent of surrounding whitespace or casing', () => {
    const a = getAvatarPalette('Rahul Sharma');
    const b = getAvatarPalette('  rahul sharma  ');
    expect(a).toEqual(b);
  });

  it('produces distinct colors across varied customer names', () => {
    const names = ['Rahul', 'Priya', 'Amit', 'Suresh', 'Neha', 'Vikram', 'Ananya', 'Karan'];
    const distinctBgs = new Set(names.map((n) => getAvatarPalette(n).bg));
    expect(distinctBgs.size).toBeGreaterThanOrEqual(4);
  });

  it('returns dark-mode palette variants when isDarkMode is true', () => {
    const light = getAvatarPalette('Rahul', false);
    const dark = getAvatarPalette('Rahul', true);
    expect(dark.bg).not.toBe(light.bg);
    expect(dark.text).not.toBe(light.text);
  });

  it('extracts uppercase initial safely with fallback', () => {
    expect(getAvatarInitial('  krishna')).toBe('K');
    expect(getAvatarInitial('')).toBe('?');
    expect(hashNameIndex('', 10)).toBe(0);
  });
});
