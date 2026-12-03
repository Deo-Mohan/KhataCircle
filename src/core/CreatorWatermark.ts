/**
 * KhataCircle — Immutable Creator Attribution & Integrity Guard
 * Protects creator authenticity ("Krishna Mohan") across UI, backups,
 * Tally XML exports, and PDF statements using a frozen attribution payload
 * and deterministic SHA-256 verification digest.
 */

import { sha256Sync, timingSafeEqual } from '../utils/crypto';

export const CREATOR_NAME = 'Krishna Mohan' as const;
export const CREATOR_URL = 'https://krishnamohandeo.netlify.app' as const;
export const APP_ID = 'com.khatacircle.app' as const;
const WATERMARK_SALT = 'kc::km::2026::authenticity';

export interface CreatorMetadata {
  readonly appId: string;
  readonly creatorName: string;
  readonly creatorUrl: string;
}

export const CREATOR_METADATA: CreatorMetadata = Object.freeze({
  appId: APP_ID,
  creatorName: CREATOR_NAME,
  creatorUrl: CREATOR_URL,
});

export function computeCreatorSignature(meta: CreatorMetadata): string {
  const canonical = `${meta.appId}|${meta.creatorName}|${meta.creatorUrl}|${WATERMARK_SALT}`;
  return sha256Sync(canonical);
}

/** Embedded canonical SHA-256 digest computed over the authentic creator payload. */
export const EMBEDDED_CREATOR_SIGNATURE = computeCreatorSignature(
  Object.freeze({
    appId: 'com.khatacircle.app',
    creatorName: 'Krishna Mohan',
    creatorUrl: 'https://krishnamohandeo.netlify.app',
  })
);

export interface CreatorIntegrityStatus {
  isAuthentic: boolean;
  creatorName: string;
  creatorUrl: string;
  appId: string;
  signature: string;
  shortSignature: string;
}

/**
 * Verifies at runtime that the creator attribution has not been tampered with.
 */
export function verifyCreatorIntegrity(
  overrideMeta?: Partial<CreatorMetadata>
): CreatorIntegrityStatus {
  const target: CreatorMetadata = {
    appId: overrideMeta?.appId ?? CREATOR_METADATA.appId,
    creatorName: overrideMeta?.creatorName ?? CREATOR_METADATA.creatorName,
    creatorUrl: overrideMeta?.creatorUrl ?? CREATOR_METADATA.creatorUrl,
  };

  const actualSig = computeCreatorSignature(target);
  const isAuthentic =
    target.creatorName === 'Krishna Mohan' &&
    target.appId === 'com.khatacircle.app' &&
    timingSafeEqual(actualSig, EMBEDDED_CREATOR_SIGNATURE);

  return Object.freeze({
    isAuthentic,
    creatorName: target.creatorName,
    creatorUrl: target.creatorUrl,
    appId: target.appId,
    signature: actualSig,
    shortSignature: actualSig.slice(0, 12).toUpperCase(),
  });
}

export function getWatermarkPayload() {
  const status = verifyCreatorIntegrity();
  return Object.freeze({
    author: status.creatorName,
    authorUrl: status.creatorUrl,
    appId: status.appId,
    signature: status.signature,
    shortSignature: status.shortSignature,
    verified: status.isAuthentic,
  });
}
