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
import { getWatermarkPayload } from '../core/CreatorWatermark';

function escapeHtml(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatStatementDateTime(isoDate: string): { date: string; time: string } {
  try {
    const d = new Date(isoDate);
    if (isNaN(d.getTime())) return { date: isoDate || '—', time: '' };
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const day = String(d.getDate()).padStart(2, '0');
    const month = months[d.getMonth()] || '';
    const year = d.getFullYear();

    let hrs = d.getHours();
    const mins = String(d.getMinutes()).padStart(2, '0');
    const ampm = hrs >= 12 ? 'PM' : 'AM';
    hrs = hrs % 12 || 12;

    return {
      date: `${day} ${month} ${year}`,
      time: `${String(hrs).padStart(2, '0')}:${mins} ${ampm}`,
    };
  } catch {
    return { date: isoDate || '—', time: '' };
  }
}

async function printHtmlOnWebIframe(html: string): Promise<void> {
  if (typeof document === 'undefined') return;

  await new Promise<void>((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';

    const cleanup = () => {
      setTimeout(() => {
        try {
          if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe);
          }
        } catch {
          // ignore cleanup errors
        }
        resolve();
      }, 400);
    };

    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        // Fallback ignored
      } finally {
        cleanup();
      }
    };

    document.body.appendChild(iframe);
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
    } else {
      cleanup();
    }
  });
}

