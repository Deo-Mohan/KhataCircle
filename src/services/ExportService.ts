/**
 * KhataCircle — Export Service
 * Exports Customer Ledgers and Group Expenses to Excel (CSV) and Tally Prime / Tally.ERP 9 XML format.
 * Supports direct browser file download on Web and native sharing on Android/iOS.
 */

import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import type { Customer, PersonalTransaction, Group, ExpenseCycle, GroupExpense, GroupMember } from '../types/index';
import { getWatermarkPayload } from '../core/CreatorWatermark';

function escapeCsvField(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '""';
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return `"${str}"`;
}

function escapeXml(str: string | null | undefined): string {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatTallyDate(isoDate: string): string {
  try {
    const d = new Date(isoDate);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}${mm}${dd}`;
  } catch {
    return '20260101';
  }
}

export class ExportService {
  /**
   * Export Customer Ledger to standard CSV (opens natively in Excel, Google Sheets)
   */
  static exportCustomerToCsv(customer: Customer, transactions: PersonalTransaction[]): string {
    const BOM = '\uFEFF'; // UTF-8 BOM so Excel properly renders Indian Rupees & Unicode
    const lines: string[] = [];

    // Header metadata
    lines.push(`KhataCircle Customer Ledger Statement`);
    lines.push(`Customer Name:,${escapeCsvField(customer.name)}`);
    lines.push(`Phone Number:,${escapeCsvField(customer.phoneNumber || 'N/A')}`);
    lines.push(`Shop / Business:,${escapeCsvField(customer.defaultShopName || 'N/A')}`);
    lines.push(`Export Date:,${escapeCsvField(new Date().toLocaleDateString('en-IN'))}`);
    lines.push(`Net Balance:,${escapeCsvField(`₹ ${customer.currentNetBalance.toFixed(2)}`)}`);
    lines.push(``); // Empty spacer

    // Column headers
    lines.push(
      [
        'Date',
        'Time',
        'Transaction Type',
        'Debit / Aapne Diye (₹)',
        'Credit / Aapko Mile (₹)',
        'Store / Shop',
        'Notes / Voucher',
      ].join(',')
    );

    const sorted = [...transactions].sort(
      (a, b) => new Date(a.transactionDate).getTime() - new Date(b.transactionDate).getTime()
    );

    for (const t of sorted) {
      const d = new Date(t.transactionDate);
      const dateStr = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      const timeStr = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      const isGave = t.type === 'gave';
      const gaveVal = isGave ? t.amount.toFixed(2) : '0.00';
      const gotVal = !isGave ? t.amount.toFixed(2) : '0.00';

      lines.push(
        [
          escapeCsvField(dateStr),
          escapeCsvField(timeStr),
          escapeCsvField(isGave ? 'Payment Given (You Gave)' : 'Payment Received (You Got)'),
          escapeCsvField(gaveVal),
          escapeCsvField(gotVal),
          escapeCsvField(t.shopBusinessName || ''),
          escapeCsvField(t.note || ''),
        ].join(',')
      );
    }

    return BOM + lines.join('\r\n');
  }

  /**
   * Export Customer Ledger to Tally XML (Tally Prime / Tally.ERP 9)
   */
  static exportCustomerToTallyXml(
    customer: Customer,
    transactions: PersonalTransaction[],
    companyName: string = 'KhataCircle'
  ): string {
    const sorted = [...transactions].sort(
      (a, b) => new Date(a.transactionDate).getTime() - new Date(b.transactionDate).getTime()
    );

    const partyLedger = escapeXml(customer.name.trim() || 'Customer Account');

    const voucherXmlList = sorted
      .map((t, idx) => {
        const tallyDate = formatTallyDate(t.transactionDate);
        const isGave = t.type === 'gave';
        const vchType = isGave ? 'Payment' : 'Receipt';
        const amount = t.amount.toFixed(2);
        const narration = escapeXml(
          `${t.note || (isGave ? 'Payment Given' : 'Payment Received')}${
            t.shopBusinessName ? ` at ${t.shopBusinessName}` : ''
          } (Ref: ${t.id.slice(0, 8)})`
        );

        if (isGave) {
          // You Gave (Payment): Debit Customer, Credit Cash
          return `
      <TALLYMESSAGE xmlns:UDF="TallyUDF">
        <VOUCHER VCHTYPE="${vchType}" ACTION="Create">
          <DATE>${tallyDate}</DATE>
          <VOUCHERTYPENAME>${vchType}</VOUCHERTYPENAME>
          <VOUCHERNUMBER>KC-${idx + 1}</VOUCHERNUMBER>
          <NARRATION>${narration}</NARRATION>
          <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>${partyLedger}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
            <AMOUNT>-${amount}</AMOUNT>
          </ALLLEDGERENTRIES.LIST>
          <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>Cash</LEDGERNAME>
            <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
            <AMOUNT>${amount}</AMOUNT>
          </ALLLEDGERENTRIES.LIST>
        </VOUCHER>
      </TALLYMESSAGE>`;
        } else {
          // You Got (Receipt): Debit Cash, Credit Customer
          return `
      <TALLYMESSAGE xmlns:UDF="TallyUDF">
        <VOUCHER VCHTYPE="${vchType}" ACTION="Create">
          <DATE>${tallyDate}</DATE>
          <VOUCHERTYPENAME>${vchType}</VOUCHERTYPENAME>
          <VOUCHERNUMBER>KC-${idx + 1}</VOUCHERNUMBER>
          <NARRATION>${narration}</NARRATION>
          <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>Cash</LEDGERNAME>
            <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
            <AMOUNT>-${amount}</AMOUNT>
          </ALLLEDGERENTRIES.LIST>
          <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>${partyLedger}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
            <AMOUNT>${amount}</AMOUNT>
          </ALLLEDGERENTRIES.LIST>
        </VOUCHER>
      </TALLYMESSAGE>`;
        }
      })
      .join('\n');

    const wm = getWatermarkPayload();
    return `<?xml version="1.0" encoding="utf-8"?>
<!-- Generated by KhataCircle | Author: ${escapeXml(wm.author)} | Sig: ${wm.shortSignature} -->
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${escapeXml(companyName)}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
${voucherXmlList}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
  }

  /**
   * Export Group Cycle Expenses to standard CSV
   */
  static exportGroupExpensesToCsv(
    group: Group,
    cycle: ExpenseCycle,
    expenses: GroupExpense[],
    members: GroupMember[]
  ): string {
    const BOM = '\uFEFF';
    const lines: string[] = [];

    const memberMap = new Map<string, string>();
    for (const m of members) {
      const pid = m.profileId || m.userId;
      if (pid) memberMap.set(pid, m.displayName || m.userEmail);
    }

    lines.push(`KhataCircle Group Cycle Report`);
    lines.push(`Circle Title:,${escapeCsvField(group.title)}`);
    lines.push(`Category:,${escapeCsvField(group.category)}`);
    lines.push(`Cycle:,${escapeCsvField(cycle.cycleTitle)}`);
    lines.push(`Export Date:,${escapeCsvField(new Date().toLocaleDateString('en-IN'))}`);
    lines.push(`Total Expenses:,${escapeCsvField(`₹ ${cycle.totalSpending.toFixed(2)}`)}`);
    lines.push(``);

    lines.push(
      [
        'Date',
        'Time',
        'Expense Description',
        'Paid By',
        'Category',
        'Split Type',
        'Amount (₹)',
        'Shop / Store',
      ].join(',')
    );

    const sorted = [...expenses].sort(
      (a, b) => new Date(a.expenseDate).getTime() - new Date(b.expenseDate).getTime()
    );

    for (const e of sorted) {
      const d = new Date(e.expenseDate);
      const dateStr = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      const timeStr = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      const payerName = memberMap.get(e.payerProfileId) || 'Member';

      lines.push(
        [
          escapeCsvField(dateStr),
          escapeCsvField(timeStr),
          escapeCsvField(e.description),
          escapeCsvField(payerName),
          escapeCsvField(e.category || 'Other'),
          escapeCsvField(e.splitType),
          escapeCsvField(e.totalAmount.toFixed(2)),
          escapeCsvField(e.shopBusinessName || ''),
        ].join(',')
      );
    }

    return BOM + lines.join('\r\n');
  }

  /**
   * Export Group Expenses to Tally XML
   */
  static exportGroupExpensesToTallyXml(
    group: Group,
    cycle: ExpenseCycle,
    expenses: GroupExpense[],
    members: GroupMember[],
    companyName: string = 'KhataCircle'
  ): string {
    const memberMap = new Map<string, string>();
    for (const m of members) {
      const pid = m.profileId || m.userId;
      if (pid) memberMap.set(pid, m.displayName || m.userEmail);
    }

    const sorted = [...expenses].sort(
      (a, b) => new Date(a.expenseDate).getTime() - new Date(b.expenseDate).getTime()
    );

    const vouchers = sorted
      .map((e, idx) => {
        const tallyDate = formatTallyDate(e.expenseDate);
        const payerName = escapeXml(memberMap.get(e.payerProfileId) || 'Group Member');
        const expenseCategory = escapeXml(e.category ? `${e.category} Expenses` : 'General Expenses');
        const amount = e.totalAmount.toFixed(2);
        const narration = escapeXml(
          `${e.description} (${group.title} - ${cycle.cycleTitle})${
            e.shopBusinessName ? ` at ${e.shopBusinessName}` : ''
          }`
        );

        return `
      <TALLYMESSAGE xmlns:UDF="TallyUDF">
        <VOUCHER VCHTYPE="Journal" ACTION="Create">
          <DATE>${tallyDate}</DATE>
          <VOUCHERTYPENAME>Journal</VOUCHERTYPENAME>
          <VOUCHERNUMBER>GRP-${idx + 1}</VOUCHERNUMBER>
          <NARRATION>${narration}</NARRATION>
          <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>${expenseCategory}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
            <AMOUNT>-${amount}</AMOUNT>
          </ALLLEDGERENTRIES.LIST>
          <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>${payerName}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
            <AMOUNT>${amount}</AMOUNT>
          </ALLLEDGERENTRIES.LIST>
        </VOUCHER>
      </TALLYMESSAGE>`;
      })
      .join('\n');

    const wm = getWatermarkPayload();
    return `<?xml version="1.0" encoding="utf-8"?>
<!-- Generated by KhataCircle | Author: ${escapeXml(wm.author)} | Sig: ${wm.shortSignature} -->
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${escapeXml(companyName)}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
${vouchers}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
  }

  /**
   * Universal File Downloader / Native Sharer
   * Automatically downloads file on web or launches Android/iOS share sheet.
   */
  static async downloadOrShareFile(params: {
    content: string;
    filename: string;
    mimeType: string;
    dialogTitle?: string;
  }): Promise<void> {
    const { content, filename, mimeType, dialogTitle = 'Export KhataCircle Data' } = params;

    // Web execution: Direct anchor download
    if (typeof document !== 'undefined') {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return;
    }

    // Native execution: Write actual file (.csv / .xml) to cache directory and share via native share sheet
    try {
      const isAvailable = await Sharing.isAvailableAsync();
      if (!isAvailable) {
        throw new Error('Sharing is not supported on this platform');
      }

      const { File, Paths } = await import('expo-file-system');
      const file = new File(Paths.cache, filename);
      file.create({ overwrite: true });
      await file.write(content);

      await Sharing.shareAsync(file.uri, {
        mimeType,
        dialogTitle,
      });
    } catch (err) {
      console.warn('[ExportService] File write/share error, falling back:', err);
      const html = `<pre style="font-family: monospace; font-size: 11px; white-space: pre-wrap;">${escapeXml(
        content
      )}</pre>`;
      const { uri } = await Print.printToFileAsync({ html });
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle,
      });
    }
  }
}
