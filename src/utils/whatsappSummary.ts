/**
 * KhataCircle — WhatsApp & Text Summary Formatter
 * Pure formatting helpers for sharing group settlement breakdowns,
 * finalized cycle summaries, and payment reminders in the active app language.
 */

import { formatCurrency } from './money';
import { SettlementEngineMode } from '../types/index';
import { AppLanguage } from '../i18n/translations';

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
  language?: AppLanguage;
}

export interface CycleClosedSummaryInput {
  cycleTitle: string;
  cycleNumber: number;
  totalSpending: number;
  language?: AppLanguage;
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
  language?: AppLanguage;
}

let activeSummaryLanguage: AppLanguage = 'en';

export function setActiveSummaryLanguage(lang: AppLanguage): void {
  activeSummaryLanguage = lang;
}

interface SummaryStrings {
  summaryTitle: string;
  totalSpend: string;
  allSettled: string;
  whoOwesWhom: string;
  sentVia: string;
  cycleClosedTitle: string;
  totalCertified: string;
  freshCycleStarts: (nextNum: number, zero: string) => string;
  shortReminder: (name: string, amt: string, shop: string) => string;
  formalGreeting: (name: string) => string;
  formalBody: (amt: string, shop: string) => string;
  formalRegards: string;
  politeGreeting: (name: string) => string;
  politeBody: (amt: string, shop: string) => string;
  thankYou: string;
}