export class ReportService {
  /**
   * Build clean, print-ready HTML for Customer Account Statement PDF
   */
  static buildCustomerStatementHtml(params: {
    customerName: string;
    phoneNumber?: string;
    shopName?: string;
    ownerName?: string;
    periodLabel: string;
    analytics: CustomerAnalyticsSummary;
    transactions: PersonalTransaction[];
  }): string {
    const {
      customerName,
      phoneNumber,
      shopName,
      ownerName,
      periodLabel,
      analytics,
      transactions,
    } = params;

    const isPositive = analytics.netBalance > 0;
    const isNegative = analytics.netBalance < 0;
    const netColor = isPositive ? '#059669' : isNegative ? '#DC2626' : '#475569';
    const netBg = isPositive ? '#ECFDF5' : isNegative ? '#FEF2F2' : '#F1F5F9';
    const netBorder = isPositive ? '#A7F3D0' : isNegative ? '#FECACA' : '#CBD5E1';
    const netStatusText = isPositive
      ? `You Will Receive ${formatCurrency(analytics.netBalance)}`
      : isNegative
      ? `You Need To Pay ${formatCurrency(Math.abs(analytics.netBalance))}`
      : 'All Settled (₹0.00)';

    // Sort chronologically (oldest first) to compute accurate running balances
    const chronological = [...transactions].sort((a, b) => {
      const dateDiff = new Date(a.transactionDate).getTime() - new Date(b.transactionDate).getTime();
      if (dateDiff !== 0) return dateDiff;
      return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
    });

    let running = 0;
    const rowsHtml = chronological
      .map((t, index) => {
        const isGave = t.type === 'gave';
        running += isGave ? t.amount : -t.amount;
        const { date, time } = formatStatementDateTime(t.transactionDate);

        const noteParts: string[] = [];
        noteParts.push(escapeHtml(t.note || (isGave ? 'Payment Given' : 'Payment Received')));
        if (t.shopBusinessName) {
          noteParts.push(`<div class="shop-tag">${escapeHtml(t.shopBusinessName)}</div>`);
        }

        const runAbs = formatCurrency(Math.abs(running));
        const runSuffix = running > 0 ? ' Dr' : running < 0 ? ' Cr' : '';
        const runColor = running > 0 ? '#059669' : running < 0 ? '#DC2626' : '#475569';

        return `
          <tr class="${index % 2 === 1 ? 'alt-row' : ''}">
            <td class="col-idx">${index + 1}</td>
            <td class="col-date">
              <div class="dt-main">${escapeHtml(date)}</div>
              <div class="dt-sub">${escapeHtml(time)}</div>
            </td>
            <td class="col-note">${noteParts.join('')}</td>
            <td class="col-amt col-dr">${isGave ? formatCurrency(t.amount) : '—'}</td>
            <td class="col-amt col-cr">${!isGave ? formatCurrency(t.amount) : '—'}</td>
            <td class="col-bal" style="color: ${runColor};">${runAbs}${runSuffix}</td>
          </tr>
        `;
      })
      .join('');

    const generatedAt = formatStatementDateTime(new Date().toISOString());
    const wm = getWatermarkPayload();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="author" content="${escapeHtml(wm.author)}" />
  <meta name="x-kc-sig" content="${escapeHtml(wm.signature)}" />
  <title>${escapeHtml(customerName)} — KhataCircle Statement</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #0F172A;
      margin: 0;
      padding: 20px;
      background: #FFFFFF;
      font-size: 12px;
      line-height: 1.45;
    }
    .header-table { width: 100%; border-collapse: collapse; border-bottom: 2px solid #4F46E5; padding-bottom: 12px; margin-bottom: 16px; }
    .brand-title { font-size: 22px; font-weight: 800; color: #4F46E5; letter-spacing: -0.4px; margin: 0; }
    .brand-sub { font-size: 10.5px; font-weight: 700; color: #64748B; letter-spacing: 0.8px; text-transform: uppercase; margin-top: 2px; }
    .meta-right { text-align: right; vertical-align: top; font-size: 11px; color: #475569; }
    .period-pill { display: inline-block; background: #EEF2FF; color: #4338CA; border: 1px solid #C7D2FE; padding: 3px 9px; border-radius: 999px; font-weight: 700; font-size: 10.5px; margin-bottom: 4px; }

    .party-card { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 12px 14px; margin-bottom: 14px; }
    .party-table { width: 100%; border-collapse: collapse; }
    .party-label { font-size: 9.5px; font-weight: 800; color: #64748B; text-transform: uppercase; letter-spacing: 0.6px; }
    .party-name { font-size: 16px; font-weight: 800; color: #0F172A; margin-top: 2px; }
    .party-detail { font-size: 11px; color: #475569; margin-top: 2px; }

    .summary-table { width: 100%; border-collapse: separate; border-spacing: 8px 0; margin: 0 -8px 16px -8px; }
    .kpi-cell { width: 33.33%; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 10px; padding: 10px 12px; vertical-align: top; }
    .kpi-label { font-size: 9.5px; font-weight: 800; color: #64748B; text-transform: uppercase; letter-spacing: 0.5px; }
    .kpi-val { font-size: 16px; font-weight: 800; margin-top: 3px; }
    .kpi-sub { font-size: 10px; color: #64748B; margin-top: 2px; }

    .section-heading { font-size: 12px; font-weight: 800; color: #334155; text-transform: uppercase; letter-spacing: 0.6px; margin: 8px 0; }
    table.ledger { width: 100%; border-collapse: collapse; border: 1px solid #CBD5E1; border-radius: 8px; overflow: hidden; }
    table.ledger thead { display: table-header-group; }
    table.ledger th { background: #F1F5F9; color: #334155; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.4px; padding: 8px 9px; border-bottom: 1.5px solid #CBD5E1; text-align: left; }
    table.ledger td { padding: 8px 9px; border-bottom: 1px solid #E2E8F0; vertical-align: top; font-size: 11px; }
    table.ledger tr { page-break-inside: avoid; }
    table.ledger tr.alt-row { background: #FAFAFC; }
    .col-idx { width: 26px; color: #94A3B8; text-align: center; font-weight: 600; }
    .col-date { width: 96px; white-space: nowrap; }
    .dt-main { font-weight: 700; color: #1E293B; }
    .dt-sub { font-size: 9.5px; color: #64748B; }
    .col-note { color: #1E293B; font-weight: 500; }
    .shop-tag { font-size: 9.5px; color: #64748B; margin-top: 2px; }
    .col-amt { width: 84px; text-align: right; font-weight: 700; white-space: nowrap; }
    .col-dr { color: #DC2626; }
    .col-cr { color: #059669; }
    .col-bal { width: 94px; text-align: right; font-weight: 800; white-space: nowrap; }
    .totals-row td { background: #F1F5F9; border-top: 1.5px solid #94A3B8; font-weight: 800; font-size: 11.5px; padding: 9px; }

    .footer { margin-top: 20px; border-top: 1px solid #E2E8F0; padding-top: 10px; font-size: 10px; color: #94A3B8; text-align: center; }
  </style>
</head>
<body>
  <table class="header-table">
    <tr>
      <td style="padding-bottom: 10px;">
        <div class="brand-title">KhataCircle</div>
        <div class="brand-sub">Customer Account Statement</div>
      </td>
      <td class="meta-right" style="padding-bottom: 10px;">
        <div class="period-pill">${escapeHtml(periodLabel)}</div>
        <div><strong>Generated:</strong> ${escapeHtml(generatedAt.date)} • ${escapeHtml(generatedAt.time)}</div>
        ${ownerName ? `<div><strong>Prepared By:</strong> ${escapeHtml(ownerName)}</div>` : ''}
      </td>
    </tr>
  </table>

  <div class="party-card">
    <table class="party-table">
      <tr>
        <td>
          <div class="party-label">Account Holder / Customer</div>
          <div class="party-name">${escapeHtml(customerName)}</div>
          <div class="party-detail">
            ${phoneNumber ? `Phone: ${escapeHtml(phoneNumber)}` : ''}
            ${phoneNumber && shopName ? ' &bull; ' : ''}
            ${shopName ? `Business: ${escapeHtml(shopName)}` : ''}
          </div>
        </td>
        <td style="text-align: right; vertical-align: middle;">
          <div style="display: inline-block; background: ${netBg}; border: 1px solid ${netBorder}; color: ${netColor}; padding: 6px 12px; border-radius: 8px; font-weight: 800; font-size: 12px;">
            ${escapeHtml(netStatusText)}
          </div>
        </td>
      </tr>
    </table>
  </div>

  <table class="summary-table">
    <tr>
      <td class="kpi-cell">
        <div class="kpi-label">Total You Gave (Dr)</div>
        <div class="kpi-val" style="color: #DC2626;">${formatCurrency(analytics.totalGave)}</div>
        <div class="kpi-sub">${analytics.gaveCount} ${analytics.gaveCount === 1 ? 'entry' : 'entries'}</div>
      </td>
      <td class="kpi-cell">
        <div class="kpi-label">Total You Received (Cr)</div>
        <div class="kpi-val" style="color: #059669;">${formatCurrency(analytics.totalGot)}</div>
        <div class="kpi-sub">${analytics.gotCount} ${analytics.gotCount === 1 ? 'entry' : 'entries'}</div>
      </td>
      <td class="kpi-cell">
        <div class="kpi-label">Net Period Balance</div>
        <div class="kpi-val" style="color: ${netColor};">${formatCurrency(Math.abs(analytics.netBalance))}</div>
        <div class="kpi-sub">${analytics.transactionCount} total entries</div>
      </td>
    </tr>
  </table>

  <div class="section-heading">Statement Entries (${chronological.length})</div>
  <table class="ledger">
    <thead>
      <tr>
        <th style="width: 26px; text-align: center;">#</th>
        <th>Date &amp; Time</th>
        <th>Particulars</th>
        <th style="text-align: right;">You Gave (Dr)</th>
        <th style="text-align: right;">You Got (Cr)</th>
        <th style="text-align: right;">Balance</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="6" style="text-align: center; padding: 20px; color: #94A3B8;">No transactions recorded in this period.</td></tr>'}
      ${chronological.length > 0 ? `
        <tr class="totals-row">
          <td colspan="3" style="text-align: right; color: #334155;">Period Totals:</td>
          <td class="col-amt col-dr">${formatCurrency(analytics.totalGave)}</td>
          <td class="col-amt col-cr">${formatCurrency(analytics.totalGot)}</td>
          <td class="col-bal" style="color: ${netColor};">${formatCurrency(Math.abs(analytics.netBalance))}${analytics.netBalance > 0 ? ' Dr' : analytics.netBalance < 0 ? ' Cr' : ''}</td>
        </tr>
      ` : ''}
    </tbody>
  </table>

  <div class="footer">
    KhataCircle Ledger Statement &bull; Accurate On-Device Accounting &bull; Dr = Customer Owes You, Cr = You Owe Customer<br />
    Made with ❤️ by ${escapeHtml(wm.author)}
  </div>
</body>
</html>`;
  }

  /**
   * Generate Customer Ledger PDF Report (clean isolated iframe print on Web, real PDF file on Mobile)
   */
  static async generateCustomerPdfReport(params: {
    customerName: string;
    phoneNumber?: string;
    shopName?: string;
    ownerName?: string;
    periodLabel: string;
    analytics: CustomerAnalyticsSummary;
    transactions: PersonalTransaction[];
  }): Promise<string> {
    const html = ReportService.buildCustomerStatementHtml(params);

    if (typeof document !== 'undefined') {
      await printHtmlOnWebIframe(html);
      return 'web-printed';
    }

    const { uri } = await Print.printToFileAsync({ html });
    return uri;
  }

  /**
   * Build plain-text organized summary for WhatsApp / Telegram sharing
   */
  static buildCustomerShareSummaryText(params: {
    customerName: string;
    periodLabel: string;
    analytics: CustomerAnalyticsSummary;
  }): string {
    const { customerName, periodLabel, analytics } = params;
    const netLabel =
      analytics.netBalance > 0
        ? `Receivable (You get): ${formatCurrency(analytics.netBalance)}`
        : analytics.netBalance < 0
        ? `Payable (You owe): ${formatCurrency(Math.abs(analytics.netBalance))}`
        : 'All Settled (₹0.00)';

    return [
      `*KhataCircle Statement — ${customerName}*`,
      `Period: ${periodLabel}`,
      `Total Given: ${formatCurrency(analytics.totalGave)} (${analytics.gaveCount})`,
      `Total Received: ${formatCurrency(analytics.totalGot)} (${analytics.gotCount})`,
      `*Net Balance:* ${netLabel}`,
    ].join('\n');
  }

  /**
   * Build plain-text organized summary for Circle WhatsApp / Telegram sharing
   */
  static buildCircleShareSummaryText(params: {
    circleTitle: string;
    periodLabel: string;
    analytics: CircleAnalyticsSummary;
  }): string {
    const { circleTitle, periodLabel, analytics } = params;
    const settlementLines =
      analytics.settlementOverview.instructions.length > 0
        ? [
            '',
            '*Settlement Plan:*',
            ...analytics.settlementOverview.instructions.slice(0, 6).map(
              (ins) =>
                `• ${ins.fromDisplayName || ins.fromProfileId} -> ${ins.toDisplayName || ins.toProfileId}: ${formatCurrency(ins.amountRupees)}`
            ),
          ]
        : ['All settled up!'];

    return [
      `*KhataCircle Group Statement — ${circleTitle}*`,
      `Period: ${periodLabel}`,
      `Total Spending: ${formatCurrency(analytics.totalSpending)} (${analytics.expenseCount} expenses)`,
      `Members: ${analytics.memberCount}`,
      ...settlementLines,
    ].join('\n');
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

    const wm = getWatermarkPayload();
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8" />
        <meta name="author" content="${escapeHtml(wm.author)}" />
        <meta name="x-kc-sig" content="${escapeHtml(wm.signature)}" />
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
          Generated securely on-device by KhataCircle • Automated ZERO Cycle Split Engine • 100% Local-First<br />
          Made with ❤️ by ${escapeHtml(wm.author)}
        </div>
      </body>
      </html>
    `;

    if (typeof document !== 'undefined') {
      await printHtmlOnWebIframe(html);
      return 'web-printed';
    }

    const { uri } = await Print.printToFileAsync({ html });
    return uri;
  }

  /**
   * Share generated PDF file via Android / iOS system share sheet
   */
  static async sharePdf(uri: string, dialogTitle = 'Share KhataCircle Financial Report'): Promise<void> {
    if (uri === 'web-printed') {
      return;
    }
    const isAvailable = await Sharing.isAvailableAsync();
    if (!isAvailable) {
      throw new Error('Sharing is not available on this device');
    }
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle,
      UTI: 'com.adobe.pdf',
    });
  }
}
