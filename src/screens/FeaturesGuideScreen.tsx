/**
 * KhataCircle — Features & How-To Guide Screen
 * Explains all Personal Khata, Group Circle, Settlement Engine, Privacy,
 * Sync, Export, and Sharing features in plain, everyday language.
 */

import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { theme } from '../utils/theme';
import { KhataCircleLogo } from '../components/svg/KhataCircleLogo';
import { HandDrawnUnderline } from '../components/svg/HandDrawnUnderline';

type GuideCategory = 'all' | 'personal' | 'engines' | 'privacy' | 'cloud';

interface FeatureItem {
  id: string;
  category: Exclude<GuideCategory, 'all'>;
  emoji: string;
  title: string;
  tag: string;
  summary: string;
  howToUse: string;
}

const FEATURES: FeatureItem[] = [
  {
    id: 'personal-khata',
    category: 'personal',
    emoji: '📒',
    title: 'Personal Khata (Customer Ledgers)',
    tag: '1-on-1 Hisaab',
    summary:
      'Keep a clean record of money you gave ("You Gave ₹") or received ("You Got ₹") with any customer, friend, or shopkeeper. Your running balance updates automatically after every entry.',
    howToUse:
      'Tap + Add New Customer → open their ledger → use You Gave ₹ or You Got ₹. Tap any row to view full details, edit history, or attachments.',
  },
  {
    id: 'fast-numpad',
    category: 'personal',
    emoji: '⌨️',
    title: 'Fast Numpad & Smart Frequent Amounts',
    tag: 'Speed Entry',
    summary:
      'Enter amounts in seconds with a custom numpad featuring +₹100, +₹500, +₹1,000 quick chips and your own frequently used amounts for that customer. Tap outside or use the ▾ button to dismiss anytime.',
    howToUse:
      'Tap the ₹ amount box when adding or editing an entry to open the Fast Numpad, or tap any suggested amount chip.',
  },
  {
    id: 'payment-app-icons',
    category: 'personal',
    emoji: '🪙',
    title: 'Payment Mode Icons (Cash, GPay, PhonePe & More)',
    tag: 'Visual Pay Modes',
    summary:
      'Tag transactions and group expenses with the payment method used — Cash, GPay, PhonePe, Paytm, BHIM, CRED, Amazon Pay, or Bank / Card. Crisp icons appear across ledgers, details, edit history, analytics, and recycle bins.',
    howToUse:
      'Pick a payment app pill under Paid Via / Received Via when adding or editing an entry.',
  },
  {
    id: 'custom-date-time',
    category: 'personal',
    emoji: '🕒',
    title: 'Exact Date & Time Picker',
    tag: 'Precise Timestamps',
    summary:
      'Record backdated entries with exact hours and minutes (AM/PM) so your chronological ledger and edit history stay 100% accurate.',
    howToUse:
      'Tap the Date or Time pill on the Add/Edit Transaction screen to pick a date or type/adjust the exact hour and minute.',
  },
  {
    id: 'settle-full-balance',
    category: 'personal',
    emoji: '✅',
    title: '1-Tap Settle Full Balance',
    tag: 'Instant Square-Up',
    summary:
      'Clear an entire customer balance in one tap without typing the amount manually. KhataCircle automatically picks "You Got" or "You Gave" and fills the exact remaining balance.',
    howToUse:
      'Open any customer ledger with a pending balance and tap the ✅ Settle ₹... quick button to pre-fill and save.',
  },
  {
    id: 'bill-gallery',
    category: 'personal',
    emoji: '🖼️',
    title: 'Customer Receipt & Bill Photo Gallery',
    tag: 'Visual Records',
    summary:
      'Browse every receipt photo and PDF invoice attached across a customer’s transactions in a single visual gallery, and tap any bill to zoom or share.',
    howToUse:
      'Open any customer ledger and tap 🖼️ Bills in the quick actions row.',
  },
  {
    id: 'edit-history',
    category: 'personal',
    emoji: '📝',
    title: 'Edit History & Audit Trail',
    tag: 'Full Transparency',
    summary:
      'Whenever a transaction or group expense amount/note is edited, KhataCircle records the previous values and timestamps so both sides can verify what changed.',
    howToUse:
      'Tap the Edited ℹ️ badge on any modified transaction or expense row to view its edit history table.',
  },
  {
    id: 'swipe-actions',
    category: 'personal',
    emoji: '👆',
    title: 'Swipe Left & Right on Rows',
    tag: 'Quick Gestures',
    summary:
      'Manage customers, groups, and transactions faster without opening menus. On customer and group cards, swipe right to Pin or Delete. On transaction and expense rows, swipe right to Edit or mark Calculated, and swipe left to move to Bin.',
    howToUse:
      'Slide any transaction row right for Edit / Calc, or left for Bin. Slide any customer or group card right for Pin / Delete.',
  },
  {
    id: 'pinning',
    category: 'personal',
    emoji: '📌',
    title: 'Pin Important Customers & Groups',
    tag: 'Up to 3 Pins',
    summary:
      'Keep your most active customers or groups pinned right at the top of your list so you never have to scroll to find them.',
    howToUse:
      'Swipe left-to-right on a customer or group card and tap the Pin icon (you can pin up to 3 items per list).',
  },
  {
    id: 'calculated-till',
    category: 'personal',
    emoji: '⚡',
    title: 'Calculated Till Checkpoint',
    tag: 'Hisaab Milestone',
    summary:
      'Mark a specific transaction as "Calculated Till" once you and your customer have verified the balance up to that point. A golden milestone banner highlights it.',
    howToUse:
      'Swipe right on a transaction and tap Calc (⚡), or tap ↺ on the milestone banner to undo it. Use the "After Prev Calculated" filter to see only newer entries.',
  },
  {
    id: 'recycle-bin',
    category: 'personal',
    emoji: '🗑️',
    title: 'Unified Recycle Bin, 30-Day Auto-Clean & Multi-Select',
    tag: 'Undo & Bulk Restore',
    summary:
      'All deleted Individual and Group entries appear in one Unified Bin (plus per-customer/circle bins) with Source, Month, and Sort filters. Items auto-delete after 30 days with a live countdown. Swiping to delete also shows an instant Undo banner.',
    howToUse:
      'Tap 🗑️ beside the Search bar or in Settings → Unified Recycle Bin. Touch and hold any item to multi-select, Select All, Restore, or Delete permanently.',
  },
  {
    id: 'past-cycle-reports',
    category: 'engines',
    emoji: '📜',
    title: 'Custom Cycle Names & Past Cycle Reports',
    tag: 'Archived History',
    summary:
      'Name a cycle when closing (e.g. Goa Trip) or rename any past cycle anytime. View full Member Contributions, Final Settlements, and tappable itemized expenses — and copy, share, or multi-select delete archived reports.',
    howToUse:
      'Enter a custom name when closing a cycle, or open History to view, rename (✏️), share, or hold-to-delete past cycle reports.',
  },
  {
    id: 'filters-analytics',
    category: 'personal',
    emoji: '📊',
    title: 'Smart Filters & Analytics',
    tag: 'Search & Insights',
    summary:
      'Filter customers by Receive, Pay, or Settled status, or filter transactions by All, Month, Custom Date Range, or After Prev Calculated. Analytics screens visualize spending trends and member shares.',
    howToUse:
      'Use the search bar & filter chips on the dashboard, or tap Analytics inside any customer ledger or group workspace.',
  },
  {
    id: 'split-methods',
    category: 'engines',
    emoji: '🍕',
    title: '6 Group Split Methods (Equal, %, Custom, Itemized, Shares & ±₹)',
    tag: 'Flexible Bill Splitting',
    summary:
      'Split any group expense 6 ways: 1) Equal (=) divides evenly with exact paise rounding; 2) Percentage (%) assigns % shares totaling 100%; 3) Custom (₹) sets exact rupee amounts; 4) Itemized Bill assigns individual items + pro-rated tax/delivery; 5) Shares (1x, 2x, 3x) splits by multipliers like couples or nights stayed; 6) Equal ± ₹ adjusts specific members before splitting the rest equally.',
    howToUse:
      'Tap + Add Expense in a Group → choose any of the 6 split methods. You can also set your preferred default split in Settings.',
  },
  {
    id: 'recurring-bills',
    category: 'engines',
    emoji: '🔁',
    title: 'Recurring Bills & Auto-Expenses',
    tag: 'Monthly Rent & Bills',
    summary:
      'Automate repeating group bills like flat rent, Wi-Fi, electricity, or maid salary on a weekly, monthly, or yearly schedule without re-entering them every cycle.',
    howToUse:
      'Open a Group → tap Recurring Bills to add, pause, or trigger a repeating expense.',
  },
  {
    id: 'engine-classic',
    category: 'engines',
    emoji: '⚡',
    title: 'Classic Engine (Direct Bilateral Netting)',
    tag: 'Engine 1 of 5',
    summary:
      'Settles directly between each pair of people who paid for each other. If you paid ₹20 for Rahul and Rahul paid ₹50 for you, it nets out to You pay Rahul ₹30 — without routing through a third person.',
    howToUse:
      'Recommended when everyone prefers paying back the exact person who paid for them.',
  },
  {
    id: 'engine-advance',
    category: 'engines',
    emoji: '🧠',
    title: 'Advance Engine (Greedy Debt Minimization)',
    tag: 'Engine 2 of 5',
    summary:
      'Splitwise-style optimization that matches the largest debtor with the largest creditor to minimize the total number of payments across the entire group.',
    howToUse:
      'Best for friend groups who want the fewest possible UPI transfers at the end of a trip or month.',
  },
  {
    id: 'engine-pool',
    category: 'engines',
    emoji: '🏦',
    title: 'Single-Pool Engine (Group Treasurer)',
    tag: 'Engine 3 of 5',
    summary:
      'Everyone who owes money pays one designated Treasurer (the member owed the most), and the Treasurer pays out everyone else who is owed money.',
    howToUse:
      'Great for trips, events, or flatmates where one organizer collects and distributes all payments.',
  },
  {
    id: 'engine-exact',
    category: 'engines',
    emoji: '🎯',
    title: 'Exact-Match Optimizer',
    tag: 'Engine 4 of 5',
    summary:
      'First matches exact equal-and-opposite balances (e.g. -₹500 with +₹500) and 3-member zero-sum subgroups before running greedy matching on any remainder.',
    howToUse:
      'Ideal for larger groups (5+ members) to eliminate extra split transfers.',
  },
  {
    id: 'engine-direct',
    category: 'engines',
    emoji: '🧾',
    title: 'Expense-by-Expense Engine (Un-netted)',
    tag: 'Engine 5 of 5',
    summary:
      'Keeps every bill separate without netting across unrelated expenses. Each participant pays their exact share for each expense directly to whoever paid that bill.',
    howToUse:
      'Select this in Settings → Group Settlement Engine when you want strict bill-by-bill reimbursement.',
  },
  {
    id: 'themes-glass-blur',
    category: 'privacy',
    emoji: '🎨',
    title: '3 Themes (Light, Walnut & Dark) + Frosted Blur',
    tag: 'Personalization',
    summary:
      'Switch between Crisp Light, Warm Walnut & Linen, and High-Contrast Dark Mode across every screen, modal, and edit history table — paired with native frosted-glass backdrop blur.',
    howToUse:
      'Open Settings → Appearance to switch themes anytime.',
  },
  {
    id: 'privacy-mode',
    category: 'privacy',
    emoji: '👁️',
    title: 'Privacy Mode (Hide Balances + 1s Peek)',
    tag: 'Shoulder-Surfing Guard',
    summary:
      'Hides all ₹ balances across dashboards, customer rows, and expense lists as ₹•••• so nobody nearby can see your numbers.',
    howToUse:
      'Turn on Privacy Mode in Settings. Press and hold any ₹•••• amount for 1 second to peek — it shows a live 5s → 1s countdown before hiding again.',
  },
  {
    id: 'app-lock',
    category: 'privacy',
    emoji: '🔒',
    title: 'App PIN Lock, Auto-Lock & Biometrics',
    tag: 'Device Security',
    summary:
      'Protect your ledger with a 4-digit PIN, choose when it re-locks after switching apps (Immediate, After 1 min, or After 5 min), and unlock with Fingerprint or Face ID.',
    howToUse:
      'Enable App PIN Lock in Settings → Privacy & Security, then toggle Biometric Unlock and pick your Auto-Lock Timeout.',
  },
  {
    id: 'offline-first',
    category: 'cloud',
    emoji: '📴',
    title: '100% Offline-First Working',
    tag: 'Zero Internet Needed',
    summary:
      'Every customer, transaction, group expense, and attachment is saved locally in an on-device SQLite database first. You can add or edit entries anywhere — even in flights or poor network areas.',
    howToUse:
      'Just use the app normally offline. Pending changes queue up automatically and sync as soon as you reconnect.',
  },
  {
    id: 'google-cloud-sync',
    category: 'cloud',
    emoji: '☁️',
    title: 'Google Account, Email Login & Cloud Sync',
    tag: 'Multi-Device Sync',
    summary:
      'Sign in with Google or Email & Password (with Forgot/Reset Password support) to sync your Personal Khata, Circles, and balances across phones via Supabase.',
    howToUse:
      'Connect your account in Settings → Cloud Sync & Account. Tap Sync Now anytime or keep Auto-Sync enabled.',
  },
  {
    id: 'qr-circle-join',
    category: 'cloud',
    emoji: '📲',
    title: 'QR Code & Circle Invite Codes',
    tag: 'Join Groups Fast',
    summary:
      'Share a short Circle Code or QR code so friends or flatmates can join your shared expense group from their own phone in seconds, with optional creator approval.',
    howToUse:
      'Open a Group → Members / Invite to show the QR or Circle Code, or tap Join Circle on the Groups tab to enter a code.',
  },
  {
    id: 'upi-qr-links',
    category: 'cloud',
    emoji: '💳',
    title: 'UPI QR Card Sharing & Tap-to-Copy',
    tag: '1-Tap Settle',
    summary:
      'Save your UPI ID to display a scannable gradient UPI QR card with your name, UPI ID, and requested amount. Tap any UPI ID to copy it instantly, or share the QR card as a PNG image on WhatsApp.',
    howToUse:
      'Add your UPI ID in Settings → Profile, then tap QR on Pay / Settle or Receive QR in a ledger to copy or share the QR card.',
  },
  {
    id: 'whatsapp-pdf-export',
    category: 'cloud',
    emoji: '📤',
    title: 'WhatsApp Reminders, PDF, CSV & Tally XML',
    tag: 'Share & Export',
    summary:
      'Send WhatsApp payment nudges in Polite, Short, or Formal tone (with optional UPI link), or export clean statements as PDF, CSV, Excel, JSON backup, or Tally XML.',
    howToUse:
      'Pick your reminder tone in Settings → Ledger & Reminder Preferences, and use Share / Export inside any customer, group, or Analytics screen.',
  },
  {
    id: 'shopping-list',
    category: 'personal',
    emoji: '🛒',
    title: 'Offline Shopping List with Check-Off',
    tag: 'New Feature',
    summary:
      'Create a quick grocery or shopping checklist with optional quantity (defaults to 1) and optional price. Check off bought items (crossed out & faded), long-press to multi-select & delete, or Uncheck All from the 3-dot menu.',
    howToUse:
      'Tap the 🛒 icon in the top bar on Home to open your Shopping List, tap + ADD ITEM, and check off items as you shop.',
  },
  {
    id: 'zoom-receipts',
    category: 'personal',
    emoji: '🔍',
    title: 'Compressed, Auto-Named & Zoomable Receipts',
    tag: 'Smart Bills',
    summary:
      'Attached receipt photos are automatically compressed on-device (~150 KB) and named using your note + date. Pinch with two fingers or double-tap to zoom up to 4x, Save to your phone, or Share directly.',
    howToUse:
      'Attach a photo when adding any transaction or group expense, then tap the receipt thumbnail to zoom, Save, or Share.',
  },
  {
    id: 'instant-filters-cashflow',
    category: 'personal',
    emoji: '⚡',
    title: 'Instant Ledger Filters, Cashflow & Double-Entry Guard',
    tag: 'Fast & Safe',
    summary:
      'Filter customer and group timelines with 1 tap (All, This Month, Cash, UPI / Online), see your This Month Gave / Got / Net pill, and get a safety prompt if the exact same amount is entered twice within 2 minutes.',
    howToUse:
      'Use the quick filter chips above any ledger timeline, and toggle the This Month card in Settings → Preferences.',
  },
  {
    id: 'language-packs',
    category: 'privacy',
    emoji: '🌐',
    title: '3 Built-In Modes & Downloadable Language Packs',
    tag: 'Multilingual',
    summary:
      'Choose between English, En + Hinglish (English + Hinglish helper subtitles), or Hinglish (Full) built in — plus tiny (~6 KB) downloadable packs for Hindi, Marathi, Gujarati, Tamil, and Bengali. WhatsApp summaries & reminders also match your active language.',
    howToUse:
      'Open Settings → Language, pick a built-in mode or tap ⬇ Download on your preferred regional language.',
  },
  {
    id: 'multi-currency',
    category: 'personal',
    emoji: '💱',
    title: 'Multi-Currency Display (8 Currencies)',
    tag: 'Global Ready',
    summary:
      'Switch between INR (₹), USD ($), EUR (€), GBP (£), AED, SAR, SGD (S$), and JPY (¥) with automatic Indian or international comma grouping across ledgers, numpad chips, charts, summaries, and the brand coin.',
    howToUse:
      'Open Settings → Ledger & Group Rules → tap Currency to pick your preferred display currency.',
  },
  {
    id: 'google-drive-backup',
    category: 'cloud',
    emoji: '☁️',
    title: 'Compressed Google Drive Backup',
    tag: 'Private App Folder',
    summary:
      'Back up your Personal Khata, Shopping List, and Circles as a compressed archive inside your Google Drive’s hidden App Data folder. KhataCircle never touches any other Drive files, and you can restore or delete your backup anytime.',
    howToUse:
      'Open Settings → Backup & Recovery → Connect Google Account → Back Up to Google Drive Now.',
  },
  {
    id: 'upi-return-prompt',
    category: 'cloud',
    emoji: '⚡',
    title: 'UPI Pay & Smart Return Confirmation',
    tag: '1-Tap Reconcile',
    summary:
      'Launch any installed UPI app directly from Settlement View to pay a Circle member. When you return to KhataCircle, a prompt asks if the payment succeeded so you can mark it settled in one tap.',
    howToUse:
      'Open Who Owes Whom → tap any settlement → tap Pay via UPI App (available when INR is selected).',
  },
  {
    id: 'themes-pastel-pop',
    category: 'privacy',
    emoji: '🎨',
    title: '5 Thoughtful Themes & Frosted Glass',
    tag: 'Eye Comfort',
    summary:
      'Switch between crisp Light, warm Walnut & Linen, Dark, low-glare Night Dim, and vibrant 5-color Pastel Pop with ambient mesh washes and frosted-glass modal blur.',
    howToUse:
      'Open Settings → Appearance & Display and tap any theme card.',
  },
];

