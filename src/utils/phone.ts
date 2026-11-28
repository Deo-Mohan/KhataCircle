/**
 * KhataCircle — Phone Number Business Logic & Normalization
 * Standard Indian mobile number specifications:
 * 1. 10 digits
 * 2. Starts with 6, 7, 8, or 9 (TRAI / DoT mobile allocation series)
 * 3. Strips '+91', '91', leading '0', spaces, hyphens, and brackets
 */

export function sanitizeIndianPhoneNumber(phone: string | null | undefined): string {
  if (!phone) return '';
  let clean = phone.replace(/[\s\-().]/g, '');
  if (clean.startsWith('+91')) {
    clean = clean.slice(3);
  } else if (clean.startsWith('91') && clean.length === 12) {
    clean = clean.slice(2);
  } else if (clean.startsWith('0') && clean.length === 11) {
    clean = clean.slice(1);
  }
  return clean;
}

export function validateIndianPhoneNumber(phone: string | null | undefined): {
  isValid: boolean;
  sanitizedPhone: string;
  error?: string;
} {
  if (!phone || !phone.trim()) {
    return { isValid: true, sanitizedPhone: '' }; // optional field
  }

  const sanitized = sanitizeIndianPhoneNumber(phone);

  if (sanitized.length !== 10) {
    return {
      isValid: false,
      sanitizedPhone: sanitized,
      error: `Mobile number must be exactly 10 digits (received ${sanitized.length} digits).`,
    };
  }

  if (!/^[6-9]/.test(sanitized)) {
    return {
      isValid: false,
      sanitizedPhone: sanitized,
      error: 'Indian mobile numbers must start with 6, 7, 8, or 9.',
    };
  }

  if (!/^\d{10}$/.test(sanitized)) {
    return {
      isValid: false,
      sanitizedPhone: sanitized,
      error: 'Mobile number can only contain numeric digits.',
    };
  }

  return {
    isValid: true,
    sanitizedPhone: sanitized,
  };
}
