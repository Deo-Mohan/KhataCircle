import { describe, it, expect, beforeEach } from 'vitest';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';
import { MockRemoteSyncProvider } from '../src/services/SupabaseClient';
import {
  validateUpiId,
  sanitizeUpiId,
  buildUpiUri,
  KNOWN_UPI_HANDLES,
} from '../src/utils/upi';
import { validateIndianPhoneNumber, sanitizeIndianPhoneNumber } from '../src/utils/phone';
import { UPIPaymentLinkBuilder } from '../src/services/UPIPaymentLinkBuilder';

describe('KhataCircle — UPI ID & Financial Business Logic', () => {
  let app: KhataCircleApp;

  beforeEach(async () => {
    app = new KhataCircleApp();
    await app.initialize({
      dbAdapter: new MemoryDatabaseAdapter(),
      remoteProvider: new MockRemoteSyncProvider(),
      initialOnlineStatus: 'offline',
    });
  });

  describe('1. UPI Sanitization & Normalization', () => {
    it('strips all spaces (internal, leading, trailing) and lowercases', () => {
      expect(sanitizeUpiId('  rahul.sharma @ okhdfcbank  ')).toBe('rahul.sharma@okhdfcbank');
      expect(sanitizeUpiId('Rahul @ PAYTM')).toBe('rahul@paytm');
      expect(sanitizeUpiId('98765 43210 @ ybl')).toBe('9876543210@ybl');
      expect(sanitizeUpiId('upi://pay?pa=shop@upi&pn=Shop')).toBe('shop@upi');
      expect(sanitizeUpiId('')).toBe('');
      expect(sanitizeUpiId(null)).toBe('');
      expect(sanitizeUpiId(undefined)).toBe('');
    });
  });

  describe('2. Strict UPI ID Validation (Zero Spaces & NPCI Rules)', () => {
    it('rejects any UPI ID containing spaces with CONTAINS_SPACES', () => {
      const res1 = validateUpiId('rahul @okhdfcbank');
      expect(res1.isValid).toBe(false);
      expect(res1.errorCode).toBe('CONTAINS_SPACES');
      expect(res1.error).toContain('cannot contain any spaces');

      const res2 = validateUpiId(' rahul@okhdfcbank');
      expect(res2.isValid).toBe(false);
      expect(res2.errorCode).toBe('CONTAINS_SPACES');

      const res3 = validateUpiId('rahul@ okhdfcbank');
      expect(res3.isValid).toBe(false);
      expect(res3.errorCode).toBe('CONTAINS_SPACES');
    });

    it('rejects missing or multiple @ symbols', () => {
      const resMissing = validateUpiId('rahulokhdfcbank');
      expect(resMissing.isValid).toBe(false);
      expect(resMissing.errorCode).toBe('MISSING_AT');

      const resMultiple = validateUpiId('rahul@ok@hdfcbank');
      expect(resMultiple.isValid).toBe(false);
      expect(resMultiple.errorCode).toBe('MULTIPLE_AT');
    });

    it('enforces username rules before @', () => {
      // Too short (< 2 chars)
      const resShort = validateUpiId('a@okhdfcbank');
      expect(resShort.isValid).toBe(false);
      expect(resShort.errorCode).toBe('HANDLE_TOO_SHORT');

      // Cannot start or end with a symbol
      const resStartDot = validateUpiId('.rahul@okhdfcbank');
      expect(resStartDot.isValid).toBe(false);
      expect(resStartDot.errorCode).toBe('INVALID_HANDLE_FORMAT');

      const resEndDot = validateUpiId('rahul.@okhdfcbank');
      expect(resEndDot.isValid).toBe(false);
      expect(resEndDot.errorCode).toBe('INVALID_HANDLE_FORMAT');

      const resStartHyphen = validateUpiId('-rahul@okhdfcbank');
      expect(resStartHyphen.isValid).toBe(false);

      // No consecutive symbols
      const resDoubleDot = validateUpiId('rahul..sharma@okhdfcbank');
      expect(resDoubleDot.isValid).toBe(false);
      expect(resDoubleDot.errorCode).toBe('INVALID_HANDLE_FORMAT');

      const resDotHyphen = validateUpiId('rahul.-sharma@okhdfcbank');
      expect(resDotHyphen.isValid).toBe(false);
    });

    it('enforces bank/PSP handle rules after @', () => {
      // Too short (< 2 chars)
      const resPspShort = validateUpiId('rahul@a');
      expect(resPspShort.isValid).toBe(false);
      expect(resPspShort.errorCode).toBe('PSP_TOO_SHORT');

      // Must start with a letter
      const resNumStart = validateUpiId('rahul@123');
      expect(resNumStart.isValid).toBe(false);
      expect(resNumStart.errorCode).toBe('INVALID_PSP_FORMAT');
    });

    it('accepts valid Indian UPI VPAs and identifies PSP metadata', () => {
      const testCases = [
        { vpa: 'rahul.sharma@okhdfcbank', psp: 'okhdfcbank', category: 'google_pay' },
        { vpa: '9876543210@paytm', psp: 'paytm', category: 'paytm' },
        { vpa: 'kirana-store_1@ybl', psp: 'ybl', category: 'phonepe' },
        { vpa: 'merchant@upi', psp: 'upi', category: 'bhim' },
        { vpa: 'user123@sbi', psp: 'sbi', category: 'bank' },
        { vpa: 'shop.owner@icici', psp: 'icici', category: 'bank' },
      ];

      for (const tc of testCases) {
        const res = validateUpiId(tc.vpa);
        expect(res.isValid).toBe(true);
        expect(res.sanitizedUpiId).toBe(tc.vpa);
        expect(res.psp).toBe(tc.psp);
        if (KNOWN_UPI_HANDLES[tc.psp]) {
          expect(res.pspMetadata?.category).toBe(tc.category);
        }
      }
    });
  });

  describe('3. URI Scheme & Deep Link Generation', () => {
    it('constructs an NPCI-compliant upi://pay URI with encoded parameters', () => {
      const res = buildUpiUri({
        upiId: 'rahul@okhdfcbank',
        payeeName: 'Rahul Sharma & Sons',
        amount: 450.5,
        note: 'Settlement for Dinner & Snacks',
      });

      expect(res.uri).toBeDefined();
      expect(res.uri).toContain('upi://pay?');
      expect(res.uri).toContain('pa=rahul%40okhdfcbank');
      expect(res.uri).toContain('pn=Rahul%20Sharma%20%26%20Sons');
      expect(res.uri).toContain('am=450.50');
      expect(res.uri).toContain('cu=INR');
      expect(res.uri).toContain('tn=Settlement%20for%20Dinner%20%26%20Snacks');
    });

    it('rejects building URI with invalid UPI ID or zero/negative amount', () => {
      const invalidVpa = buildUpiUri({
        upiId: 'invalid vpa with space@bank',
        amount: 100,
      });
      expect(invalidVpa.uri).toBeNull();
      expect(invalidVpa.error).toContain('space');

      const negativeAmt = buildUpiUri({
        upiId: 'valid@okhdfcbank',
        amount: -50,
      });
      expect(negativeAmt.uri).toBeNull();
      expect(negativeAmt.error).toContain('greater than zero');
    });

    it('integrates cleanly with UPIPaymentLinkBuilder helper class', () => {
      expect(UPIPaymentLinkBuilder.isValidUPIId('user@okhdfcbank')).toBe(true);
      expect(UPIPaymentLinkBuilder.isValidUPIId('user @okhdfcbank')).toBe(false);
      expect(UPIPaymentLinkBuilder.isValidUPIId('invalid')).toBe(false);

      const link = UPIPaymentLinkBuilder.buildUPILink(
        {
          fromProfileId: 'user-1',
          toProfileId: 'user-2',
          amountPaise: 150000,
          amountRupees: 1500,
          currency: 'INR',
          note: 'Trip share',
        },
        'rohan@ybl',
        'Rohan Verma'
      );

      expect(link).toBeDefined();
      expect(link).toContain('pa=rohan%40ybl');
      expect(link).toContain('am=1500.00');
    });
  });

  describe('4. Profile Repository UPI Business Logic & Validation', () => {
    it('saves valid space-free UPI ID to local profile', async () => {
      const profile = await app.profileRepo.createOfflineProfile('Store Owner');

      const updated = await app.profileRepo.updateProfile({
        id: profile.id,
        upiId: 'shop.owner@okhdfcbank',
      });

      expect(updated.upiId).toBe('shop.owner@okhdfcbank');

      const reloaded = await app.profileRepo.getProfile();
      expect(reloaded?.upiId).toBe('shop.owner@okhdfcbank');
    });

    it('rejects saving a UPI ID that contains spaces or invalid syntax', async () => {
      const profile = await app.profileRepo.createOfflineProfile('Store Owner');

      await expect(
        app.profileRepo.updateProfile({
          id: profile.id,
          upiId: 'shop owner@okhdfcbank',
        })
      ).rejects.toThrow(/space/i);

      await expect(
        app.profileRepo.updateProfile({
          id: profile.id,
          upiId: '.invalid@okhdfcbank',
        })
      ).rejects.toThrow(/start with a letter or number/i);
    });

    it('allows clearing/resetting UPI ID with empty string', async () => {
      const profile = await app.profileRepo.createOfflineProfile('Store Owner');

      await app.profileRepo.updateProfile({
        id: profile.id,
        upiId: 'valid@okhdfcbank',
      });

      let reloaded = await app.profileRepo.getProfile();
      expect(reloaded?.upiId).toBe('valid@okhdfcbank');

      await app.profileRepo.updateProfile({
        id: profile.id,
        upiId: '',
      });

      reloaded = await app.profileRepo.getProfile();
      expect(reloaded?.upiId).toBeNull();
    });
  });

  describe('5. Indian Phone Number Business Logic & Normalization', () => {
    it('sanitizes mobile numbers stripping +91, 0, spaces, and hyphens', () => {
      expect(sanitizeIndianPhoneNumber('+91 98765-43210')).toBe('9876543210');
      expect(sanitizeIndianPhoneNumber('09876543210')).toBe('9876543210');
      expect(sanitizeIndianPhoneNumber('919876543210')).toBe('9876543210');
      expect(sanitizeIndianPhoneNumber('(98765) 43210')).toBe('9876543210');
    });

    it('validates 10-digit format starting with 6, 7, 8, or 9', () => {
      const valid = validateIndianPhoneNumber('+91 98765 43210');
      expect(valid.isValid).toBe(true);
      expect(valid.sanitizedPhone).toBe('9876543210');

      const valid7 = validateIndianPhoneNumber('7012345678');
      expect(valid7.isValid).toBe(true);

      const invalidStart = validateIndianPhoneNumber('5012345678');
      expect(invalidStart.isValid).toBe(false);
      expect(invalidStart.error).toContain('start with 6, 7, 8, or 9');

      const invalidLength = validateIndianPhoneNumber('987654321');
      expect(invalidLength.isValid).toBe(false);
      expect(invalidLength.error).toContain('10 digits');
    });
  });
});
