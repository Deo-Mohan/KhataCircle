/**
 * KhataCircle — Centralized Business Logic & Frontend Validators
 * Pure validation helpers used across forms and services for inline validation,
 * split reconciliation, duplicate detection, and diagnostic sanitization.
 */

import { validateIndianPhoneNumber } from './phone';
import { validateUpiId } from './upi';
import { toPaise } from './money';
import { Customer, SplitType } from '../types/index';

export interface ValidationResult {
  isValid: boolean;
  error?: string;
}

export const DEFAULT_MAX_AMOUNT_RUPEES = 10_000_000; // ₹1,00,00,000

/**
 * Validates that a required text field is non-empty after trimming.
 */
export function validateRequiredText(
  value: string,
  fieldLabel = 'Field',
  minLength = 1,
  maxLength = 120
): ValidationResult {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length < minLength) {
    return {
      isValid: false,
      error: `${fieldLabel} is required.`,
    };
  }
  if (trimmed.length > maxLength) {
    return {
      isValid: false,
      error: `${fieldLabel} must be ${maxLength} characters or fewer.`,
    };
  }
  return { isValid: true };
}

/**
 * Validates monetary amount input (> 0, max cap, max 2 decimal places).
 */
export function validateAmountInput(
  rawAmount: string | number,
  options?: {
    min?: number;
    max?: number;
    maxDecimals?: number;
    label?: string;
  }
): ValidationResult & { numericValue?: number } {
  const min = options?.min ?? 0.01;
  const max = options?.max ?? DEFAULT_MAX_AMOUNT_RUPEES;
  const maxDecimals = options?.maxDecimals ?? 2;
  const label = options?.label ?? 'Amount';

  const rawStr = typeof rawAmount === 'number' ? rawAmount.toString() : rawAmount.trim();
  if (!rawStr) {
    return { isValid: false, error: `Please enter a valid ${label.toLowerCase()}.` };
  }

  const decimalRegex = new RegExp(`^\\d+(\\.\\d{1,${maxDecimals}})?$`);
  if (!decimalRegex.test(rawStr)) {
    return {
      isValid: false,
      error: `${label} must be a positive number with at most ${maxDecimals} decimal places.`,
    };
  }

  const parsed = Number(rawStr);
  if (!Number.isFinite(parsed) || parsed < min) {
    return {
      isValid: false,
      error: `${label} must be greater than zero.`,
    };
  }

  if (parsed > max) {
    return {
      isValid: false,
      error: `${label} cannot exceed ₹${max.toLocaleString('en-IN')}.`,
    };
  }

  return {
    isValid: true,
    numericValue: Math.round(parsed * 100) / 100,
  };
}

/**
 * Validates optional Indian phone number when non-empty.
 */
export function validateOptionalPhone(rawPhone: string): ValidationResult & { sanitizedPhone?: string } {
  const trimmed = rawPhone.trim();
  if (!trimmed) {
    return { isValid: true, sanitizedPhone: undefined };
  }
  const res = validateIndianPhoneNumber(trimmed);
  return {
    isValid: res.isValid,
    error: res.error,
    sanitizedPhone: res.sanitizedPhone,
  };
}

/**
 * Validates optional UPI ID when non-empty.
 */
export function validateOptionalUpi(rawUpi: string): ValidationResult & { sanitizedUpiId?: string } {
  const trimmed = rawUpi.trim();
  if (!trimmed) {
    return { isValid: true, sanitizedUpiId: undefined };
  }
  const res = validateUpiId(trimmed);
  return {
    isValid: res.isValid,
    error: res.error,
    sanitizedUpiId: res.sanitizedUpiId,
  };
}

/**
 * Validates split allocation reconciliation:
 * - 'equal': requires at least 1 participant
 * - 'custom': sum of custom amounts === totalAmount (exact paise)
 * - 'percentage': sum of percentages === 100 (within 0.01% rounding tolerance)
 */
export function validateSplitReconciliation(params: {
  splitType: SplitType;
  totalAmount: number;
  selectedParticipantIds: string[];
  customShares?: Record<string, string>;
  percentages?: Record<string, string>;
}): ValidationResult {
  const { splitType, totalAmount, selectedParticipantIds, customShares = {}, percentages = {} } = params;

  if (selectedParticipantIds.length === 0) {
    return { isValid: false, error: 'Select at least 1 participant for the split.' };
  }

  if (splitType === 'custom') {
    const totalPaise = toPaise(totalAmount);
    let allocatedPaise = 0;
    for (const id of selectedParticipantIds) {
      const val = Number((customShares[id] || '').trim());
      if (!Number.isFinite(val) || val < 0) {
        return { isValid: false, error: 'Custom split amounts cannot be negative.' };
      }
      allocatedPaise += toPaise(val);
    }
    if (allocatedPaise !== totalPaise) {
      const diffRupees = ((totalPaise - allocatedPaise) / 100).toFixed(2);
      return {
        isValid: false,
        error: `Custom split sum must match ₹${totalAmount.toFixed(2)} (difference: ₹${diffRupees}).`,
      };
    }
  }

  if (splitType === 'percentage') {
    let pctSum = 0;
    for (const id of selectedParticipantIds) {
      const val = Number((percentages[id] || '').trim());
      if (!Number.isFinite(val) || val < 0) {
        return { isValid: false, error: 'Percentages cannot be negative.' };
      }
      pctSum += val;
    }
    if (Math.abs(pctSum - 100) > 0.01) {
      return {
        isValid: false,
        error: `Percentages must total 100% (currently ${pctSum.toFixed(1)}%).`,
      };
    }
  }

  return { isValid: true };
}

/**
 * Checks if a normalized phone number already belongs to another customer.
 */
export function findDuplicateCustomerByPhone(
  customers: Customer[],
  phoneNumber: string,
  excludeCustomerId?: string
): Customer | undefined {
  const digits = phoneNumber.replace(/\D/g, '').slice(-10);
  if (digits.length < 10) return undefined;
  return customers.find((c) => {
    if (excludeCustomerId && c.id === excludeCustomerId) return false;
    const cDigits = (c.phoneNumber || '').replace(/\D/g, '').slice(-10);
    return cDigits.length === 10 && cDigits === digits;
  });
}

/**
 * Returns duplicate member names (case-insensitive) within a list.
 */
export function findDuplicateMemberNames(names: string[]): string[] {
  const seen = new Set<string>();
  const duplicates: string[] = [];
  for (const name of names) {
    const clean = name.trim();
    const key = clean.toLowerCase();
    if (!key) continue;
    if (seen.has(key)) {
      duplicates.push(clean);
    } else {
      seen.add(key);
    }
  }
  return duplicates;
}

const SENSITIVE_KEY_PATTERN = /(pin|hash|salt|upi|email|phone|token|secret|password)/i;

/**
 * Redacts sensitive fields from objects before logging diagnostics.
 */
export function sanitizeDiagnosticPayload<T>(payload: T): T {
  if (payload === null || payload === undefined || typeof payload !== 'object') {
    return payload;
  }
  if (Array.isArray(payload)) {
    return payload.map((item) => sanitizeDiagnosticPayload(item)) as unknown as T;
  }
  const copy: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(payload as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      copy[key] = '[REDACTED]';
    } else if (val && typeof val === 'object') {
      copy[key] = sanitizeDiagnosticPayload(val);
    } else {
      copy[key] = val;
    }
  }
  return copy as T;
}
