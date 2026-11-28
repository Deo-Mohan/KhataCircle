/**
 * KhataCircle — Professional PDF Report Generator
 * Generates styled, print-ready HTML documents and compiles them to PDF via expo-print.
 * Supports native sharing via expo-sharing without taking UI screenshots.
 */

import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { CustomerAnalyticsSummary } from './CustomerAnalyticsEngine';
import { CircleAnalyticsSummary } from './CircleAnalyticsEngine';
import { PersonalTransaction, GroupExpense } from '../types/index';
import { formatCurrency } from '../utils/money';

export class ReportService {
  /**
   * Generate Customer Ledger PDF Report
   */
  static async generateCustomerPdfReport(params: {
    customerName: string;
    phoneNumber?: string;
    periodLabel: string;
    analytics: CustomerAnalyticsSummary;
    transactions: PersonalTransaction[];
  }): Promise<string> {
    const { customerName, phoneNumber, periodLabel, analytics, transactions } = params;

    const netStatusText =
      analytics.netBalance > 0
        ? `Customer Owes You ${formatCurrency(analytics.netBalance)}`
        : analytics.netBalance < 0
        ? `You Owe Customer ${formatCurrency(Math.abs(analytics.netBalance))}`
        : 'All Settled (₹0.00)';

    const sortedTransactions = [...transactions].sort((a, b) => {
      const dateDiff = new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime();
      if (dateDiff !== 0) return dateDiff;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });

    const rowsHtml = sortedTransactions
      .map((t) => {
        const isGave = t.type === 'gave';
        const color = isGave ? '#EF4444' : '#10B981';
        const typeLabel = isGave ? 'You Gave' : 'You Received';
        const dateStr = t.transactionDate ? t.transactionDate.split('T')[0] : '';
        return `
          <tr>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; font-size: 13px; color: #334155;">${dateStr}</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; font-size: 13px; font-weight: 600; color: ${color};">${typeLabel}</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; font-size: 13px; font-weight: 700; text-align: right; color: ${color};">${formatCurrency(t.amount)}</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; font-size: 12px; color: #64748B;">${t.note || '—'}</td>
          </tr>
        `;
      })
      .join('');

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8" />
        <title>Customer Ledger Report — ${customerName}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F172A; margin: 0; padding: 28px; background: #FFF; }
          .header { border-bottom: 2px solid #4F46E5; padding-bottom: 16px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: flex-end; }
          .logo { font-size: 24px; font-weight: 800; color: #4F46E5; }
          .subtitle { font-size: 12px; color: #64748B; margin-top: 4px; }
          .report-info { text-align: right; font-size: 12px; color: #64748B; }
          .badge-box { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 16px; margin-bottom: 24px; }
          .grid-summary { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 12px; }
          .stat-card { background: #FFFFFF; border: 1px solid #CBD5E1; border-radius: 8px; padding: 12px; }
          .stat-label { font-size: 11px; font-weight: 700; color: #64748B; text-transform: uppercase; }
          .stat-value { font-size: 18px; font-weight: 800; margin-top: 4px; }
          .table-header { background: #F1F5F9; font-weight: 700; font-size: 12px; color: #475569; text-transform: uppercase; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          th { padding: 10px 12px; text-align: left; }
          .footer { margin-top: 36px; border-top: 1px solid #E2E8F0; padding-top: 12px; font-size: 11px; color: #94A3B8; text-align: center; }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <div class="logo">KhataCircle</div>
            <div class="subtitle">Personal Customer Ledger Statement</div>
          </div>
          <div class="report-info">
            <div><strong>Customer:</strong> ${customerName} ${phoneNumber ? `(${phoneNumber})` : ''}</div>
            <div><strong>Period:</strong> ${periodLabel}</div>
            <div><strong>Generated:</strong> ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
          </div>
        </div>

        <div class="badge-box">
          <div style="font-size: 14px; font-weight: 700; color: #0F172A;">Net Balance Standing: <span style="color: ${analytics.netBalance >= 0 ? '#10B981' : '#EF4444'};">${netStatusText}</span></div>
          <div class="grid-summary">
            <div class="stat-card">
              <div class="stat-label">Total You Gave</div>
              <div class="stat-value" style="color: #EF4444;">${formatCurrency(analytics.totalGave)}</div>
              <div style="font-size: 11px; color: #64748B;">${analytics.gaveCount} entries</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">Total You Received</div>
              <div class="stat-value" style="color: #10B981;">${formatCurrency(analytics.totalGot)}</div>
              <div style="font-size: 11px; color: #64748B;">${analytics.gotCount} entries</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">Transactions</div>
              <div class="stat-value" style="color: #0F172A;">${analytics.transactionCount}</div>
              <div style="font-size: 11px; color: #64748B;">Avg: ${formatCurrency(analytics.averageTransaction)}</div>
            </div>
          </div>
        </div>

        <h3 style="font-size: 16px; font-weight: 800; color: #0F172A; margin-bottom: 4px;">Transaction Details (${transactions.length})</h3>
        <table>
          <thead>
            <tr class="table-header">
              <th>Date</th>
              <th>Type</th>
              <th style="text-align: right;">Amount</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="4" style="text-align:center; padding: 20px; color: #94A3B8;">No transactions found for this period.</td></tr>'}
          </tbody>
        </table>

        <div class="footer">
          Generated securely on-device by KhataCircle • 100% Local-First Ledger Protection
        </div>
      </body>
      </html>
    `;

    const { uri } = await Print.printToFileAsync({ html });
    return uri;
  }

  /**
   * Generate Circle Group Expense Statement PDF
   */
  static async generateCirclePdfReport(params: {
    circleTitle: string;
    periodLabel: string;
    analytics: CircleAnalyticsSummary;
    expenses: GroupExpense[];
    members?: Array<{ id?: string; profileId?: string; userId?: string; userEmail?: string; displayName?: string }>;
  }): Promise<string> {
    const { circleTitle, periodLabel, analytics, expenses, members } = params;

    const CHART_PALETTE = ['#4F46E5', '#10B981', '#F59E0B', '#EC4899', '#06B6D4', '#8B5CF6', '#F97316', '#3B82F6'];

    const resolveMemberName = (pId: string): string => {
      if (!pId) return 'Member';
      const foundInMembers = members?.find(
        (m) =>
          m.userId === pId ||
          m.profileId === pId ||
          m.id === pId ||
          (m.userEmail && m.userEmail.toLowerCase() === pId.toLowerCase()) ||
          (m.displayName && m.displayName.toLowerCase() === pId.toLowerCase())
      );
      if (foundInMembers?.displayName) return foundInMembers.displayName;
      if (foundInMembers?.userEmail) {
        const prefix = foundInMembers.userEmail.split('@')[0] || '';
        return prefix.charAt(0).toUpperCase() + prefix.slice(1);
      }
      const foundInAnalytics = analytics.memberContributions.find(
        (m) => m.profileId === pId || m.displayName.toLowerCase() === pId.toLowerCase()
      );
      if (foundInAnalytics?.displayName) return foundInAnalytics.displayName;
      if (pId.includes('@')) {
        const prefix = pId.split('@')[0] || '';
        return prefix.charAt(0).toUpperCase() + prefix.slice(1);
      }
      return pId;
    };

    const formatDateTime = (isoDate: string) => {
      try {
        const d = new Date(isoDate);
        const day = d.getDate();
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const month = monthNames[d.getMonth()];
        const year = d.getFullYear();

        let hours = d.getHours();
        const minutes = d.getMinutes().toString().padStart(2, '0');
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12;
        hours = hours ? hours : 12;
        const formattedHours = hours.toString().padStart(2, '0');

        return `${day} ${month} ${year}, ${formattedHours}:${minutes} ${ampm}`;
      } catch {
        return isoDate || '—';
      }
    };

    // 1. Contribution Bar Segments & Legend
    const contribSegmentsHtml = analytics.memberContributions
      .filter((m) => m.percentage > 0)
      .map((m, idx) => {
        const color = CHART_PALETTE[idx % CHART_PALETTE.length];
        return `<div style="width: ${m.percentage}%; background-color: ${color}; height: 100%;" title="${m.displayName}: ${m.percentage}%"></div>`;
      })
      .join('');

    const contribLegendHtml = analytics.memberContributions
      .map((m, idx) => {
        const color = CHART_PALETTE[idx % CHART_PALETTE.length];
        return `
          <div style="display: flex; align-items: center; gap: 6px; font-size: 12px; margin-right: 14px; margin-bottom: 4px;">
            <span style="width: 10px; height: 10px; border-radius: 50%; background-color: ${color}; display: inline-block;"></span>
            <span style="font-weight: 700; color: #0F172A;">${m.displayName}</span>
            <span style="color: #64748B;">(${m.percentage}%)</span>
          </div>
        `;
      })
      .join('');

    // 2. Member Contribution Table Rows
    const contributionRows = analytics.memberContributions
      .map(
        (m, idx) => {
          const color = CHART_PALETTE[idx % CHART_PALETTE.length];
          return `
          <tr>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; font-size: 13px; font-weight: 600;">
              <span style="width: 8px; height: 8px; border-radius: 4px; background-color: ${color}; display: inline-block; margin-right: 6px;"></span>
              ${m.displayName}
            </td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; font-size: 13px; text-align: right; font-weight: 700; color: #0F172A;">${formatCurrency(m.totalPaid)}</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; font-size: 13px; text-align: right; font-weight: 600; color: #4F46E5;">${m.percentage}%</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; font-size: 13px; text-align: right; color: #64748B;">${m.expenseCount} entries</td>
          </tr>
        `;
        }
      )
      .join('');

    // 3. Member Net Standing Rows
    const standingRows = analytics.memberSharesVsPaid
      .map((s) => {
        const isRecv = s.status === 'receive';
        const isPay = s.status === 'pay';
        const color = isRecv ? '#059669' : isPay ? '#DC2626' : '#64748B';
        const bg = isRecv ? '#D1FAE5' : isPay ? '#FEE2E2' : '#F1F5F9';
        const statusLabel = isRecv
          ? `Gets ${formatCurrency(s.netStanding)}`
          : isPay
          ? `Owes ${formatCurrency(Math.abs(s.netStanding))}`
          : 'Settled Up';
        return `
          <tr>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; font-size: 13px; font-weight: 600;">${s.displayName}</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; font-size: 13px; text-align: right;">${formatCurrency(s.totalPaid)}</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; font-size: 13px; text-align: right;">${formatCurrency(s.actualShare)}</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; font-size: 13px; text-align: right;">
              <span style="background-color: ${bg}; color: ${color}; padding: 3px 8px; border-radius: 6px; font-weight: 700; font-size: 12px;">${statusLabel}</span>
            </td>
          </tr>
        `;
      })
      .join('');

    // 4. Category Breakdown Rows with Visual Bar
    const categoryRows = (analytics.categoryDistribution || [])
      .map((c, idx) => {
        const color = CHART_PALETTE[idx % CHART_PALETTE.length];
        return `
        <div style="margin-bottom: 10px;">
          <div style="display: flex; justify-content: space-between; font-size: 13px; font-weight: 600; margin-bottom: 4px;">
            <span>${c.category}</span>
            <span>${formatCurrency(c.amount)} <span style="color: #64748B; font-weight: normal;">(${c.percentage}%)</span></span>
          </div>
          <div style="height: 6px; background-color: #E2E8F0; border-radius: 3px; overflow: hidden;">
            <div style="width: ${c.percentage}%; background-color: ${color}; height: 100%;"></div>
          </div>
        </div>
      `;
      })
      .join('');

    // 5. Optimized Settlement Plan
    const settlementRows = analytics.settlementOverview.instructions
      .map(
        (ins) => `
        <div style="background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 10px 14px; margin-bottom: 6px; font-size: 13px; display: flex; justify-content: space-between; align-items: center;">
          <span><strong>${ins.fromDisplayName || resolveMemberName(ins.fromProfileId)}</strong> pays <strong>${ins.toDisplayName || resolveMemberName(ins.toProfileId)}</strong></span>
          <span style="font-weight: 800; color: #4F46E5; font-size: 14px;">${formatCurrency(ins.amountRupees)}</span>
        </div>
      `
      )
      .join('');

    // 6. Logged Cycle Transactions (Comprehensive Ledger - newest date & time on top)
    const sortedExpenses = [...expenses].sort((a, b) => {
      const dateDiff = new Date(b.expenseDate).getTime() - new Date(a.expenseDate).getTime();
      if (dateDiff !== 0) return dateDiff;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });

    const transactionRows = sortedExpenses
      .map((e, idx) => {
        const formattedDate = formatDateTime(e.expenseDate);
        const payerName = resolveMemberName(e.payerProfileId);
        const splitTypeLabel =
          e.splitType === 'equal'
            ? 'Equal (=)'
            : e.splitType === 'percentage'
            ? 'Percentage (%)'
            : e.splitType === 'custom'
            ? 'Custom (₹)'
            : e.splitType;
        const subDetails = [e.shopBusinessName, e.locationAddress].filter(Boolean).join(' • ');

        return `
          <tr>
            <td style="padding: 10px 10px; border-bottom: 1px solid #E2E8F0; font-size: 12px; color: #64748B; text-align: center;">${idx + 1}</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; font-size: 12px; color: #334155; white-space: nowrap;">${formattedDate}</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; font-size: 13px;">
              <div style="font-weight: 700; color: #0F172A;">${e.description}</div>
              ${subDetails ? `<div style="font-size: 11px; color: #64748B; margin-top: 2px;">📍 ${subDetails}</div>` : ''}
            </td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; font-size: 12px;">
              <span style="background-color: #EEF2FF; color: #4F46E5; padding: 3px 8px; border-radius: 6px; font-weight: 700;">👤 ${payerName}</span>
            </td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; font-size: 12px; color: #475569;">
              <span style="background-color: #F1F5F9; padding: 2px 6px; border-radius: 4px; font-weight: 600;">${e.category || 'Other'}</span>
            </td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; font-size: 12px; color: #475569;">${splitTypeLabel}</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E2E8F0; font-size: 13px; font-weight: 800; text-align: right; color: #0F172A;">${formatCurrency(e.totalAmount)}</td>
          </tr>
        `;
      })
      .join('');

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8" />
        <title>Circle Financial Statement — ${circleTitle}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F172A; margin: 0; padding: 28px; background: #FFF; }
          .header { border-bottom: 2px solid #4F46E5; padding-bottom: 16px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: flex-end; }
          .logo { font-size: 24px; font-weight: 800; color: #4F46E5; }
          .subtitle { font-size: 12px; color: #64748B; margin-top: 4px; }
          .report-info { text-align: right; font-size: 12px; color: #64748B; }
          .grid-cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
          .card { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 12px; }
          .card-title { font-size: 11px; font-weight: 700; color: #64748B; text-transform: uppercase; }
          .card-val { font-size: 18px; font-weight: 800; margin-top: 4px; color: #0F172A; }
          table { width: 100%; border-collapse: collapse; margin-top: 8px; margin-bottom: 20px; }
          th { padding: 10px 12px; text-align: left; background: #F1F5F9; font-weight: 700; font-size: 12px; color: #475569; }
          .section-title { font-size: 15px; font-weight: 800; color: #0F172A; margin-top: 24px; margin-bottom: 8px; }
          .section-box { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 10px; padding: 16px; margin-bottom: 20px; }
          .footer { margin-top: 36px; border-top: 1px solid #E2E8F0; padding-top: 12px; font-size: 11px; color: #94A3B8; text-align: center; }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <div class="logo">KhataCircle</div>
            <div class="subtitle">Circle Expense, Settlement & Ledger Statement</div>
          </div>
          <div class="report-info">
            <div><strong>Circle:</strong> ${circleTitle}</div>
            <div><strong>Period:</strong> ${periodLabel}</div>
            <div><strong>Generated:</strong> ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
          </div>
        </div>

        <div class="grid-cards">
          <div class="card">
            <div class="card-title">Total Spending</div>
            <div class="card-val" style="color: #4F46E5;">${formatCurrency(analytics.totalSpending)}</div>
          </div>
          <div class="card">
            <div class="card-title">Expenses Logged</div>
            <div class="card-val">${analytics.expenseCount}</div>
          </div>
          <div class="card">
            <div class="card-title">Total Members</div>
            <div class="card-val">${analytics.memberCount}</div>
          </div>
          <div class="card">
            <div class="card-title">Average Expense</div>
            <div class="card-val">${formatCurrency(analytics.averageExpense)}</div>
          </div>
        </div>

        <!-- Visual Contribution Share Bar -->
        <div class="section-box">
          <div style="font-size: 13px; font-weight: 800; color: #0F172A; margin-bottom: 6px;">Visual Member Contribution Distribution</div>
          <div style="display: flex; height: 16px; border-radius: 8px; overflow: hidden; background: #E2E8F0; width: 100%;">
            ${contribSegmentsHtml || '<div style="width: 100%; background: #CBD5E1;"></div>'}
          </div>
          <div style="display: flex; flex-wrap: wrap; margin-top: 10px;">
            ${contribLegendHtml}
          </div>
        </div>

        <div class="section-title">Member Contributions (Who Paid)</div>
        <table>
          <thead>
            <tr>
              <th>Member</th>
              <th style="text-align: right;">Total Paid</th>
              <th style="text-align: right;">Share %</th>
              <th style="text-align: right;">Transactions</th>
            </tr>
          </thead>
          <tbody>
            ${contributionRows || '<tr><td colspan="4" style="text-align:center; padding: 16px; color: #94A3B8;">No contributions logged.</td></tr>'}
          </tbody>
        </table>

        <div class="section-title">Net Standing (Paid vs Actual Fair Share)</div>
        <table>
          <thead>
            <tr>
              <th>Member</th>
              <th style="text-align: right;">Paid</th>
              <th style="text-align: right;">Fair Share</th>
              <th style="text-align: right;">Standing Status</th>
            </tr>
          </thead>
          <tbody>
            ${standingRows || '<tr><td colspan="4" style="text-align:center; padding: 16px; color: #94A3B8;">No standing data.</td></tr>'}
          </tbody>
        </table>

        ${analytics.categoryDistribution && analytics.categoryDistribution.length > 0 ? `
          <div class="section-title">Category Spending Distribution</div>
          <div class="section-box">
            ${categoryRows}
          </div>
        ` : ''}

        ${analytics.settlementOverview.instructions.length > 0 ? `
          <div class="section-title">Optimized Settlement Instructions</div>
          <div style="margin-bottom: 20px;">
            ${settlementRows}
          </div>
        ` : ''}

        <!-- 7. Comprehensive Logged Cycle Transactions -->
        <div class="section-title">Logged Cycle Transactions (${expenses.length})</div>
        <table>
          <thead>
            <tr>
              <th style="width: 30px; text-align: center;">#</th>
              <th>Date & Time</th>
              <th>Expense / Note</th>
              <th>Paid By</th>
              <th>Category</th>
              <th>Split Method</th>
              <th style="text-align: right;">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${transactionRows || '<tr><td colspan="7" style="text-align:center; padding: 20px; color: #94A3B8;">No expenses recorded in this cycle.</td></tr>'}
          </tbody>
        </table>

        <div class="footer">
          Generated securely on-device by KhataCircle • Automated ZERO Cycle Split Engine • 100% Local-First
        </div>
      </body>
      </html>
    `;

    const { uri } = await Print.printToFileAsync({ html });
    return uri;
  }

  /**
   * Share generated PDF file via Android / iOS system share sheet
   */
  static async sharePdf(uri: string): Promise<void> {
    const isAvailable = await Sharing.isAvailableAsync();
    if (!isAvailable) {
      throw new Error('Sharing is not available on this device');
    }
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Share KhataCircle Financial Report',
      UTI: 'com.adobe.pdf',
    });
  }
}