const CATEGORIES: Array<{ key: GuideCategory; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'personal', label: 'Ledgers & Swipes' },
  { key: 'engines', label: '5 Engines' },
  { key: 'privacy', label: 'Privacy & Lock' },
  { key: 'cloud', label: 'Cloud & Sharing' },
];

export const FeaturesGuideScreen: React.FC = () => {
  const { colors, isDarkMode, themeMode, t } = useApp();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 16 : 12);

  const [category, setCategory] = useState<GuideCategory>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FEATURES.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.howToUse.toLowerCase().includes(q) ||
        item.tag.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Intro Card */}
        <View
          style={[
            styles.heroCard,
            { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
          ]}
        >
          <View style={styles.heroTopRow}>
            <KhataCircleLogo size={34} textSize={17} />
            <View style={[styles.heroBadge, { backgroundColor: colors.brandTint }]}>
              <Text style={[styles.heroBadgeText, { color: colors.brandPrimary }]}>
                {FEATURES.length} FEATURES
              </Text>
            </View>
          </View>
          <Text style={[styles.heroTitle, { color: colors.inkPrimary }]}>
            {t('features.title')}
          </Text>
          <HandDrawnUnderline width={210} height={8} style={{ marginTop: 1, marginBottom: 6 }} />
          <Text style={[styles.heroSub, { color: colors.inkSecondary }]}>
            {t('features.subtitle')}
          </Text>

          {/* Search Input */}
          <View style={{ position: 'relative', justifyContent: 'center' }}>
            <TextInput
              style={[
                styles.searchInput,
                {
                  backgroundColor: themeMode === 'pastel' ? '#F5F3FF' : colors.surface2,
                  borderColor: themeMode === 'pastel' ? '#A5B4FC' : colors.borderSubtle,
                  color: colors.inkPrimary,
                  paddingRight: query ? 38 : 14,
                },
              ]}
              placeholder="Search features (e.g. gpay, numpad, swipe, pool, offline)..."
              placeholderTextColor={colors.inkTertiary}
              value={query}
              onChangeText={setQuery}
            />
            {query.length > 0 && (
              <TouchableOpacity
                onPress={() => setQuery('')}
                style={{
                  position: 'absolute',
                  right: 10,
                  top: 10,
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  backgroundColor: colors.surface1,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.inkSecondary }}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Category Filter Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {CATEGORIES.map((cat) => {
              const active = category === cat.key;
              return (
                <TouchableOpacity
                  key={cat.key}
                  onPress={() => setCategory(cat.key)}
                  activeOpacity={0.75}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.brandPrimary : colors.surface2,
                      borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? '#FFFFFF' : colors.inkSecondary },
                    ]}
                  >
                    {cat.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Feature Cards */}
        {filtered.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
            ]}
          >
            <Text style={[styles.emptyTitle, { color: colors.inkPrimary }]}>
              No matching features
            </Text>
            <Text style={[styles.emptySub, { color: colors.inkSecondary }]}>
              Try another keyword or switch back to "All".
            </Text>
          </View>
        ) : (
          filtered.map((item) => (
            <View
              key={item.id}
              style={[
                styles.featureCard,
                {
                  backgroundColor: colors.surface1,
                  borderColor: isDarkMode ? '#1E293B' : colors.borderSubtle,
                },
              ]}
            >
              <View style={styles.cardHeader}>
                <View style={[styles.emojiBox, { backgroundColor: colors.brandTint }]}>
                  <Text style={styles.emojiText}>{item.emoji}</Text>
                </View>
                <View style={styles.cardHeaderText}>
                  <Text style={[styles.cardTitle, { color: colors.inkPrimary }]}>
                    {item.title}
                  </Text>
                  <View style={[styles.tagPill, { backgroundColor: colors.surface2 }]}>
                    <Text style={[styles.tagText, { color: colors.brandPrimary }]}>
                      {item.tag}
                    </Text>
                  </View>
                </View>
              </View>

              <Text style={[styles.summaryText, { color: colors.inkSecondary }]}>
                {item.summary}
              </Text>

              <View
                style={[
                  styles.howToBox,
                  { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                ]}
              >
                <Text style={[styles.howToLabel, { color: colors.inkPrimary }]}>
                  HOW TO USE
                </Text>
                <Text style={[styles.howToText, { color: colors.inkSecondary }]}>
                  {item.howToUse}
                </Text>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  heroCard: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    ...theme.brutal.shadowSm,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  heroBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  heroBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  heroTitle: {
    fontSize: 19,
    fontWeight: '800',
    marginBottom: 4,
  },
  heroSub: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  searchInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
    marginBottom: 10,
  },
  chipRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  featureCard: {
    borderRadius: 16,
    padding: 15,
    borderWidth: 1.5,
    ...theme.brutal.shadowSm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  emojiBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 11,
  },
  emojiText: {
    fontSize: 20,
  },
  cardHeaderText: {
    flex: 1,
    gap: 4,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  tagPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  tagText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  summaryText: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 10,
  },
  howToBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  howToLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginBottom: 3,
  },
  howToText: {
    fontSize: 12,
    lineHeight: 17,
  },
  emptyCard: {
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  emptySub: {
    fontSize: 13,
  },
});
