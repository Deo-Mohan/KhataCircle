/**
 * KhataCircle — WhatsApp & Text Summary Formatter
 * Pure formatting helpers for sharing group settlement breakdowns and
 * finalized cycle summaries with friends who may not have the app installed.
 */

import { formatCurrency } from './money';
import { SettlementEngineMode } from '../types/index';
import { SettlementEngine } from '../services/SettlementEngine';

export interface SummaryInstructionItem {
  fromName: string;
  toName: string;
  amountRupees: number;
  toUpiId?: string;
}

export interface GroupSummaryInput {
  groupName?: string;
  cycleTitle?: string;
  totalSpending?: number;
  engineMode?: SettlementEngineMode;
  instructions: SummaryInstructionItem[];
}

export interface CycleClosedSummaryInput {
  cycleTitle: string;
  cycleNumber: number;
  totalSpending: number;
}

export type ReminderTone = 'polite' | 'short' | 'formal';

export interface PoliteReminderInput {
  recipientName: string;
  amountRupees: number;
  senderName?: string;
  shopName?: string;
  upiId?: string;
  upiLink?: string;
  tone?: ReminderTone;
  includeUpi?: boolean;
}

export function formatGroupWhatsAppSummary(input: GroupSummaryInput): string {
  const headerParts: string[] = [];
  if (input.groupName?.trim()) headerParts.push(input.groupName.trim());
  if (input.cycleTitle?.trim()) headerParts.push(input.cycleTitle.trim());

  const titleSuffix = headerParts.length > 0 ? ` — ${headerParts.join(' • ')}` : '';
  const lines: string[] = [`📒 *KhataCircle Summary*${titleSuffix}`];

  if (typeof input.totalSpending === 'number' && input.totalSpending > 0) {
    lines.push(`💰 Total Spend: ${formatCurrency(input.totalSpending)}`);
  }

  if (input.engineMode) {
    lines.push(SettlementEngine.getEngineMeta(input.engineMode).summaryLine);
  }

  lines.push('');

  if (input.instructions.length === 0) {
    lines.push('✅ *All settled up!* Everyone is squared up at ₹0.00.');
  } else {
    lines.push('💸 *Who Owes Whom:*');
    for (const item of input.instructions) {
      const upiNote = item.toUpiId?.trim() ? ` (UPI: ${item.toUpiId.trim()})` : '';
      lines.push(
        `• ${item.fromName} → ${item.toName}: *${formatCurrency(item.amountRupees)}*${upiNote}`
      );
    }
  }

  lines.push('');
  lines.push('— Sent via KhataCircle');
  return lines.join('\n');
}

export function formatCycleClosedWhatsAppSummary(input: CycleClosedSummaryInput): string {
  const lines: string[] = [
    '✅ *Cycle Finalized & Zeroed!*',
    `📁 ${input.cycleTitle} (Cycle #${input.cycleNumber})`,
    `💰 Total Certified Spending: ${formatCurrency(input.totalSpending)}`,
    `✨ Fresh Cycle #${input.cycleNumber + 1} is now active starting at ₹0.00`,
    '',
    '— Sent via KhataCircle',
  ];
  return lines.join('\n');
}

export function formatPolitePaymentReminder(input: PoliteReminderInput): string {
  const name = input.recipientName.trim() || 'there';
  const shopSuffix = input.shopName?.trim() ? ` (${input.shopName.trim()})` : '';
  const tone: ReminderTone = input.tone || 'polite';
  const shouldIncludeUpi = input.includeUpi !== false;
  const amountText = formatCurrency(input.amountRupees);

  if (tone === 'short') {
    const lines: string[] = [
      `Hi ${name}, reminder for *${amountText}* due on KhataCircle${shopSuffix}.`,
    ];
    if (shouldIncludeUpi && input.upiId?.trim()) {
      lines.push(`UPI: *${input.upiId.trim()}*`);
    }
    if (shouldIncludeUpi && input.upiLink?.trim()) {
      lines.push(`Pay: ${input.upiLink.trim()}`);
    }
    if (input.senderName?.trim()) {
      lines.push(`— ${input.senderName.trim()}`);
    }
    return lines.join('\n');
  }

  if (tone === 'formal') {
    const lines: string[] = [
      `Dear ${name},`,
      '',
      `This is a payment reminder regarding your pending balance of *${amountText}* on our KhataCircle ledger${shopSuffix}.`,
    ];
    if (shouldIncludeUpi && input.upiId?.trim()) {
      lines.push(`UPI ID: *${input.upiId.trim()}*`);
    }
    if (shouldIncludeUpi && input.upiLink?.trim()) {
      lines.push(`Payment Link: ${input.upiLink.trim()}`);
    }
    lines.push('');
    lines.push(input.senderName?.trim() ? `Regards,\n${input.senderName.trim()}` : 'Regards,\nKhataCircle');
    return lines.join('\n');
  }

  const lines: string[] = [
    `Hi ${name} 👋`,
    '',
    `Gentle reminder for *${amountText}* pending on our KhataCircle ledger${shopSuffix}.`,
  ];

  if (shouldIncludeUpi && input.upiId?.trim()) {
    lines.push(`💳 UPI ID: *${input.upiId.trim()}*`);
  }
  if (shouldIncludeUpi && input.upiLink?.trim()) {
    lines.push(`🔗 Pay via UPI: ${input.upiLink.trim()}`);
  }

  lines.push('');
  lines.push(input.senderName?.trim() ? `Thank you! 🙏 — ${input.senderName.trim()}` : 'Thank you! 🙏');
  return lines.join('\n');
}
