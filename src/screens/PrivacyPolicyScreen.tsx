/**
 * KhataCircle — Privacy Policy Screen
 * Transparent, plain-language summary of how KhataCircle handles local data,
 * shared Circles, camera/receipts, App Lock, and user data controls.
 */

import React from 'react';
import { View, Text, ScrollView, StyleSheet, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { HandDrawnUnderline } from '../components/svg/HandDrawnUnderline';

const POLICY_SECTIONS: Array<{
  emoji: string;
  title: string;
  body: string;
}> = [
  {
    emoji: '📱',
    title: '1. Offline-First Personal Khata & Shopping List',
    body: 'Your Personal Khata customers, transactions, notes, and Shopping List items are stored locally on your device in an encrypted-capable SQLite database. Personal Khata entries stay 100% on your device and are never uploaded to the cloud unless you explicitly sign in with an account for cloud sync or export a backup yourself.',
  },
  {
    emoji: '🤝',
    title: '2. Shared Circles & Cloud Sync',
    body: 'When you create or join a multi-user Expense Circle using an invite code or QR, Circle metadata (title, member display names, join requests, cycles, and shared expenses) is synced through Supabase so all approved Circle members stay in sync. Approval-required mode keeps balances hidden until the Circle owner accepts a join request.',
  },
  {
    emoji: '📷',
    title: '3. Camera, Photos & Receipt Attachments',
    body: 'Camera access is used only when you choose to scan a Circle invite QR code. Photo library access is used only when you attach a receipt, profile photo, or customer avatar. Attached receipt photos are resized and compressed on-device before saving, and named using your note and date.',
  },
  {
    emoji: '🔐',
    title: '4. App Lock, PIN & Biometrics',
    body: 'Your App Lock PIN is stored locally on your device using secure storage. Fingerprint or Face ID unlock uses your device operating system’s native biometric prompt—KhataCircle never reads, stores, or transmits your biometric data.',
  },
  {
    emoji: '🌐',
    title: '5. On-Demand Language Packs',
    body: 'Hinglish and English are built into the app. If you choose to download an additional language pack (such as Hindi, Marathi, Gujarati, Tamil, or Bengali), only that tiny ~6 KB translation file is fetched and cached locally on your device. You can delete downloaded packs anytime in Settings → Language.',
  },
  {
    emoji: '🗑️',
    title: '6. Your Data Control, Backups & Deletion',
    body: 'You are always in control of your records: export a full JSON backup anytime, restore or permanently erase items in the 30-day Recycle Bin, or clear all local app data from Settings → Data & Danger Zone.',
  },
];

export const PrivacyPolicyScreen: React.FC = () => {
  const { colors, isDarkMode } = useApp();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 16 : 12);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.canvas }]}
      contentContainerStyle={[styles.content, { paddingBottom: bottomInset + 24 }]}
      showsVerticalScrollIndicator={false}
    >
      <View
        style={[
          styles.heroCard,
          { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
        ]}
      >
        <View style={[styles.badge, { backgroundColor: colors.brandTint }]}>
          <Text style={[styles.badgeText, { color: colors.brandPrimary }]}>
            PRIVACY & DATA POLICY
          </Text>
        </View>
        <Text style={[styles.heroTitle, { color: colors.inkPrimary }]}>
          Your Ledger Belongs to You
        </Text>
        <HandDrawnUnderline width={180} height={7} style={{ marginTop: 2, marginBottom: 8 }} />
        <Text style={[styles.heroSub, { color: colors.inkSecondary }]}>
          KhataCircle is designed offline-first so your personal financial records remain private on your device.
        </Text>
        <Text style={[styles.updatedText, { color: colors.inkTertiary }]}>
          Last updated: December 2026
        </Text>
      </View>

      {POLICY_SECTIONS.map((sec) => (
        <View
          key={sec.title}
          style={[
            styles.sectionCard,
            {
              backgroundColor: colors.surface1,
              borderColor: colors.borderSubtle,
            },
          ]}
        >
          <View style={styles.sectionHeader}>
            <View
              style={[
                styles.iconBox,
                { backgroundColor: isDarkMode ? '#1F2937' : colors.surface2 },
              ]}
            >
              <Text style={styles.iconEmoji}>{sec.emoji}</Text>
            </View>
            <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>
              {sec.title}
            </Text>
          </View>
          <Text style={[styles.sectionBody, { color: colors.inkSecondary }]}>
            {sec.body}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
  },
  heroCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    marginBottom: 14,
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 10,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  heroSub: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 8,
  },
  updatedText: {
    fontSize: 12,
    fontWeight: '600',
  },
  sectionCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  iconEmoji: {
    fontSize: 17,
  },
  sectionTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
  },
  sectionBody: {
    fontSize: 13.5,
    lineHeight: 20,
  },
});
