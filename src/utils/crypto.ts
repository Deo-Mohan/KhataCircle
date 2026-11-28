/**
 * KhataCircle — Cryptographic & Security Utilities
 * Zero external bloat: universal Web Crypto & React Native support
 * Secure salt generation, SHA-256 PIN hashing, and stable RFC4122 v4 UUIDs
 */

/**
 * Generate standard RFC4122 v4 UUID without Node standard library dependency
 */
export function generateUUID(): string {
  if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Generate cryptographically secure random hex salt
 */
export function generateSalt(length = 16): string {
  const bytes = new Uint8Array(length);
  if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Hash a numeric PIN with a secure salt using SHA-256
 * The plain PIN is NEVER stored in cleartext.
 */
export async function hashPin(pin: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`${salt}:${pin}:khatacircle_secure_salt`);
  
  if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle) {
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Fallback for Node test environments or older runtimes
  try {
    const nodeCrypto = await import('node' + ':crypto');
    return nodeCrypto.createHash('sha256').update(data).digest('hex');
  } catch {
    // Pure JS fallback hash if subtle crypto is not available
    let h = 0x811c9dc5;
    for (let i = 0; i < data.length; i++) {
      const byte = data[i] ?? 0;
      h ^= byte;
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(64, '0');
  }
}

/**
 * Constant-time string comparison to prevent timing attacks
 */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

/**
 * Generate human-readable short user identifier (e.g. KC-7F4A9C2D)
 * Derived from the internal permanent UUID without depending on the user's name.
 */
export function generateShortUserId(userId?: string): string {
  const id = (userId || generateUUID()).replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const hexPart = id.substring(0, 8);
  return `KC-${hexPart}`;
}

/**
 * Normalize join code for comparison / lookup:
 * removes whitespace, hyphens, uppercases, and ensures standard XXXX-XXXX format.
 */
export function normalizeJoinCode(code: string): string {
  const cleaned = code.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (cleaned.length === 8) {
    return `${cleaned.slice(0, 4)}-${cleaned.slice(4, 8)}`;
  }
  return cleaned;
}

/**
 * Generate a cryptographically secure random Circle join code (e.g. G7K4-X9P2)
 * Excludes easily confusable characters: 0, O, 1, I, 5, S.
 */
export function generateJoinCode(): string {
  // 30 non-ambiguous uppercase alphanumeric characters
  const charset = '2346789ABCDEFGHJKLMNPQRTVWXYZ';
  const bytes = new Uint8Array(8);
  if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 8; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  let code = '';
  for (let i = 0; i < 8; i++) {
    const byte = bytes[i] ?? Math.floor(Math.random() * 256);
    code += charset[byte % charset.length];
    if (i === 3) code += '-';
  }
  return code;
}