const SUMMARY_STRINGS: Record<'en' | 'hinglish' | 'hi' | 'mr' | 'gu' | 'ta' | 'bn', SummaryStrings> = {
  en: {
    summaryTitle: 'KhataCircle Summary',
    totalSpend: 'Total Spend',
    allSettled: '✅ *All settled up!* Everyone is squared up at',
    whoOwesWhom: '💸 *Who Owes Whom:*',
    sentVia: '— Sent via KhataCircle',
    cycleClosedTitle: '✅ *Cycle Finalized & Zeroed!*',
    totalCertified: '💰 Total Certified Spending:',
    freshCycleStarts: (n, z) => `✨ Fresh Cycle #${n} is now active starting at ${z}`,
    shortReminder: (n, a, s) => `Hi ${n}, reminder for *${a}* due on KhataCircle${s}.`,
    formalGreeting: (n) => `Dear ${n},`,
    formalBody: (a, s) => `This is a payment reminder regarding your pending balance of *${a}* on our KhataCircle ledger${s}.`,
    formalRegards: 'Regards,',
    politeGreeting: (n) => `Hi ${n} 👋`,
    politeBody: (a, s) => `Gentle reminder for *${a}* pending on our KhataCircle ledger${s}.`,
    thankYou: 'Thank you! 🙏',
  },
  hinglish: {
    summaryTitle: 'KhataCircle Hisaab',
    totalSpend: 'Kul Kharcha',
    allSettled: '✅ *Sab hisaab barabar!* Sabhi ka balance hai',
    whoOwesWhom: '💸 *Kisko Kitne Dene Hain:*',
    sentVia: '— KhataCircle se bheja gaya',
    cycleClosedTitle: '✅ *Cycle Finalize & Zero Ho Gaya!*',
    totalCertified: '💰 Kul Pakka Kharcha:',
    freshCycleStarts: (n, z) => `✨ Naya Cycle #${n} ab ${z} se shuru ho gaya hai`,
    shortReminder: (n, a, s) => `Namaste ${n}, KhataCircle${s} par *${a}* ka hisaab baaki hai.`,
    formalGreeting: (n) => `Aadarniya ${n} ji,`,
    formalBody: (a, s) => `KhataCircle${s} par aapka *${a}* ka balance baaki hai. Kripya samay par bhugtan karein.`,
    formalRegards: 'Dhanyavaad,',
    politeGreeting: (n) => `Namaste ${n} ji 👋`,
    politeBody: (a, s) => `KhataCircle${s} par aapka *${a}* ka hisaab baaki hai. Kripya check kar lein.`,
    thankYou: 'Dhanyavaad! 🙏',
  },
  hi: {
    summaryTitle: 'KhataCircle हिसाब',
    totalSpend: 'कुल खर्च',
    allSettled: '✅ *सभी हिसाब बराबर!* सभी का बैलेंस है',
    whoOwesWhom: '💸 *किसे कितने देने हैं:*',
    sentVia: '— KhataCircle द्वारा भेजा गया',
    cycleClosedTitle: '✅ *साइकल पूरा और शून्य हो गया!*',
    totalCertified: '💰 कुल प्रमाणित खर्च:',
    freshCycleStarts: (n, z) => `✨ नया साइकल #${n} अब ${z} से शुरू हो गया है`,
    shortReminder: (n, a, s) => `नमस्ते ${n}, KhataCircle${s} पर *${a}* की राशि बाकी है।`,
    formalGreeting: (n) => `प्रिय ${n},`,
    formalBody: (a, s) => `KhataCircle${s} पर आपकी *${a}* की राशि शेष है। कृपया भुगतान करें।`,
    formalRegards: 'सादर,',
    politeGreeting: (n) => `नमस्ते ${n} जी 👋`,
    politeBody: (a, s) => `KhataCircle${s} पर आपका *${a}* का हिसाब बाकी है। कृपया देख लें।`,
    thankYou: 'धन्यवाद! 🙏',
  },
  mr: {
    summaryTitle: 'KhataCircle हिशोब',
    totalSpend: 'एकूण खर्च',
    allSettled: '✅ *सर्व हिशोब पूर्ण!* सर्वांची शिल्लक आहे',
    whoOwesWhom: '💸 *कोणी कोणाला किती द्यायचे:*',
    sentVia: '— KhataCircle मधून पाठवले',
    cycleClosedTitle: '✅ *सायकल पूर्ण आणि शून्य झाली!*',
    totalCertified: '💰 एकूण प्रमाणित खर्च:',
    freshCycleStarts: (n, z) => `✨ नवीन सायकल #${n} आता ${z} पासून सुरू झाली आहे`,
    shortReminder: (n, a, s) => `नमस्कार ${n}, KhataCircle${s} वर *${a}* रक्कम बाकी आहे.`,
    formalGreeting: (n) => `प्रिय ${n},`,
    formalBody: (a, s) => `KhataCircle${s} वर तुमची *${a}* रक्कम बाकी आहे. कृपया पेमेंट करा.`,
    formalRegards: 'आपला,',
    politeGreeting: (n) => `नमस्कार ${n} 👋`,
    politeBody: (a, s) => `KhataCircle${s} वर तुमचा *${a}* चा हिशोब बाकी आहे. कृपया तपासा.`,
    thankYou: 'धन्यवाद! 🙏',
  },
  gu: {
    summaryTitle: 'KhataCircle હિસાબ',
    totalSpend: 'કુલ ખર્ચ',
    allSettled: '✅ *બધો હિસાબ પૂરો!* બધાનું બેલેન્સ છે',
    whoOwesWhom: '💸 *કોણે કોને કેટલા આપવાના છે:*',
    sentVia: '— KhataCircle દ્વારા મોકલેલ',
    cycleClosedTitle: '✅ *સાયકલ પૂર્ણ અને શૂન્ય થઈ!*',
    totalCertified: '💰 કુલ પ્રમાણિત ખર્ચ:',
    freshCycleStarts: (n, z) => `✨ નવી સાયકલ #${n} હવે ${z} થી શરૂ થઈ છે`,
    shortReminder: (n, a, s) => `નમસ્તે ${n}, KhataCircle${s} પર *${a}* બાકી છે.`,
    formalGreeting: (n) => `પ્રિય ${n},`,
    formalBody: (a, s) => `KhataCircle${s} પર તમારું *${a}* બેલેન્સ બાકી છે. કૃપા કરીને ચુકવણી કરો.`,
    formalRegards: 'આભાર સહ,',
    politeGreeting: (n) => `નમસ્તે ${n} 👋`,
    politeBody: (a, s) => `KhataCircle${s} પર તમારો *${a}* નો હિસાબ બાકી છે.`,
    thankYou: 'આભાર! 🙏',
  },
  ta: {
    summaryTitle: 'KhataCircle கணக்கு',
    totalSpend: 'மொத்த செலவு',
    allSettled: '✅ *எல்லாம் தீர்க்கப்பட்டது!* அனைவரின் இருப்பு',
    whoOwesWhom: '💸 *யார் யாருக்கு எவ்வளவு கொடுக்க வேண்டும்:*',
    sentVia: '— KhataCircle வழியாக அனுப்பப்பட்டது',
    cycleClosedTitle: '✅ *சுழற்சி முடிந்து பூஜ்ஜியமானது!*',
    totalCertified: '💰 மொத்த செலவு:',
    freshCycleStarts: (n, z) => `✨ புதிய சுழற்சி #${n} இப்போது ${z} உடன் தொடங்குகிறது`,
    shortReminder: (n, a, s) => `வணக்கம் ${n}, KhataCircle${s} இல் *${a}* நிலுவையில் உள்ளது.`,
    formalGreeting: (n) => `அன்புள்ள ${n},`,
    formalBody: (a, s) => `KhataCircle${s} இல் உங்கள் *${a}* நிலுவைத் தொகை உள்ளது. தயவுசெய்து செலுத்தவும்.`,
    formalRegards: 'நன்றி,',
    politeGreeting: (n) => `வணக்கம் ${n} 👋`,
    politeBody: (a, s) => `KhataCircle${s} இல் உங்கள் *${a}* கணக்கு நிலுவையில் உள்ளது.`,
    thankYou: 'நன்றி! 🙏',
  },
  bn: {
    summaryTitle: 'KhataCircle হিসাব',
    totalSpend: 'মোট খরচ',
    allSettled: '✅ *সব হিসাব মিটে গেছে!* সবার ব্যালেন্স',
    whoOwesWhom: '💸 *কে কাকে কত দেবে:*',
    sentVia: '— KhataCircle থেকে পাঠানো হয়েছে',
    cycleClosedTitle: '✅ *সাইকেল সম্পন্ন এবং শূন্য হয়েছে!*',
    totalCertified: '💰 মোট খরচ:',
    freshCycleStarts: (n, z) => `✨ নতুন সাইকেল #${n} এখন ${z} দিয়ে শুরু হয়েছে`,
    shortReminder: (n, a, s) => `নমস্কার ${n}, KhataCircle${s}-এ *${a}* বাকি আছে।`,
    formalGreeting: (n) => `প্রিয় ${n},`,
    formalBody: (a, s) => `KhataCircle${s}-এ আপনার *${a}* টাকা বকেয়া আছে। অনুগ্রহ করে পরিশোধ করুন।`,
    formalRegards: 'ধন্যবাদান্তে,',
    politeGreeting: (n) => `নমস্কার ${n} 👋`,
    politeBody: (a, s) => `KhataCircle${s}-এ আপনার *${a}* টাকার হিসাব বাকি আছে।`,
    thankYou: 'ধন্যবাদ! 🙏',
  },
};

