/**
 * KhataCircle — Tag / Custom Member Pill Parser Tests
 */

import { describe, it, expect } from 'vitest';
import {
  appendUniqueTags,
  commitAllTagText,
  processCommaTagInput,
} from '../src/utils/tagParser';

describe('TagInput Parser & Custom Member Pills', () => {
  it('commits tag pill immediately when a comma is typed', () => {
    const res = processCommaTagInput('Rahul,', []);
    expect(res.added).toEqual(['Rahul']);
    expect(res.nextTags).toEqual(['Rahul']);
    expect(res.remainingText).toBe('');
  });

  it('commits pasted comma-separated segments and keeps trailing partial text editable', () => {
    const res = processCommaTagInput('Priya, Amit, Ro', ['Rahul']);
    expect(res.added).toEqual(['Priya', 'Amit']);
    expect(res.nextTags).toEqual(['Rahul', 'Priya', 'Amit']);
    expect(res.remainingText).toBe('Ro');
  });

  it('commits remaining names on Enter submission', () => {
    const res = commitAllTagText('Rohan, Neha', ['Rahul', 'Priya']);
    expect(res.added).toEqual(['Rohan', 'Neha']);
    expect(res.nextTags).toEqual(['Rahul', 'Priya', 'Rohan', 'Neha']);
    expect(res.remainingText).toBe('');
  });

  it('deduplicates member names case-insensitively', () => {
    const { nextTags, added } = appendUniqueTags(['rahul', 'Priya', 'PRIYA'], ['Rahul']);
    expect(added).toEqual(['Priya']);
    expect(nextTags).toEqual(['Rahul', 'Priya']);
  });

  it('ignores empty or whitespace-only comma entries cleanly', () => {
    const res = processCommaTagInput(' ,  , ', ['Rahul']);
    expect(res.added).toEqual([]);
    expect(res.nextTags).toEqual(['Rahul']);
    expect(res.remainingText).toBe('');
  });
});
