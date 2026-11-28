/**
 * KhataCircle — Customer Analytics Engine
 * Derives accurate financial statistics, activity periods, monthly trends,
 * and transaction distributions using the exact integer balance convention.
 */

import { DatabaseAdapter } from '../database/DatabaseAdapter';

export interface CustomerAnalyticsSummary {
  totalGave: number; // You Gave
  totalGot: number; // You Received
  netBalance: number; // positive = customer owes you, negative = you owe customer
  transactionCount: number;
  gaveCount: number;
  gotCount: number;
  largestTransaction: { amount: number; type: 'gave' | 'got'; date: string } | null;
  smallestTransaction: { amount: number; type: 'gave' | 'got'; date: string } | null;
  averageTransaction: number;
  monthlyTrend: Array<{ month: string; gave: number; got: number; net: number }>;
  typeDistribution: { gavePercent: number; gotPercent: number };
}

export type AnalyticsDateFilter = 'all' | 'this_month' | '3_months' | '6_months' | 'this_year' | 'custom';

export class CustomerAnalyticsEngine {
  constructor(private db: DatabaseAdapter) {}

  /**
   * Compute comprehensive analytics for a customer with optional date range filters
   */
  async getCustomerAnalytics(
    customerId: string,
    filter: AnalyticsDateFilter = 'all',
    customRange?: { startDate: string; endDate: string }
  ): Promise<CustomerAnalyticsSummary> {
    let sql = `SELECT * FROM personal_transactions WHERE customer_id = ? AND (is_deleted IS NULL OR is_deleted = 0)`;
    const params: unknown[] = [customerId];

    const now = new Date();
    if (filter === 'this_month') {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
      sql += ` AND transaction_date >= ?`;
      params.push(startOfMonth);
    } else if (filter === '3_months') {
      const threeMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 2, 1).toISOString();
      sql += ` AND transaction_date >= ?`;
      params.push(threeMonthsAgo);
    } else if (filter === '6_months') {
      const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1).toISOString();
      sql += ` AND transaction_date >= ?`;
      params.push(sixMonthsAgo);
    } else if (filter === 'this_year') {
      const startOfYear = new Date(now.getFullYear(), 0, 1).toISOString();
      sql += ` AND transaction_date >= ?`;
      params.push(startOfYear);
    } else if (filter === 'custom' && customRange) {
      if (customRange.startDate) {
        sql += ` AND transaction_date >= ?`;
        params.push(customRange.startDate);
      }
      if (customRange.endDate) {
        sql += ` AND transaction_date <= ?`;
        params.push(customRange.endDate);
      }
    }

    sql += ` ORDER BY transaction_date ASC`;

    const rows = await this.db.all<{
      id: string;
      customer_id: string;
      type: 'gave' | 'got';
      amount: number;
      transaction_date: string;
      note?: string;
    }>(sql, params);

    let totalGave = 0;
    let totalGot = 0;
    let gaveCount = 0;
    let gotCount = 0;
    let largest: { amount: number; type: 'gave' | 'got'; date: string } | null = null;
    let smallest: { amount: number; type: 'gave' | 'got'; date: string } | null = null;

    const monthlyMap = new Map<string, { gave: number; got: number }>();

    for (const r of rows) {
      const amt = r.amount || 0;
      if (r.type === 'gave') {
        totalGave += amt;
        gaveCount++;
      } else {
        totalGot += amt;
        gotCount++;
      }

      if (!largest || amt > largest.amount) {
        largest = { amount: amt, type: r.type, date: r.transaction_date };
      }
      if (!smallest || amt < smallest.amount) {
        smallest = { amount: amt, type: r.type, date: r.transaction_date };
      }

      // Group by YYYY-MM
      const monthKey = r.transaction_date ? r.transaction_date.slice(0, 7) : 'Unknown';
      const currentMonth = monthlyMap.get(monthKey) || { gave: 0, got: 0 };
      if (r.type === 'gave') {
        currentMonth.gave += amt;
      } else {
        currentMonth.got += amt;
      }
      monthlyMap.set(monthKey, currentMonth);
    }

    const netBalance = totalGave - totalGot;

    const count = rows.length;
    const totalVolume = totalGave + totalGot;
    const average = count > 0 ? Math.round((totalVolume / count) * 100) / 100 : 0;

    const monthlyTrend = Array.from(monthlyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, data]) => ({
        month,
        gave: data.gave,
        got: data.got,
        net: data.gave - data.got,
      }));

    const typeDistribution = {
      gavePercent: totalVolume > 0 ? Math.round((totalGave / totalVolume) * 100) : 0,
      gotPercent: totalVolume > 0 ? Math.round((totalGot / totalVolume) * 100) : 0,
    };

    return {
      totalGave,
      totalGot,
      netBalance,
      transactionCount: count,
      gaveCount,
      gotCount,
      largestTransaction: largest,
      smallestTransaction: smallest,
      averageTransaction: average,
      monthlyTrend,
      typeDistribution,
    };
  }
}
