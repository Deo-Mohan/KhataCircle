/**
 * KhataCircle — Comprehensive UPI Business Logic & Validation Engine
 * Strictly adheres to NPCI (National Payments Corporation of India) specifications:
 * 1. Zero spaces permitted anywhere (leading, trailing, or inside VPA)
 * 2. Exactly one '@' symbol separating handle and PSP bank identifier
 * 3. Username constraints: 2-50 chars, alphanumeric + dots/hyphens/underscores, no consecutive symbols
 * 4. PSP handle constraints: valid bank/PSP identifier (Google Pay, PhonePe, Paytm, BHIM, etc.)
 * 5. Deterministic URI scheme generation: upi://pay?pa=<vpa>&pn=<name>&am=<amount>&cu=INR&tn=<note>
 */

export interface UpiPspMetadata {
  handle: string;
  bankOrAppName: string;
  category: 'google_pay' | 'phonepe' | 'paytm' | 'bhim' | 'bank' | 'fintech' | 'other';
}

export const KNOWN_UPI_HANDLES: Record<string, UpiPspMetadata> = {
  // Google Pay
  okhdfcbank: { handle: 'okhdfcbank', bankOrAppName: 'Google Pay (HDFC Bank)', category: 'google_pay' },
  okaxis: { handle: 'okaxis', bankOrAppName: 'Google Pay (Axis Bank)', category: 'google_pay' },
  oksbi: { handle: 'oksbi', bankOrAppName: 'Google Pay (State Bank of India)', category: 'google_pay' },
  okicici: { handle: 'okicici', bankOrAppName: 'Google Pay (ICICI Bank)', category: 'google_pay' },

  // PhonePe
  ybl: { handle: 'ybl', bankOrAppName: 'PhonePe (Yes Bank)', category: 'phonepe' },
  ibl: { handle: 'ibl', bankOrAppName: 'PhonePe (ICICI Bank)', category: 'phonepe' },
  axl: { handle: 'axl', bankOrAppName: 'PhonePe (Axis Bank)', category: 'phonepe' },

  // Paytm
  paytm: { handle: 'paytm', bankOrAppName: 'Paytm Payments Bank', category: 'paytm' },

  // BHIM & NPCI
  upi: { handle: 'upi', bankOrAppName: 'BHIM / NPCI', category: 'bhim' },

  // Major Indian Banks
  sbi: { handle: 'sbi', bankOrAppName: 'State Bank of India', category: 'bank' },
  hdfcbank: { handle: 'hdfcbank', bankOrAppName: 'HDFC Bank', category: 'bank' },
  icici: { handle: 'icici', bankOrAppName: 'ICICI Bank', category: 'bank' },
  axisbank: { handle: 'axisbank', bankOrAppName: 'Axis Bank', category: 'bank' },
  kotak: { handle: 'kotak', bankOrAppName: 'Kotak Mahindra Bank', category: 'bank' },
  indus: { handle: 'indus', bankOrAppName: 'IndusInd Bank', category: 'bank' },
  federal: { handle: 'federal', bankOrAppName: 'Federal Bank', category: 'bank' },
  barodampay: { handle: 'barodampay', bankOrAppName: 'Bank of Baroda', category: 'bank' },
  pnb: { handle: 'pnb', bankOrAppName: 'Punjab National Bank', category: 'bank' },
  idfcfirst: { handle: 'idfcfirst', bankOrAppName: 'IDFC FIRST Bank', category: 'bank' },
  aubank: { handle: 'aubank', bankOrAppName: 'AU Small Finance Bank', category: 'bank' },
  yesbank: { handle: 'yesbank', bankOrAppName: 'Yes Bank', category: 'bank' },
  citi: { handle: 'citi', bankOrAppName: 'Citi Bank', category: 'bank' },
  postbank: { handle: 'postbank', bankOrAppName: 'India Post Payments Bank', category: 'bank' },

  // Popular Fintech & Neobanks
  jupiteraxis: { handle: 'jupiteraxis', bankOrAppName: 'Jupiter Money (Axis Bank)', category: 'fintech' },
  slice: { handle: 'slice', bankOrAppName: 'Slice UPI', category: 'fintech' },
  superyes: { handle: 'superyes', bankOrAppName: 'Super.money (Yes Bank)', category: 'fintech' },
  cred: { handle: 'cred', bankOrAppName: 'CRED UPI', category: 'fintech' },
  navi: { handle: 'navi', bankOrAppName: 'Navi UPI', category: 'fintech' },
  waaxis: { handle: 'waaxis', bankOrAppName: 'WhatsApp Pay (Axis Bank)', category: 'fintech' },
  airtel: { handle: 'airtel', bankOrAppName: 'Airtel Payments Bank', category: 'fintech' },
  freecharge: { handle: 'freecharge', bankOrAppName: 'Freecharge (Axis Bank)', category: 'fintech' },
  amazonpay: { handle: 'amazonpay', bankOrAppName: 'Amazon Pay', category: 'fintech' },
};

