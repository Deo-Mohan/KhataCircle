import { describe, it, expect } from 'vitest';
import {
  formatGroupWhatsAppSummary,
  formatCycleClosedWhatsAppSummary,
  formatPolitePaymentReminder,
} from '../src/utils/whatsappSummary';

describe('WhatsApp & Text Summary Formatter', () => {
  it('formats active group settlement instructions with optional UPI IDs', () => {
    const text = formatGroupWhatsAppSummary({
      groupName: 'Flatmates',
      cycleTitle: 'October Bills',
      totalSpending: 4250,
      engineMode: 'classic',
      instructions: [
        { fromName: 'Rahul', toName: 'You', amountRupees: 850 },
        { fromName: 'Amit', toName: 'Priya', amountRupees: 400, toUpiId: 'priya@okicici' },
      ],
    });

    expect(text).toContain('📒 *KhataCircle Summary* — Flatmates • October Bills');
    expect(text).toContain('💰 Total Spend: ₹4,250.00');
    expect(text).toContain('⚡ Mode: Classic (Direct Hisaab)');
    expect(text).toContain('• Rahul → You: *₹850.00*');
    expect(text).toContain('• Amit → Priya: *₹400.00* (UPI: priya@okicici)');
    expect(text).toContain('— Sent via KhataCircle');
  });

  it('formats all-settled state cleanly when instructions array is empty', () => {
    const text = formatGroupWhatsAppSummary({
      groupName: 'Goa Trip',
      engineMode: 'advance',
      instructions: [],
    });

    expect(text).toContain('Goa Trip');
    expect(text).toContain('🧠 Mode: Advance (Min Transfers)');
    expect(text).toContain('✅ *All settled up!*');
  });

  it('formats finalized cycle closed summary', () => {
    const text = formatCycleClosedWhatsAppSummary({
      cycleTitle: 'Goa Trip',
      cycleNumber: 2,
      totalSpending: 18500,
    });

    expect(text).toContain('✅ *Cycle Finalized & Zeroed!*');
    expect(text).toContain('📁 Goa Trip (Cycle #2)');
    expect(text).toContain('💰 Total Certified Spending: ₹18,500.00');
    expect(text).toContain('✨ Fresh Cycle #3 is now active starting at ₹0.00');
  });

  it('formats a polite payment reminder with UPI details and shop name', () => {
    const text = formatPolitePaymentReminder({
      recipientName: 'Rahul',
      amountRupees: 850,
      senderName: 'Krishna',
      shopName: 'Sharma Kirana',
      upiId: 'krishna@okicici',
      upiLink: 'upi://pay?pa=krishna@okicici&am=850',
    });

    expect(text).toContain('Hi Rahul 👋');
    expect(text).toContain('*₹850.00*');
    expect(text).toContain('(Sharma Kirana)');
    expect(text).toContain('💳 UPI ID: *krishna@okicici*');
    expect(text).toContain('🔗 Pay via UPI: upi://pay?pa=krishna@okicici&am=850');
    expect(text).toContain('Thank you! 🙏 — Krishna');
  });
});