function getStrings(lang?: AppLanguage): SummaryStrings {
  const resolved = lang || activeSummaryLanguage;
  if (resolved === 'en_hinglish' || resolved === 'en') return SUMMARY_STRINGS.en;
  return SUMMARY_STRINGS[resolved] || SUMMARY_STRINGS.en;
}

export function formatGroupWhatsAppSummary(input: GroupSummaryInput): string {
  const s = getStrings(input.language);
  const headerParts: string[] = [];
  if (input.groupName?.trim()) headerParts.push(input.groupName.trim());
  if (input.cycleTitle?.trim()) headerParts.push(input.cycleTitle.trim());

  const titleSuffix = headerParts.length > 0 ? ` — ${headerParts.join(' • ')}` : '';
  const lines: string[] = [`📒 *${s.summaryTitle}*${titleSuffix}`];

  if (typeof input.totalSpending === 'number' && input.totalSpending > 0) {
    lines.push(`💰 ${s.totalSpend}: ${formatCurrency(input.totalSpending)}`);
  }

  lines.push('');

  if (input.instructions.length === 0) {
    lines.push(`${s.allSettled} ${formatCurrency(0)}.`);
  } else {
    lines.push(s.whoOwesWhom);
    for (const item of input.instructions) {
      const upiNote = item.toUpiId?.trim() ? ` (UPI: ${item.toUpiId.trim()})` : '';
      lines.push(
        `• ${item.fromName} → ${item.toName}: *${formatCurrency(item.amountRupees)}*${upiNote}`
      );
    }
  }

  lines.push('');
  lines.push(s.sentVia);
  return lines.join('\n');
}

export function formatCycleClosedWhatsAppSummary(input: CycleClosedSummaryInput): string {
  const s = getStrings(input.language);
  const lines: string[] = [
    s.cycleClosedTitle,
    `📁 ${input.cycleTitle} (Cycle #${input.cycleNumber})`,
    `${s.totalCertified} ${formatCurrency(input.totalSpending)}`,
    s.freshCycleStarts(input.cycleNumber + 1, formatCurrency(0)),
    '',
    s.sentVia,
  ];
  return lines.join('\n');
}

export function formatPolitePaymentReminder(input: PoliteReminderInput): string {
  const s = getStrings(input.language);
  const name = input.recipientName.trim() || 'there';
  const shopSuffix = input.shopName?.trim() ? ` (${input.shopName.trim()})` : '';
  const tone: ReminderTone = input.tone || 'polite';
  const shouldIncludeUpi = input.includeUpi !== false;
  const amountText = formatCurrency(input.amountRupees);

  if (tone === 'short') {
    const lines: string[] = [s.shortReminder(name, amountText, shopSuffix)];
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
      s.formalGreeting(name),
      '',
      s.formalBody(amountText, shopSuffix),
    ];
    if (shouldIncludeUpi && input.upiId?.trim()) {
      lines.push(`UPI ID: *${input.upiId.trim()}*`);
    }
    if (shouldIncludeUpi && input.upiLink?.trim()) {
      lines.push(`Payment Link: ${input.upiLink.trim()}`);
    }
    lines.push('');
    lines.push(
      input.senderName?.trim()
        ? `${s.formalRegards}\n${input.senderName.trim()}`
        : `${s.formalRegards}\nKhataCircle`
    );
    return lines.join('\n');
  }

  const lines: string[] = [
    s.politeGreeting(name),
    '',
    s.politeBody(amountText, shopSuffix),
  ];

  if (shouldIncludeUpi && input.upiId?.trim()) {
    lines.push(`💳 UPI ID: *${input.upiId.trim()}*`);
  }
  if (shouldIncludeUpi && input.upiLink?.trim()) {
    lines.push(`🔗 Pay via UPI: ${input.upiLink.trim()}`);
  }

  lines.push('');
  lines.push(input.senderName?.trim() ? `${s.thankYou} — ${input.senderName.trim()}` : s.thankYou);
  return lines.join('\n');
}