export interface UpiValidationResult {
  isValid: boolean;
  sanitizedUpiId: string;
  handle?: string;
  psp?: string;
  pspMetadata?: UpiPspMetadata;
  error?: string;
  errorCode?:
    | 'EMPTY'
    | 'CONTAINS_SPACES'
    | 'MISSING_AT'
    | 'MULTIPLE_AT'
    | 'HANDLE_TOO_SHORT'
    | 'HANDLE_TOO_LONG'
    | 'INVALID_HANDLE_FORMAT'
    | 'PSP_TOO_SHORT'
    | 'PSP_TOO_LONG'
    | 'INVALID_PSP_FORMAT';
}

/**
 * Strips all whitespace characters (spaces, tabs, newlines) and normalizes to lowercase.
 */
export function sanitizeUpiId(raw: string | null | undefined): string {
  if (!raw) return '';
  let clean = raw.trim().replace(/\s+/g, '').toLowerCase();
  // Strip URI scheme prefix if user accidentally pasted full URI
  if (clean.startsWith('upi://pay?pa=')) {
    clean = clean.replace('upi://pay?pa=', '').split('&')[0] || '';
  }
  return clean;
}

/**
 * Validates a UPI ID according to NPCI and banking rules.
 */
export function validateUpiId(raw: string | null | undefined): UpiValidationResult {
  if (!raw || !raw.trim()) {
    return {
      isValid: false,
      sanitizedUpiId: '',
      error: 'UPI ID cannot be empty.',
      errorCode: 'EMPTY',
    };
  }

  // Check if raw input contained any whitespace
  const hasWhitespace = /\s/.test(raw);
  const sanitized = sanitizeUpiId(raw);

  if (hasWhitespace) {
    return {
      isValid: false,
      sanitizedUpiId: sanitized,
      error: 'UPI ID cannot contain any spaces.',
      errorCode: 'CONTAINS_SPACES',
    };
  }

  if (!sanitized.includes('@')) {
    return {
      isValid: false,
      sanitizedUpiId: sanitized,
      error: "UPI ID must contain an '@' symbol separating your handle and bank (e.g. name@okhdfcbank).",
      errorCode: 'MISSING_AT',
    };
  }

  const parts = sanitized.split('@');
  if (parts.length > 2) {
    return {
      isValid: false,
      sanitizedUpiId: sanitized,
      error: "UPI ID cannot contain more than one '@' symbol.",
      errorCode: 'MULTIPLE_AT',
    };
  }

  const handle = parts[0] || '';
  const psp = parts[1] || '';

  // 1. Validate Username/Handle before '@'
  if (handle.length < 2) {
    return {
      isValid: false,
      sanitizedUpiId: sanitized,
      error: "Username before '@' must be at least 2 characters.",
      errorCode: 'HANDLE_TOO_SHORT',
    };
  }

  if (handle.length > 50) {
    return {
      isValid: false,
      sanitizedUpiId: sanitized,
      error: "Username before '@' cannot exceed 50 characters.",
      errorCode: 'HANDLE_TOO_LONG',
    };
  }

  // Handle allowed characters: letters, numbers, dot, hyphen, underscore
  // Must start and end with an alphanumeric character
  if (!/^[a-z0-9]/.test(handle)) {
    return {
      isValid: false,
      sanitizedUpiId: sanitized,
      error: "Username must start with a letter or number, not a symbol.",
      errorCode: 'INVALID_HANDLE_FORMAT',
    };
  }

  if (!/[a-z0-9]$/.test(handle)) {
    return {
      isValid: false,
      sanitizedUpiId: sanitized,
      error: "Username cannot end with a symbol (. - _).",
      errorCode: 'INVALID_HANDLE_FORMAT',
    };
  }

  if (!/^[a-z0-9._-]+$/.test(handle)) {
    return {
      isValid: false,
      sanitizedUpiId: sanitized,
      error: "Username can only contain letters, numbers, dots (.), hyphens (-), and underscores (_).",
      errorCode: 'INVALID_HANDLE_FORMAT',
    };
  }

  // Prevent consecutive symbols e.g. '..', '--', '__', '.-'
  if (/[._-]{2,}/.test(handle)) {
    return {
      isValid: false,
      sanitizedUpiId: sanitized,
      error: "Username cannot contain consecutive symbols (e.g. '..', '--').",
      errorCode: 'INVALID_HANDLE_FORMAT',
    };
  }

  // 2. Validate PSP Bank Handle after '@'
  if (psp.length < 2) {
    return {
      isValid: false,
      sanitizedUpiId: sanitized,
      error: "Bank handle after '@' is too short (e.g. @okhdfcbank, @paytm, @ybl).",
      errorCode: 'PSP_TOO_SHORT',
    };
  }

  if (psp.length > 30) {
    return {
      isValid: false,
      sanitizedUpiId: sanitized,
      error: "Bank handle after '@' cannot exceed 30 characters.",
      errorCode: 'PSP_TOO_LONG',
    };
  }

  // PSP must start with a letter and contain only alphanumeric chars or dot
  if (!/^[a-z][a-z0-9.]*$/.test(psp)) {
    return {
      isValid: false,
      sanitizedUpiId: sanitized,
      error: "Bank handle after '@' must start with a letter and contain only letters and numbers.",
      errorCode: 'INVALID_PSP_FORMAT',
    };
  }

  const pspMetadata = KNOWN_UPI_HANDLES[psp];

  return {
    isValid: true,
    sanitizedUpiId: sanitized,
    handle,
    psp,
    pspMetadata,
  };
}

