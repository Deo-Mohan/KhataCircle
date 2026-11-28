/**
 * KhataCircle — Precision Monetary Arithmetic Utility
 * Strictly uses integer minor units (paise) internally to prevent floating-point drift.
 * ₹1.00 = 100 paise.
 */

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
 * Formats a rupee amount into an Indian Rupee string with proper comma grouping.
 * e.g. 14250.50 -> "₹14,250.50"
 */
export function formatCurrency(rupees: number, includeSymbol = true): string {
  const isNegative = rupees < 0;
  const abs = Math.abs(rupees);
  
  // Format with 2 decimal places
  const parts = abs.toFixed(2).split('.');
  const intPart = parts[0] || '0';
  const decPart = parts[1] || '00';

  // Indian number grouping (last 3 digits, then groups of 2 digits)
  let lastThree = intPart.slice(-3);
  const otherNumbers = intPart.slice(0, -3);
  if (otherNumbers !== '') {
    lastThree = ',' + lastThree;
  }
  const formattedInt = otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + lastThree;
  const formattedNumber = `${formattedInt}.${decPart}`;

  const prefix = includeSymbol ? (isNegative ? '-₹' : '₹') : (isNegative ? '-' : '');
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

