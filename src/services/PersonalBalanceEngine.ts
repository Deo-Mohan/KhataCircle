/**
 * KhataCircle — Personal Balance Calculation Engine
 * Reusable domain service for Personal Khata (1-on-1 customer balances).
 * Strictly enforces financial conventions and minor-unit paise arithmetic.
 */

import { PersonalTransaction } from '../types/index';
import { toPaise, toRupees, formatPersonalBalance, FormattedBalance } from '../utils/money';

export interface CustomerFinancialSummary {
  customerId: string;
  totalGivenPaise: number;
  totalReceivedPaise: number;
  netBalancePaise: number;
  totalGivenRupees: number;
  totalReceivedRupees: number;
  netBalanceRupees: number;
  transactionCount: number;
  formatted: FormattedBalance;
}

export class PersonalBalanceEngine {
  /**
   * Computes aggregate financial summary for a customer from an array of transactions.
   *
   * Convention:
   * - YOU GAVE ('gave'): user lent money -> customer owes user (+amount asset)
   * - YOU RECEIVED ('got'): user received repayment -> reduces outstanding asset (-amount)
   * - Net Balance = Total Given - Total Received
   */
  static calculateCustomerSummary(
    customerId: string,
    transactions: PersonalTransaction[],
    initialBalanceRupees = 0
  ): CustomerFinancialSummary {
    let totalGivenPaise = 0;
    let totalReceivedPaise = 0;
    let netBalancePaise = toPaise(initialBalanceRupees);

    for (const tx of transactions) {
      const amountPaise = toPaise(tx.amount);

      if (tx.type === 'gave') {
        totalGivenPaise += amountPaise;
        netBalancePaise += amountPaise;
      } else if (tx.type === 'got') {
        totalReceivedPaise += amountPaise;
        netBalancePaise -= amountPaise;
      }
    }

    const netBalanceRupees = toRupees(netBalancePaise);

    return {
      customerId,
      totalGivenPaise,
      totalReceivedPaise,
      netBalancePaise,
      totalGivenRupees: toRupees(totalGivenPaise),
      totalReceivedRupees: toRupees(totalReceivedPaise),
      netBalanceRupees,
      transactionCount: transactions.length,
      formatted: formatPersonalBalance(netBalanceRupees)
    };
  }

  /**
   * Computes the balance delta caused by a single transaction:
   * 'gave' -> +amount
   * 'got'  -> -amount
   */
  static getTransactionDelta(type: 'gave' | 'got', amountRupees: number): number {
    return type === 'gave' ? amountRupees : -amountRupees;
  }

  /**
   * Computes aggregate liquidity across all personal customers.
   */
  static calculatePersonalLiquidity(customers: Array<{ currentNetBalance: number }>): {
    totalGetRupees: number;
    totalPayRupees: number;
    netBalanceRupees: number;
  } {
    let totalGet = 0;
    let totalPay = 0;
    for (const c of customers) {
      if (c.currentNetBalance > 0) totalGet += c.currentNetBalance;
      else if (c.currentNetBalance < 0) totalPay += Math.abs(c.currentNetBalance);
    }
    return {
      totalGetRupees: totalGet,
      totalPayRupees: totalPay,
      netBalanceRupees: totalGet - totalPay,
    };
  }
}

