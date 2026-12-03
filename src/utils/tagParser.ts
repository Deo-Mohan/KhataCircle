/**
 * KhataCircle — Tag / Member Pill Parsing Utilities
 * Converts comma-separated text or submitted strings into deduplicated tag arrays.
 */

export interface CommitTagResult {
  nextTags: string[];
  added: string[];
  remainingText: string;
}

/**
 * Appends candidate tag strings onto `existingTags`, preserving case-insensitive uniqueness
 * by default.
 */
export function appendUniqueTags(
  candidates: string[],
  existingTags: string[],
  allowDuplicates = false
): { nextTags: string[]; added: string[] } {
  const nextTags = [...existingTags];
  const added: string[] = [];

  for (const raw of candidates) {
    const clean = raw.trim();
    if (!clean) continue;

    if (!allowDuplicates) {
      const exists = nextTags.some((t) => t.toLowerCase() === clean.toLowerCase());
      if (exists) continue;
    }

    nextTags.push(clean);
    added.push(clean);
  }

  return { nextTags, added };
}

/**
 * Processes live `onChangeText` input for comma delimiters.
 * Every segment followed by `,` becomes a committed pill immediately,
 * while the trailing segment after the last `,` stays editable in the input box.
 */
export function processCommaTagInput(
  text: string,
  existingTags: string[],
  allowDuplicates = false
): CommitTagResult {
  if (!text.includes(',')) {
    return {
      nextTags: existingTags,
      added: [],
      remainingText: text,
    };
  }

  const parts = text.split(',');
  const segmentsToCommit = parts.slice(0, -1);
  const trailing = (parts[parts.length - 1] ?? '').replace(/^\s+/, '');

  const { nextTags, added } = appendUniqueTags(
    segmentsToCommit,
    existingTags,
    allowDuplicates
  );

  return {
    nextTags,
    added,
    remainingText: trailing,
  };
}

/**
 * Commits all pending text (splitting any commas inside it) on Enter / submit.
 */
export function commitAllTagText(
  text: string,
  existingTags: string[],
  allowDuplicates = false
): CommitTagResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      nextTags: existingTags,
      added: [],
      remainingText: '',
    };
  }

  const segments = trimmed.split(',');
  const { nextTags, added } = appendUniqueTags(segments, existingTags, allowDuplicates);

  return {
    nextTags,
    added,
    remainingText: '',
  };
}
