/**
 * KhataCircle — Precision Monetary Arithmetic Utility
 * Strictly uses integer minor units (paise/cents) internally to prevent floating-point drift.
 */

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'SAR' | 'SGD' | 'JPY';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  name: string;
  grouping: 'indian' | 'standard';
  decimals: number;
}

export const SUPPORTED_CURRENCIES: CurrencyConfig[] = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', grouping: 'indian', decimals: 2 },
  { code: 'USD', symbol: '$', name: 'US Dollar', grouping: 'standard', decimals: 2 },
  { code: 'EUR', symbol: '€', name: 'Euro', grouping: 'standard', decimals: 2 },
  { code: 'GBP', symbol: '£', name: 'British Pound', grouping: 'standard', decimals: 2 },
  { code: 'AED', symbol: 'AED ', name: 'UAE Dirham', grouping: 'standard', decimals: 2 },
  { code: 'SAR', symbol: 'SAR ', name: 'Saudi Riyal', grouping: 'standard', decimals: 2 },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', grouping: 'standard', decimals: 2 },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', grouping: 'standard', decimals: 0 },
];

export function isSupportedCurrency(code: string): code is CurrencyCode {
  return SUPPORTED_CURRENCIES.some((c) => c.code === code);
}

let activeCurrencyCode: CurrencyCode = 'INR';

export function setActiveCurrencyCode(code: CurrencyCode): void {
  activeCurrencyCode = isSupportedCurrency(code) ? code : 'INR';
}

export function getActiveCurrency(): CurrencyConfig {
  return SUPPORTED_CURRENCIES.find((c) => c.code === activeCurrencyCode) || SUPPORTED_CURRENCIES[0]!;
}

export function getCurrencySymbol(): string {
  return getActiveCurrency().symbol.trim();
}

export interface FormattedBalance {
  amountRupees: number;
  amountPaise: number;
  direction: 'receive' | 'pay' | 'settled';
  label: string; // "₹500 to receive", "₹300 to pay", "Settled up"
  badgeColorKey: 'asset' | 'liability' | 'neutral';
}

/**
 * Converts rupees (which may have decimal cents/paise) to integer paise.
 */
export function toPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

/**
 * Converts integer paise to rupees.
 */
export function toRupees(paise: number): number {
  return paise / 100;
}

/**
 * Formats an amount into the active currency string with proper comma grouping.
 * e.g. INR: 14250.50 -> "₹14,250.50", USD: 14250.50 -> "$14,250.50"
 */
export function formatCurrency(rupees: number, includeSymbol = true): string {
  const cfg = getActiveCurrency();
  const isNegative = rupees < 0;
  const abs = Math.abs(rupees);

  const parts = abs.toFixed(cfg.decimals).split('.');
  const intPart = parts[0] || '0';
  const decPart = parts[1];

  let formattedInt: string;
  if (cfg.grouping === 'indian') {
    let lastThree = intPart.slice(-3);
    const otherNumbers = intPart.slice(0, -3);
    if (otherNumbers !== '') {
      lastThree = ',' + lastThree;
    }
    formattedInt = otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + lastThree;
  } else {
    formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  const formattedNumber = decPart !== undefined ? `${formattedInt}.${decPart}` : formattedInt;
  const prefix = includeSymbol ? (isNegative ? `-${cfg.symbol}` : cfg.symbol) : (isNegative ? '-' : '');
  return `${prefix}${formattedNumber}`;
}

/**
 * Reusable Personal Khata Balance Formatter.
 * Positive net balance = user is owed money ("₹X to receive").
 * Negative net balance = user owes money ("₹X to pay").
 * Zero = "Settled up".
 */
export function formatPersonalBalance(netRupees: number): FormattedBalance {
  const netPaise = toPaise(netRupees);

  if (netPaise > 0) {
    const rupees = toRupees(netPaise);
    return {
      amountRupees: rupees,
      amountPaise: netPaise,
      direction: 'receive',
      label: `${formatCurrency(rupees)} to receive`,
      badgeColorKey: 'asset'
    };
  } else if (netPaise < 0) {
    const absRupees = toRupees(Math.abs(netPaise));
    return {
      amountRupees: absRupees,
      amountPaise: Math.abs(netPaise),
      direction: 'pay',
      label: `${formatCurrency(absRupees)} to pay`,
      badgeColorKey: 'liability'
    };
  } else {
    return {
      amountRupees: 0,
      amountPaise: 0,
      direction: 'settled',
      label: 'Settled up',
      badgeColorKey: 'neutral'
    };
  }
}

/**
 * Distributes an exact total paise amount across N participants equally,
 * deterministically allocating remainder single paise to the first R participants.
 * Invariant: sum(result) === totalPaise strictly.
 */
export function distributePaiseEqually(totalPaise: number, count: number): number[] {
  if (count <= 0) {
    throw new Error('Participant count must be strictly greater than 0');
  }
  if (totalPaise < 0) {
    throw new Error('Total paise cannot be negative');
  }

  const baseShare = Math.floor(totalPaise / count);
  let remainder = totalPaise % count;

  const shares: number[] = new Array(count);
  for (let i = 0; i < count; i++) {
    shares[i] = baseShare + (remainder > 0 ? 1 : 0);
    if (remainder > 0) {
      remainder--;
    }
  }

  return shares;
}

/**
 * Validates that an array of shares sums up exactly to the total paise.
 */
export function validatePaiseSum(shares: number[], expectedTotalPaise: number): boolean {
  const sum = shares.reduce((acc, curr) => acc + curr, 0);
  return sum === expectedTotalPaise;
}