/**
 * Builds an official NPCI-compliant UPI deep link string.
 * Form: upi://pay?pa=<vpa>&pn=<name>&am=<amount>&cu=INR&tn=<note>
 */
export function buildUpiUri(params: {
  upiId: string;
  payeeName?: string;
  amount?: number;
  note?: string;
  transactionRef?: string;
}): { uri: string | null; error?: string } {
  const validation = validateUpiId(params.upiId);
  if (!validation.isValid) {
    return { uri: null, error: validation.error };
  }

  const cleanVpa = encodeURIComponent(validation.sanitizedUpiId);
  const cleanName = encodeURIComponent((params.payeeName || 'KhataCircle Payee').trim());
  let uri = `upi://pay?pa=${cleanVpa}&pn=${cleanName}&cu=INR`;

  if (params.amount !== undefined && params.amount !== null) {
    const amt = typeof params.amount === 'number' ? params.amount : parseFloat(params.amount);
    if (isNaN(amt) || amt <= 0) {
      return { uri: null, error: 'Payment amount must be greater than zero.' };
    }
    // Limit to standard NPCI transaction threshold warning
    if (amt > 100000) {
      // Allowed but note NPCI standard single transaction cap is typically ₹1,00,000
    }
    uri += `&am=${amt.toFixed(2)}`;
  }

  if (params.note) {
    const cleanNote = encodeURIComponent(params.note.trim().slice(0, 80));
    uri += `&tn=${cleanNote}`;
  }

  if (params.transactionRef) {
    const cleanRef = encodeURIComponent(params.transactionRef.trim());
    uri += `&tr=${cleanRef}`;
  }

  return { uri, error: undefined };
}

/**
 * Returns suggested common PSP handles when typing
 */
export function getPopularPspHandles(): string[] {
  return ['okhdfcbank', 'okaxis', 'oksbi', 'okicici', 'paytm', 'ybl', 'ibl', 'axl', 'upi', 'sbi', 'icici', 'hdfcbank', 'kotak'];
}
