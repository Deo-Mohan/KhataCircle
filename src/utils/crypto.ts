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

function stringToUtf8Bytes(input: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(input);
  }
  const utf8: number[] = [];
  for (let i = 0; i < input.length; i++) {
    let charcode = input.charCodeAt(i);
    if (charcode < 0x80) utf8.push(charcode);
    else if (charcode < 0x800) {
      utf8.push(0xc0 | (charcode >> 6), 0x80 | (charcode & 0x3f));
    } else if (charcode < 0xd800 || charcode >= 0xe000) {
      utf8.push(0xe0 | (charcode >> 12), 0x80 | ((charcode >> 6) & 0x3f), 0x80 | (charcode & 0x3f));
    } else {
      i++;
      charcode = 0x10000 + (((charcode & 0x3ff) << 10) | (input.charCodeAt(i) & 0x3ff));
      utf8.push(
        0xf0 | (charcode >> 18),
        0x80 | ((charcode >> 12) & 0x3f),
        0x80 | ((charcode >> 6) & 0x3f),
        0x80 | (charcode & 0x3f)
      );
    }
  }
  return new Uint8Array(utf8);
}

/**
 * Pure JS SHA-256 fallback for runtimes without WebCrypto (e.g. Android Hermes)
 */
function sha256PureJs(bytes: Uint8Array): string {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000) >>> 0, false);

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }

    let a = H[0]!, b = H[1]!, c = H[2]!, d = H[3]!, e = H[4]!, f = H[5]!, g = H[6]!, h = H[7]!;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i]! + w[i]!) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0]! + a) >>> 0;
    H[1] = (H[1]! + b) >>> 0;
    H[2] = (H[2]! + c) >>> 0;
    H[3] = (H[3]! + d) >>> 0;
    H[4] = (H[4]! + e) >>> 0;
    H[5] = (H[5]! + f) >>> 0;
    H[6] = (H[6]! + g) >>> 0;
    H[7] = (H[7]! + h) >>> 0;
  }

  return Array.from(H)
    .map(val => val.toString(16).padStart(8, '0'))
    .join('');
}

const PBKDF2_ITERATIONS = 100_000;
const PURE_JS_ITERATIONS = 10_000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

async function legacyHashPin(pin: string, salt: string): Promise<string> {
  const data = stringToUtf8Bytes(`${salt}:${pin}:khatacircle_secure_salt`);
  if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle) {
    try {
      const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data as BufferSource);
      return bytesToHex(new Uint8Array(hashBuffer));
    } catch {
      // Fallback below
    }
  }
  return sha256PureJs(data);
}

function iteratedSha256PureJs(pin: string, salt: string, iterations: number): string {
  let current = `${salt}:${pin}:khatacircle_secure_salt`;
  let digest = '';
  for (let i = 0; i < iterations; i++) {
    digest = sha256PureJs(stringToUtf8Bytes(current));
    current = `${salt}:${digest}:${i}`;
  }
  return `iter$${iterations}$${digest}`;
}

/**
 * Hash a numeric PIN with a secure salt using PBKDF2-SHA256 (100,000 iterations)
 * when Web Crypto is available, or iterated SHA-256 (10,000 rounds) in pure JS.
 * The plain PIN is NEVER stored in cleartext.
 */
export async function hashPin(pin: string, salt: string): Promise<string> {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.crypto &&
    globalThis.crypto.subtle &&
    typeof globalThis.crypto.subtle.importKey === 'function' &&
    typeof globalThis.crypto.subtle.deriveBits === 'function'
  ) {
    try {
      const keyMaterial = await globalThis.crypto.subtle.importKey(
        'raw',
        stringToUtf8Bytes(`${pin}:khatacircle_secure_salt`) as BufferSource,
        'PBKDF2',
        false,
        ['deriveBits']
      );
      const derivedBits = await globalThis.crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: stringToUtf8Bytes(salt) as BufferSource,
          iterations: PBKDF2_ITERATIONS,
          hash: 'SHA-256',
        },
        keyMaterial,
        256
      );
      return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToHex(new Uint8Array(derivedBits))}`;
    } catch {
      // Fallback below
    }
  }

  return iteratedSha256PureJs(pin, salt, PURE_JS_ITERATIONS);
}

/**
 * Verify a PIN against a stored hash (supports PBKDF2, iterated SHA-256, and legacy single-pass hashes).
 * Returns whether it matched and whether the stored hash should be upgraded to the latest KDF format.
 */
export async function verifyPinHash(
  pin: string,
  salt: string,
  storedHash: string
): Promise<{ valid: boolean; needsUpgrade: boolean }> {
  if (storedHash.startsWith('pbkdf2$')) {
    const calculated = await hashPin(pin, salt);
    return { valid: timingSafeEqual(storedHash, calculated), needsUpgrade: false };
  }
  if (storedHash.startsWith('iter$')) {
    const parts = storedHash.split('$');
    const rounds = Math.max(1000, Math.min(200_000, parseInt(parts[1] || String(PURE_JS_ITERATIONS), 10) || PURE_JS_ITERATIONS));
    const calculated = iteratedSha256PureJs(pin, salt, rounds);
    const valid = timingSafeEqual(storedHash, calculated);
    const canUpgradeToPbkdf2 =
      typeof globalThis !== 'undefined' &&
      Boolean(globalThis.crypto?.subtle?.deriveBits);
    return { valid, needsUpgrade: valid && canUpgradeToPbkdf2 };
  }
  const legacyCalculated = await legacyHashPin(pin, salt);
  const valid = timingSafeEqual(storedHash, legacyCalculated);
  return { valid, needsUpgrade: valid };
}

/**
 * Synchronous SHA-256 hex digest for integrity signatures and watermarking.
 */
export function sha256Sync(input: string): string {
  return sha256PureJs(stringToUtf8Bytes(input));
}

/**
 * Constant-time string comparison to prevent timing attacks
 */
export function timingSafeEqual(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let result = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    result |= ca ^ cb;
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

