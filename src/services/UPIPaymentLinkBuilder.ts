/**
 * KhataCircle — UPI Payment Link Builder
 * Presentation helper that builds standard NPCI `upi://pay` deep links.
 *
 * CRITICAL RULE:
 * KhataCircle NEVER marks a settlement as paid merely because a UPI link was opened.
 * Opening a link initiates an external intent; payment reconciliation requires explicit user action.
 */

import { SettlementInstruction } from './SettlementEngine';
import {
  validateUpiId,
  sanitizeUpiId,
  buildUpiUri,
  UpiValidationResult,
  KNOWN_UPI_HANDLES,
  getPopularPspHandles,
} from '../utils/upi';

export {
  validateUpiId,
  sanitizeUpiId,
  buildUpiUri,
  UpiValidationResult,
  KNOWN_UPI_HANDLES,
  getPopularPspHandles,
};

export interface UPIPaymentDetails {
  payeeUpiId: string;
  payeeName: string;
  amountRupees: number;
  note?: string;
}

export class UPIPaymentLinkBuilder {
  /**
   * Validates Indian UPI Virtual Payment Address (VPA) format.
   * e.g. user@okhdfcbank, 9876543210@paytm, name@sbi
   * Enforces zero spaces, valid handle, and valid PSP.
   */
  static isValidUPIId(vpa: string | null | undefined): boolean {
    if (!vpa) return false;
    const res = validateUpiId(vpa);
    return res.isValid;
  }

  /**
   * Sanitizes a UPI string by removing all whitespace and lowercasing.
   */
  static sanitizeUPIId(vpa: string | null | undefined): string {
    return sanitizeUpiId(vpa);
  }

  /**
   * Full validation with error diagnosis.
   */
  static validateUPIId(vpa: string | null | undefined): UpiValidationResult {
    return validateUpiId(vpa);
  }

  /**
   * Constructs an NPCI-compliant `upi://pay` URI from a settlement instruction.
   *
   * @returns standard deep-link URI or null if payee has no valid UPI ID.
   */
  static buildUPILink(
    instruction: SettlementInstruction,
    payeeUpiId?: string,
    payeeName?: string
  ): string | null {
    if (!payeeUpiId) return null;
    const { uri } = buildUpiUri({
      upiId: payeeUpiId,
      payeeName: payeeName || 'KhataCircle Member',
      amount: instruction.amountRupees,
      note: instruction.note || 'KhataCircle Settlement',
    });
    return uri;
  }
}
