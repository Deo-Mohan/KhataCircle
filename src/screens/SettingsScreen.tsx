/**
 * KhataCircle — Settings & Preferences Screen
 * Modern premium fintech settings:
 * 1. User Profile & UPI ID management (with inline edit)
 * 2. Security & PIN Lock controls
 * 3. App preferences (Currency, Numbering, Split defaults)
 * 4. Data & storage management (On-device SQLite, Backup & Optimize)
 * 5. About KhataCircle & Clean Sign-Out
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Switch,
  Alert,
  TextInput,
  ActivityIndicator,
  Platform,
  Share,
  LayoutAnimation,
} from 'react-native';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { DefaultSplitPreference, SettlementEngineMode } from '../types/index';
import { useApp } from '../context/AppContext';
import { OfflineBanner } from '../components/OfflineBanner';
import { DecorativeCorner } from '../components/svg/DecorativeCorner';
import { QrCodeIcon, ResetArrowIcon, CameraIcon } from '../components/svg/LedgerIcons';
import { UpiQrModal } from '../components/UpiQrModal';
import { validateUpiId, sanitizeUpiId } from '../utils/upi';
import { SUPPORTED_CURRENCIES } from '../utils/money';
import { dataEventHub } from '../core/DataEventHub';
import { KhataCircleLogo, KhataCircleEmblem } from '../components/svg/KhataCircleLogo';
import { theme, ThemeMode } from '../utils/theme';
import {
  LANGUAGE_OPTIONS,
  BUILTIN_LANGUAGE_OPTIONS,
  DOWNLOADABLE_LANGUAGE_OPTIONS,
  DownloadableLanguage,
} from '../i18n/translations';
import { AvatarBadge } from '../components/AvatarBadge';
import { pickAvatarImage } from '../utils/imagePicker';
import { PinPromptModal } from '../components/PinPromptModal';
import { CreatorBadge } from '../components/CreatorBadge';
import { HandDrawnUnderline } from '../components/svg/HandDrawnUnderline';
import { PastelBackdrop } from '../components/PastelBackdrop';
import { recordBackupCompleted } from '../utils/backupNudge';
import { StatusPill } from '../components/StatusPill';
import { triggerLightHaptic } from '../utils/haptics';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'Settings'>;

const THEME_OPTIONS: Array<{
  mode: ThemeMode;
  label: string;
  subtitle: string;
  bgDot: string;
  inkDot: string;
}> = [
  {
    mode: 'light',
    label: '☀️ Light',
    subtitle: 'Crisp paper',
    bgDot: '#FDFBF7',
    inkDot: '#4F46E5',
  },
  {
    mode: 'walnut',
    label: '🪵 Walnut & Linen',
    subtitle: 'Paper & ink',
    bgDot: '#F9EBDE',
    inkDot: '#815854',
  },
  {
    mode: 'dark',
    label: '🌙 Dark',
    subtitle: 'Midnight slate',
    bgDot: '#090D16',
    inkDot: '#6366F1',
  },
  {
    mode: 'dim',
    label: '🕯️ Night Dim',
    subtitle: 'Low glare',
    bgDot: '#16181D',
    inkDot: '#6E77A8',
  },
  {
    mode: 'pastel',
    label: '🎨 Pastel Pop',
    subtitle: '5-color vibrant',
    bgDot: '#F3F0FF',
    inkDot: '#0D9488',
  },
];

export const SettingsScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const {
    app,
    profile,
    isOnline,
    isDarkMode,
    themeMode,
    currencyCode,
    currency,
    language,
    downloadedLanguages,
    colors,
    privacyMode,
    hapticsEnabled,
    setThemeMode,
    setCurrencyCode,
    setLanguage,
    downloadLanguagePack,
    removeLanguagePack,
    t,
    setPrivacyMode,
    setHapticsEnabled,
    syncNow,
    refreshProfile,
  } = useApp();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 14 : 10);

  const [isAppLockEnabled, setIsAppLockEnabled] = useState(false);
  const [showCurrencyPicker, setShowCurrencyPicker] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState(profile?.displayName || '');
  const [editUpi, setEditUpi] = useState(profile?.upiId || '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showDisableLockPinModal, setShowDisableLockPinModal] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(true);
  const [autoLockTimeout, setAutoLockTimeout] = useState<'immediate' | '1m' | '5m'>('immediate');
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [reminderTone, setReminderTone] = useState<'polite' | 'short' | 'formal'>('polite');
  const [includeUpiInReminders, setIncludeUpiInReminders] = useState(true);
  const [showCashflowCard, setShowCashflowCard] = useState(true);
  const [downloadingLang, setDownloadingLang] = useState<DownloadableLanguage | null>(null);
  const [isExportingJson, setIsExportingJson] = useState(false);
  const [expandedSection, setExpandedSection] = useState<string | null>(null);

  const toggleSection = (key: string) => {
    try {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    } catch {
      // ignore on unsupported platforms
    }
    setExpandedSection((prev) => (prev === key ? null : key));
  };

  const loadSecurityState = useCallback(async () => {
    if (!app) return;
    try {
      const [
        locked,
        pendingItems,
        autoSyncVal,
        timeoutVal,
        bioVal,
        toneVal,
        upiRemVal,
        cashflowVal,
      ] = await Promise.all([
        app.appLock.isAppLockEnabled(),
        app.syncQueueRepo.getPending(100),
        app.secureStorage.get('kc_pref_auto_sync'),
        app.secureStorage.get('kc_pref_autolock_timeout'),
        app.secureStorage.get('kc_pref_biometric_unlock'),
        app.secureStorage.get('kc_pref_reminder_tone'),
        app.secureStorage.get('kc_pref_include_upi_in_reminders'),
        app.secureStorage.get('kc_pref_show_monthly_cashflow'),
      ]);
      setIsAppLockEnabled(locked);
      setPendingSyncCount(pendingItems.length);
      if (autoSyncVal !== null) setAutoSyncEnabled(autoSyncVal === 'true');
      if (timeoutVal === 'immediate' || timeoutVal === '1m' || timeoutVal === '5m') {
        setAutoLockTimeout(timeoutVal);
      }
      if (bioVal !== null) setBiometricEnabled(locked && bioVal === 'true');
      if (toneVal === 'polite' || toneVal === 'short' || toneVal === 'formal') {
        setReminderTone(toneVal);
      }
      if (upiRemVal !== null) setIncludeUpiInReminders(upiRemVal === 'true');
      if (cashflowVal !== null) setShowCashflowCard(cashflowVal !== 'false');
    } catch (err) {
      console.warn('Failed to load settings:', err);
    }
  }, [app]);

  useFocusEffect(
    useCallback(() => {
      void loadSecurityState();
    }, [loadSecurityState])
  );

  useEffect(() => {
    if (profile) {
      setEditName(profile.displayName || '');
      setEditUpi(profile.upiId || '');
    }
  }, [profile]);

  const handleToggleAppLock = async () => {
    if (!app) return;
    if (isAppLockEnabled) {
      setShowDisableLockPinModal(true);
    } else {
      navigation.navigate('AppLockScreen', { mode: 'setup' });
    }
  };

  const handleResetAppLock = async () => {
    if (!app) return;
    const performReset = async () => {
      await app.appLock.disableAppLock();
      setIsAppLockEnabled(false);
      setBiometricEnabled(false);
      await app.secureStorage.set('kc_pref_biometric_unlock', 'false');
      navigation.navigate('AppLockScreen', { mode: 'setup' });
    };

    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (window.confirm('Reset App Lock PIN and configure a fresh 4-digit PIN?')) {
        await performReset();
      }
      return;
    }

    Alert.alert(
      'Reset App Lock',
      'This will clear your existing PIN lock so you can set a new 4-digit PIN.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Reset & Set New PIN', style: 'destructive', onPress: () => void performReset() },
      ]
    );
  };

  const handleSelectDefaultSplit = async (splitMethod: DefaultSplitPreference) => {
    if (!app || !profile) return;
    try {
      await app.profileRepo.updateProfile({
        id: profile.id,
        defaultSplitMethod: splitMethod,
      });
      triggerLightHaptic(hapticsEnabled);
      await refreshProfile();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update default split method';
      Alert.alert('Error', msg);
    }
  };

  const handleSaveProfile = async () => {
    if (!app || !profile) return;
    const cleanName = editName.trim();
    if (!cleanName) {
      Alert.alert('Required', 'Please enter your name.');
      return;
    }

    const cleanUpi = sanitizeUpiId(editUpi);
    if (cleanUpi) {
      const upiValidation = validateUpiId(cleanUpi);
      if (!upiValidation.isValid) {
        Alert.alert('Invalid UPI ID', upiValidation.error || 'Please enter a valid UPI ID (e.g. name@okhdfcbank)');
        return;
      }
    }

    setIsSavingProfile(true);
    try {
      await app.profileRepo.updateProfile({
        id: profile.id,
        displayName: cleanName,
        upiId: cleanUpi || undefined,
      });
      await refreshProfile();
      setIsEditingProfile(false);
      Alert.alert('Updated', 'Your profile details have been saved.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update profile';
      Alert.alert('Error', msg);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleOptimizeLedger = async () => {
    try {
      await syncNow();
      if (app) {
        const pending = await app.syncQueueRepo.getPending(100);
        setPendingSyncCount(pending.length);
      }
    } catch {
      // On-device records remain safely stored even if remote sync fails
    }
  };

  const handleToggleAutoSync = async (next: boolean) => {
    setAutoSyncEnabled(next);
    if (!app) return;
    await app.secureStorage.set('kc_pref_auto_sync', String(next));
    if (next) {
      app.syncEngine.startPeriodicSync();
    } else {
      app.syncEngine.stopPeriodicSync();
    }
  };

  const handleDisconnectGoogle = async () => {
    if (!app || !profile) return;
    const executeDisconnect = async () => {
      await app.googleAuthService.signOut();
      await app.db.run(
        `UPDATE local_profiles SET auth_mode = 'offline', google_email = NULL, cloud_user_id = NULL, is_cloud_synced = 0, updated_at = ? WHERE id = ?`,
        [new Date().toISOString(), profile.id]
      );
      await refreshProfile();
      Alert.alert('Disconnected', 'Google account unlinked. Your local ledger remains safely on this device.');
    };

    const msg = 'Disconnect your Google account and switch to Local-Only mode? Your on-device records will NOT be deleted.';
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (window.confirm(msg)) {
        await executeDisconnect();
      }
      return;
    }

    Alert.alert('Disconnect Google Account?', msg, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Disconnect', style: 'destructive', onPress: () => void executeDisconnect() },
    ]);
  };

  const handleTogglePrivacyMode = async (next: boolean) => {
    await setPrivacyMode(next);
  };

  const handleSelectAutoLockTimeout = async (val: 'immediate' | '1m' | '5m') => {
    setAutoLockTimeout(val);
    if (app) await app.secureStorage.set('kc_pref_autolock_timeout', val);
  };

  const handleToggleBiometric = async (next: boolean) => {
    if (next && !isAppLockEnabled) {
      Alert.alert(
        'PIN Lock Required',
        'Please set up App PIN Lock first before enabling Fingerprint / Face ID.'
      );
      return;
    }
    setBiometricEnabled(next);
    if (app) {
      await app.secureStorage.set('kc_pref_biometric_unlock', String(next));
      await app.appLock.setBiometricsEnabled(next);
    }
  };

  const handleSelectReminderTone = async (tone: 'polite' | 'short' | 'formal') => {
    setReminderTone(tone);
    if (app) await app.secureStorage.set('kc_pref_reminder_tone', tone);
  };

  const handleToggleIncludeUpi = async (next: boolean) => {
    setIncludeUpiInReminders(next);
    if (app) await app.secureStorage.set('kc_pref_include_upi_in_reminders', String(next));
  };

  const handleToggleHaptics = async (next: boolean) => {
    await setHapticsEnabled(next);
    if (next) triggerLightHaptic(true);
  };

  const handleFullJsonExport = async () => {
    if (!app || isExportingJson) return;
    setIsExportingJson(true);
    try {
      const pkg = await app.backupRecoveryService.createBackupPackage(profile?.id);
      const jsonStr = JSON.stringify(pkg, null, 2);
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `KhataCircle_Backup_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        await Share.share({
          title: 'KhataCircle Full Ledger Export',
          message: jsonStr,
        });
      }
      await recordBackupCompleted(app.secureStorage);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to export backup';
      Alert.alert('Export Error', msg);
    } finally {
      setIsExportingJson(false);
    }
  };

  const handleResetLocalData = () => {
    if (!app) return;
    const executeReset = async () => {
      try {
        await app.googleAuthService.signOut();
        await app.appLock.disableAppLock();
        const tables = [
          'expense_participants',
          'expense_edits',
          'expenses',
          'expense_cycles',
          'group_members',
          'group_invitations',
          'circle_join_tokens',
          'circle_join_requests',
          'recurring_expenses',
          'groups',
          'transaction_edits',
          'personal_transactions',
          'customers',
          'attachments',
          'user_connections',
          'notifications',
          'sync_queue',
          'conflicts',
          'local_profiles',
        ];
        for (const t of tables) {
          await app.db.run(`DELETE FROM ${t}`);
        }
        await refreshProfile();
        navigation.reset({
          index: 0,
          routes: [{ name: 'GoogleLogin' }],
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to reset local data';
        Alert.alert('Reset Error', msg);
      }
    };

    const msg =
      'This will permanently erase ALL local customers, transactions, Circles, and settings on this device. This cannot be undone.';
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (window.confirm(`Reset All Local Data?\n\n${msg}`)) {
        void executeReset();
      }
      return;
    }

    Alert.alert('Reset All Local Data?', msg, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Erase Everything', style: 'destructive', onPress: () => void executeReset() },
    ]);
  };

  const handlePickProfilePhoto = async () => {
    if (!app || !profile) return;
    const uri = await pickAvatarImage();
    if (!uri) return;
    try {
      await app.profileRepo.updateProfile({
        id: profile.id,
        avatarUrl: uri,
      });
      await refreshProfile();
    } catch (err: unknown) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to save profile photo');
    }
  };

  const handleRemoveProfilePhoto = async () => {
    if (!app || !profile) return;
    try {
      await app.profileRepo.updateProfile({
        id: profile.id,
        avatarUrl: '',
      });
      await refreshProfile();
    } catch (err: unknown) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to remove profile photo');
    }
  };

  const SETTLEMENT_ENGINE_OPTIONS: Array<{
    mode: SettlementEngineMode;
    title: string;
    shortName: string;
    description: string;
    alertDetail: string;
  }> = [
    {
      mode: 'classic',
      title: '⚡ Classic (Recommended)',
      shortName: 'Classic',
      description:
        'Direct Pairwise Bilateral Netting. Settle directly with whoever paid for each expense. Matches personal ledger hisaab.',
      alertDetail: 'Switched to Classic Engine (Direct Pairwise Bilateral Netting).',
    },
    {
      mode: 'advance',
      title: '🧠 Advance (Debt Minimization)',
      shortName: 'Advance',
      description:
        'Splitwise-style Greedy Heap algorithm. Minimizes the total number of cross-member payments across the whole group.',
      alertDetail: 'Switched to Advance Engine (Greedy Debt Minimization).',
    },
    {
      mode: 'pool',
      title: '🏦 Single-Pool (Treasurer)',
      shortName: 'Single-Pool',
      description:
        'Everyone who owes money pays one designated Treasurer (top creditor), who then pays out everyone else.',
      alertDetail: 'Switched to Single-Pool Engine (Group Treasurer Settlement).',
    },
    {
      mode: 'exact',
      title: '🎯 Exact-Match Optimizer',
      shortName: 'Exact-Match',
      description:
        'Matches equal-and-opposite balances and 3-member zero-sum subgroups first before greedy matching, cutting transfers even further.',
      alertDetail: 'Switched to Exact-Match Optimizer Engine.',
    },
    {
      mode: 'direct',
      title: '🧾 Expense-by-Expense (Direct)',
      shortName: 'Expense-by-Expense',
      description:
        'Un-netted bill-by-bill reimbursement. Keeps each expense share separate without offsetting across unrelated bills.',
      alertDetail: 'Switched to Expense-by-Expense Engine (Un-netted Direct Shares).',
    },
  ];

  const handleSelectSettlementEngine = async (mode: SettlementEngineMode) => {
    if (!app || !profile) return;
    try {
      await app.profileRepo.updateProfile({
        id: profile.id,
        settlementEngine: mode,
      });
      await refreshProfile();
      dataEventHub.emit('cycles:changed', {});
      const selected = SETTLEMENT_ENGINE_OPTIONS.find((opt) => opt.mode === mode);
      Alert.alert(
        'Settlement Engine Updated',
        selected?.alertDetail || 'Updated group settlement engine.'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update settlement engine preference';
      Alert.alert('Error', msg);
    }
  };

  const cardSurfaceStyle = {
    backgroundColor: colors.surface1,
    borderColor: isDarkMode ? '#1E293B' : colors.borderSubtle,
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <PastelBackdrop />
      <OfflineBanner />

      <ScrollView
        style={styles.scrollContainer}
        contentContainerStyle={[styles.content, { paddingBottom: 40 + bottomInset }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Page Title */}
        <View style={styles.header}>
          <Text
            style={[
              styles.headerTitle,
              { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold },
            ]}
          >
            {t('settings.title')}
          </Text>
          <HandDrawnUnderline width={88} height={7} style={{ marginTop: 2, marginBottom: 4 }} />
          <Text style={[styles.headerSub, { color: colors.inkSecondary }]}>
            {t('settings.subtitle')}
          </Text>
        </View>

        {/* 1. Profile Card */}
        <View style={[styles.profileCard, cardSurfaceStyle]}>
          <DecorativeCorner variant="brand" size={130} position="top-right" />

          <View style={styles.profileContent}>
            <View style={styles.profileTopRow}>
              <TouchableOpacity
                onPress={handlePickProfilePhoto}
                activeOpacity={0.8}
                style={{ position: 'relative', marginRight: 14 }}
                accessibilityLabel="Change profile photo"
              >
                <AvatarBadge
                  name={profile?.displayName || 'E'}
                  imageUrl={profile?.avatarUrl}
                  size={54}
                  borderRadius={27}
                  isDarkMode={isDarkMode}
                />
                <View
                  style={{
                    position: 'absolute',
                    right: -2,
                    bottom: -2,
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    backgroundColor: colors.brandPrimary,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 2,
                    borderColor: colors.surface1,
                  }}
                >
                  <CameraIcon size={12} color={themeMode === 'walnut' ? colors.canvas : '#FFFFFF'} />
                </View>
              </TouchableOpacity>

              <View style={styles.profileInfo}>
                <Text style={[styles.profileName, { color: colors.inkPrimary }]} numberOfLines={1}>
                  {profile?.displayName || 'KhataCircle User'}
                </Text>
                <View style={[styles.accountBadge, { backgroundColor: colors.surface2 }]}>
                  <Text style={[styles.accountBadgeText, { color: colors.inkSecondary }]}>
                    {profile?.shortId ? `ID: ${profile.shortId}` : '⚡ On-Device Account'}
                  </Text>
                </View>
                <Text style={[styles.profileTypeSub, { color: colors.inkSecondary }]}>
                  {profile?.profileType === 'BUSINESS' ? '🏢 Business Account' : '👤 Personal Account'}
                  {profile?.avatarUrl ? ' • Tap photo to update' : ' • Tap avatar to set photo'}
                </Text>
                {profile?.avatarUrl ? (
                  <TouchableOpacity onPress={handleRemoveProfilePhoto} activeOpacity={0.7}>
                    <Text style={{ fontSize: 11, fontWeight: '600', color: '#EF4444', marginTop: 2 }}>
                      Remove Photo
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              <TouchableOpacity
                style={[
                  styles.editBtn,
                  { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                ]}
                onPress={() => setIsEditingProfile(!isEditingProfile)}
                activeOpacity={0.7}
              >
                <Text style={[styles.editBtnText, { color: colors.brandPrimary }]}>
                  {isEditingProfile ? 'Cancel' : 'Edit'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Inline Profile Editing Form */}
            {isEditingProfile ? (
              <View style={[styles.editForm, { borderTopColor: colors.borderSubtle }]}>
                <Text style={[styles.fieldLabel, { color: colors.inkTertiary }]}>YOUR NAME</Text>
                <TextInput
                  style={[
                    styles.input,
                    { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, color: colors.inkPrimary },
                  ]}
                  placeholder="Enter your name"
                  placeholderTextColor={colors.inkTertiary}
                  value={editName}
                  onChangeText={setEditName}
                />

                <View style={styles.upiInputHeader}>
                  <Text style={[styles.fieldLabel, { color: colors.inkTertiary }]}>UPI ID</Text>
                  {validateUpiId(editUpi).isValid ? (
                    <TouchableOpacity
                      style={[styles.previewQrBtn, { backgroundColor: colors.brandTint }]}
                      onPress={() => setShowQrModal(true)}
                      activeOpacity={0.7}
                    >
                      <QrCodeIcon size={14} color={colors.brandPrimary} />
                      <Text style={[styles.previewQrBtnText, { color: colors.brandPrimary }]}>Preview QR</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
                <TextInput
                  style={[
                    styles.input,
                    { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, color: colors.inkPrimary },
                  ]}
                  placeholder="e.g. yourname@okhdfcbank"
                  placeholderTextColor={colors.inkTertiary}
                  value={editUpi}
                  onChangeText={(text) => {
                    // Strict UPI business logic: zero spaces allowed anywhere
                    const clean = text.replace(/\s+/g, '').toLowerCase();
                    setEditUpi(clean);
                  }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                />

                {/* Real-time UPI Validation Diagnostic */}
                {editUpi.length > 0 && (
                  <View style={{ marginTop: 4, marginBottom: 8, paddingHorizontal: 2 }}>
                    {validateUpiId(editUpi).isValid ? (
                      <Text style={{ fontSize: 11.5, color: '#059669', fontWeight: '700' }}>
                        ✓ Valid UPI ID • {validateUpiId(editUpi).pspMetadata?.bankOrAppName || 'Indian Banking Handle'}
                      </Text>
                    ) : (
                      <Text style={{ fontSize: 11.5, color: '#DC2626', fontWeight: '600' }}>
                        ⚠️ {validateUpiId(editUpi).error}
                      </Text>
                    )}
                  </View>
                )}

                <TouchableOpacity
                  style={styles.saveProfileBtn}
                  onPress={handleSaveProfile}
                  disabled={isSavingProfile}
                  activeOpacity={0.8}
                >
                  {isSavingProfile ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.saveProfileBtnText}>Save Profile Details</Text>
                  )}
                </TouchableOpacity>
              </View>
            ) : (
              <View style={[styles.upiDisplayRow, { borderTopColor: colors.borderSubtle }]}>
                <View style={styles.upiTextCol}>
                  <Text style={[styles.upiLabel, { color: colors.inkTertiary }]}>UPI ID:</Text>
                  <Text style={[styles.upiValue, { color: colors.inkPrimary }]} numberOfLines={1}>
                    {profile?.upiId ? profile.upiId : 'Not configured'}
                  </Text>
                </View>

                {profile?.upiId ? (
                  <TouchableOpacity
                    style={[styles.qrButton, { backgroundColor: colors.brandTint, borderColor: colors.borderSubtle }]}
                    onPress={() => setShowQrModal(true)}
                    activeOpacity={0.7}
                  >
                    <QrCodeIcon size={16} color={colors.brandPrimary} />
                    <Text style={[styles.qrButtonText, { color: colors.brandPrimary }]}>View QR</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            )}
          </View>
        </View>

        <Text style={[styles.groupLabel, { color: colors.inkTertiary }]}>
          {language === 'hinglish' ? 'PASAND (PREFERENCES)' : 'PREFERENCES'}
        </Text>

        {/* 2. Security & Privacy */}
        <View style={[styles.sectionCard, cardSurfaceStyle]}>
          <TouchableOpacity
            style={styles.accordionHeader}
            onPress={() => toggleSection('security')}
            activeOpacity={0.7}
          >
            <View style={[styles.sectionIconBadge, { backgroundColor: 'rgba(99, 102, 241, 0.16)' }]}>
              <Text style={styles.sectionIconEmoji}>🛡️</Text>
            </View>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={[styles.sectionTitle, { color: colors.inkPrimary, marginBottom: 2 }]}>
                {t('settings.security')}
              </Text>
              <Text style={[styles.accordionSub, { color: colors.inkSecondary }]} numberOfLines={1}>
                PIN {isAppLockEnabled ? 'On' : 'Off'} • Privacy {privacyMode ? 'On' : 'Off'}
              </Text>
            </View>
            <Text style={[styles.accordionChevron, { color: colors.inkTertiary }]}>
              {expandedSection === 'security' ? '▾' : '›'}
            </Text>
          </TouchableOpacity>
          {expandedSection === 'security' && (
          <View style={{ marginTop: 12 }}>

          <View style={[styles.settingRow, isDarkMode && styles.settingRowDark]}>
            <View style={styles.rowTextCol}>
              <Text style={[styles.rowLabel, isDarkMode && styles.textPrimaryDark]}>App PIN Lock</Text>
              <Text style={[styles.rowSub, isDarkMode && styles.textSecondaryDark]}>Require 4-digit PIN to open KhataCircle</Text>
            </View>
            <Switch
              value={isAppLockEnabled}
              onValueChange={handleToggleAppLock}
              trackColor={{ false: '#CBD5E1', true: '#4F46E5' }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.settingRow, { borderBottomColor: colors.borderSubtle, paddingTop: 12 }]}>
            <View style={styles.rowTextCol}>
              <Text style={[styles.rowLabel, { color: colors.inkPrimary }]}>👁️ {t('settings.privacyMode')}</Text>
              <Text style={[styles.rowSub, { color: colors.inkSecondary }]}>
                Mask {currency.symbol.trim()} amounts as {currency.symbol.trim()}•••• • Hold 1s to peek
              </Text>
            </View>
            <Switch
              value={privacyMode}
              onValueChange={handleTogglePrivacyMode}
              trackColor={{ false: '#CBD5E1', true: colors.brandPrimary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.settingRow, { borderBottomColor: colors.borderSubtle, paddingTop: 12, opacity: isAppLockEnabled ? 1 : 0.5 }]}>
            <View style={styles.rowTextCol}>
              <Text style={[styles.rowLabel, { color: colors.inkPrimary }]}>👆 Biometric Unlock</Text>
              <Text style={[styles.rowSub, { color: colors.inkSecondary }]}>
                {isAppLockEnabled
                  ? 'Allow Fingerprint / Face ID with PIN Lock'
                  : 'Set up PIN Lock above first to enable Fingerprint / Face ID'}
              </Text>
            </View>
            <Switch
              value={isAppLockEnabled && biometricEnabled}
              onValueChange={handleToggleBiometric}
              disabled={!isAppLockEnabled}
              trackColor={{ false: colors.borderSubtle, true: colors.brandPrimary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={{ paddingVertical: 10 }}>
            <Text style={[styles.infoKey, { color: colors.inkSecondary, marginBottom: 8 }]}>
              Auto-Lock Timeout
            </Text>
            <View style={styles.splitPillsRow}>
              {([
                { key: 'immediate', label: 'Immediate' },
                { key: '1m', label: 'After 1 min' },
                { key: '5m', label: 'After 5 min' },
              ] as Array<{ key: 'immediate' | '1m' | '5m'; label: string }>).map((opt) => {
                const active = autoLockTimeout === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[
                      styles.splitPrefPill,
                      {
                        backgroundColor: active ? colors.brandTint : colors.surface2,
                        borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                      },
                    ]}
                    onPress={() => void handleSelectAutoLockTimeout(opt.key)}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.splitPrefPillText,
                        { color: active ? colors.brandPrimary : colors.inkSecondary },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {isAppLockEnabled && (
            <View style={{ gap: 8, marginTop: 12 }}>
              <TouchableOpacity
                style={[styles.actionPill, { marginTop: 0 }]}
                onPress={() => navigation.navigate('AppLockScreen', { mode: 'change' })}
                activeOpacity={0.7}
              >
                <Text style={styles.actionPillText}>🔑 Change 4-Digit PIN</Text>
              </TouchableOpacity>
            </View>
          )}

          <TouchableOpacity
            style={[
              styles.actionPill,
              {
                marginTop: 10,
                backgroundColor: isDarkMode ? '#1E293B' : '#FEF2F2',
                borderColor: isDarkMode ? '#334155' : '#FECACA',
              },
            ]}
            onPress={handleResetAppLock}
            activeOpacity={0.7}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <ResetArrowIcon size={16} color={isDarkMode ? '#FCA5A5' : '#DC2626'} />
              <Text style={[styles.actionPillText, { color: isDarkMode ? '#FCA5A5' : '#DC2626' }]}>
                Reset App Lock
              </Text>
            </View>
          </TouchableOpacity>

          <View
            style={[
              styles.securityNoticeRow,
              { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, borderWidth: 1 },
            ]}
          >
            <Text style={styles.securityNoticeIcon}>🛡️</Text>
            <Text style={[styles.securityNoticeText, { color: colors.inkSecondary }]}>
              Your data stays privately on your phone. No ads or tracking.
            </Text>
          </View>
          </View>
          )}
        </View>

        {/* 3. Language (Dedicated Section) */}
        <View style={[styles.sectionCard, cardSurfaceStyle]}>
          <TouchableOpacity
            style={styles.accordionHeader}
            onPress={() => toggleSection('language')}
            activeOpacity={0.7}
          >
            <View style={[styles.sectionIconBadge, { backgroundColor: 'rgba(14, 165, 233, 0.16)' }]}>
              <Text style={styles.sectionIconEmoji}>🌐</Text>
            </View>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold, marginBottom: 2 },
                ]}
              >
                {t('settings.languageSection')}
              </Text>
              <Text style={[styles.accordionSub, { color: colors.inkSecondary }]} numberOfLines={1}>
                {LANGUAGE_OPTIONS.find((l) => l.code === language)?.nativeLabel || 'Hinglish'} • {t('settings.languageSub')}
              </Text>
            </View>
            <Text style={[styles.accordionChevron, { color: colors.inkTertiary }]}>
              {expandedSection === 'language' ? '▾' : '›'}
            </Text>
          </TouchableOpacity>
          {expandedSection === 'language' && (
          <View style={{ marginTop: 12 }}>
            {/* Built-in Languages */}
            <View style={[styles.themeGrid, { marginBottom: 10 }]}>
              {BUILTIN_LANGUAGE_OPTIONS.map((opt) => {
                const selected = language === opt.code;
                return (
                  <TouchableOpacity
                    key={opt.code}
                    onPress={() => void setLanguage(opt.code)}
                    activeOpacity={0.8}
                    style={[
                      styles.themeOptionCard,
                      {
                        backgroundColor: selected ? colors.brandTint : colors.surface2,
                        borderColor: selected ? colors.brandPrimary : colors.borderSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.themeOptionTitle,
                        { color: selected ? colors.brandPrimary : colors.inkPrimary, fontSize: 12 },
                      ]}
                      numberOfLines={1}
                    >
                      {opt.nativeLabel}
                    </Text>
                    <Text style={[styles.themeOptionSub, { color: colors.inkTertiary }]} numberOfLines={1}>
                      Built-in
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Downloadable Language Packs */}
            <Text style={[styles.rowSub, { color: colors.inkSecondary, marginBottom: 8 }]}>
              Download additional language packs (~6 KB each, works offline):
            </Text>
            <View style={{ gap: 8 }}>
              {DOWNLOADABLE_LANGUAGE_OPTIONS.map((opt) => {
                const code = opt.code as DownloadableLanguage;
                const isInstalled = downloadedLanguages.includes(code);
                const isSelected = language === code;
                const isDownloading = downloadingLang === code;

                return (
                  <View
                    key={code}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      borderRadius: 12,
                      borderWidth: 1,
                      backgroundColor: isSelected ? colors.brandTint : colors.surface2,
                      borderColor: isSelected ? colors.brandPrimary : colors.borderSubtle,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: colors.inkPrimary }}>
                        {opt.nativeLabel} ({opt.label})
                      </Text>
                      <Text style={{ fontSize: 11.5, color: colors.inkTertiary }}>
                        {isSelected
                          ? 'Active • Saved offline'
                          : isInstalled
                          ? 'Downloaded • Tap Use'
                          : `~${opt.approxSizeKb || 6} KB pack`}
                      </Text>
                    </View>

                    {isDownloading ? (
                      <ActivityIndicator size="small" color={colors.brandPrimary} />
                    ) : isInstalled ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <TouchableOpacity
                          onPress={() => void setLanguage(code)}
                          disabled={isSelected}
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 6,
                            borderRadius: 8,
                            backgroundColor: isSelected ? colors.brandPrimary : colors.surface1,
                            borderWidth: 1,
                            borderColor: isSelected ? colors.brandPrimary : colors.borderSubtle,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: '700',
                              color: isSelected
                                ? themeMode === 'walnut'
                                  ? colors.canvas
                                  : '#FFFFFF'
                                : colors.inkPrimary,
                            }}
                          >
                            {isSelected ? '✓ Active' : 'Use'}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => void removeLanguagePack(code)}
                          style={{
                            paddingHorizontal: 8,
                            paddingVertical: 6,
                            borderRadius: 8,
                            backgroundColor: '#FEE2E2',
                          }}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#DC2626' }}>🗑</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <TouchableOpacity
                        onPress={async () => {
                          setDownloadingLang(code);
                          try {
                            await downloadLanguagePack(code);
                          } catch (err) {
                            const msg = err instanceof Error ? err.message : 'Download failed';
                            Alert.alert('Download Failed', msg);
                          } finally {
                            setDownloadingLang(null);
                          }
                        }}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 8,
                          backgroundColor: colors.brandPrimary,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '700',
                            color: themeMode === 'walnut' ? colors.canvas : '#FFFFFF',
                          }}
                        >
                          ⬇ Download
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
          )}
        </View>

        {/* 4. Appearance & Display */}
        <View style={[styles.sectionCard, cardSurfaceStyle]}>
          <TouchableOpacity
            style={styles.accordionHeader}
            onPress={() => toggleSection('appearance')}
            activeOpacity={0.7}
          >
            <View style={[styles.sectionIconBadge, { backgroundColor: 'rgba(168, 85, 247, 0.16)' }]}>
              <Text style={styles.sectionIconEmoji}>🎨</Text>
            </View>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold, marginBottom: 2 },
                ]}
              >
                Appearance &amp; Display
              </Text>
              <Text style={[styles.accordionSub, { color: colors.inkSecondary }]} numberOfLines={1}>
                {themeMode === 'walnut' ? 'Walnut' : themeMode === 'pastel' ? 'Pastel Pop' : themeMode === 'dim' ? 'Night Dim' : themeMode === 'dark' ? 'Dark' : 'Light'} Theme • Cashflow {showCashflowCard ? 'On' : 'Off'} • Haptics {hapticsEnabled ? 'On' : 'Off'}
              </Text>
            </View>
            <Text style={[styles.accordionChevron, { color: colors.inkTertiary }]}>
              {expandedSection === 'appearance' ? '▾' : '›'}
            </Text>
          </TouchableOpacity>
          {expandedSection === 'appearance' && (
          <View style={{ marginTop: 12 }}>

          {/* App Theme Selector (Light / Walnut & Linen / Dark / Night Dim) */}
          <View style={{ marginBottom: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <Text style={[styles.rowLabel, { color: colors.inkPrimary }]}>{t('settings.theme')}</Text>
              <View style={[styles.themeBadge, { backgroundColor: colors.brandTint }]}>
                <Text style={[styles.themeBadgeText, { color: colors.brandPrimary }]}>
                  {themeMode === 'walnut' ? 'WALNUT & LINEN' : themeMode === 'pastel' ? 'PASTEL POP' : themeMode === 'dim' ? 'NIGHT DIM' : themeMode === 'dark' ? 'DARK ACTIVE' : 'LIGHT ACTIVE'}
                </Text>
              </View>
            </View>
            <View style={styles.themeGrid}>
              {THEME_OPTIONS.map((opt) => {
                const selected = themeMode === opt.mode;
                return (
                  <TouchableOpacity
                    key={opt.mode}
                    onPress={() => setThemeMode(opt.mode)}
                    activeOpacity={0.8}
                    style={[
                      styles.themeOptionCard,
                      {
                        backgroundColor: selected ? colors.brandTint : colors.surface2,
                        borderColor: selected ? colors.brandPrimary : colors.borderSubtle,
                      },
                    ]}
                  >
                    <View style={styles.swatchPair}>
                      <View style={[styles.swatchDot, { backgroundColor: opt.bgDot, borderColor: colors.borderSubtle }]} />
                      <View style={[styles.swatchDot, styles.swatchDotOverlap, { backgroundColor: opt.inkDot, borderColor: colors.surface1 }]} />
                    </View>
                    <Text
                      style={[
                        styles.themeOptionTitle,
                        { color: selected ? colors.brandPrimary : colors.inkPrimary, fontSize: 11.5 },
                      ]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {opt.label}
                    </Text>
                    <Text style={[styles.themeOptionSub, { color: colors.inkTertiary }]} numberOfLines={1}>
                      {opt.subtitle}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={[styles.divider, isDarkMode && styles.dividerDark]} />

          <View style={[styles.settingRow, { borderBottomColor: colors.borderSubtle, paddingTop: 10 }]}>
            <View style={styles.rowTextCol}>
              <Text style={[styles.rowLabel, { color: colors.inkPrimary }]}>
                📊 {language === 'hinglish' ? 'Mahine Ka Cashflow Card' : 'Monthly Cashflow Summary'}
              </Text>
              <Text style={[styles.rowSub, { color: colors.inkSecondary }]}>
                Show "This Month" Gave / Got / Net card on Personal Khata
              </Text>
            </View>
            <Switch
              value={showCashflowCard}
              onValueChange={async (next: boolean) => {
                setShowCashflowCard(next);
                if (app) await app.secureStorage.set('kc_pref_show_monthly_cashflow', String(next));
              }}
              trackColor={{ false: '#CBD5E1', true: colors.brandPrimary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.settingRow, { borderBottomColor: colors.borderSubtle, paddingTop: 10, borderBottomWidth: 0 }]}>
            <View style={styles.rowTextCol}>
              <Text style={[styles.rowLabel, { color: colors.inkPrimary }]}>📳 {t('settings.haptics')}</Text>
              <Text style={[styles.rowSub, { color: colors.inkSecondary }]}>
                Tactile vibration on numpad & ZERO actions
              </Text>
            </View>
            <Switch
              value={hapticsEnabled}
              onValueChange={handleToggleHaptics}
              trackColor={{ false: '#CBD5E1', true: colors.brandPrimary }}
              thumbColor="#FFFFFF"
            />
          </View>
          </View>
          )}
        </View>

        <Text style={[styles.groupLabel, { color: colors.inkTertiary }]}>
          {language === 'hinglish' ? 'HISAAB AUR CLOUD' : 'LEDGER & CLOUD'}
        </Text>

        {/* 5. Ledger & Group Rules */}
        <View style={[styles.sectionCard, cardSurfaceStyle]}>
          <TouchableOpacity
            style={styles.accordionHeader}
            onPress={() => toggleSection('ledger_rules')}
            activeOpacity={0.7}
          >
            <View style={[styles.sectionIconBadge, { backgroundColor: 'rgba(245, 158, 11, 0.16)' }]}>
              <Text style={styles.sectionIconEmoji}>⚖️</Text>
            </View>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold, marginBottom: 2 },
                ]}
              >
                {language === 'hinglish' ? 'Hisaab & Group Rules' : 'Ledger & Group Rules'}
              </Text>
              <Text style={[styles.accordionSub, { color: colors.inkSecondary }]} numberOfLines={1}>
                {currency.symbol.trim()} {currencyCode} • {(profile?.settlementEngine || 'classic').toUpperCase()} •{' '}
                {(profile?.defaultSplitMethod || 'equal').toUpperCase()} • {reminderTone.toUpperCase()}
              </Text>
            </View>
            <Text style={[styles.accordionChevron, { color: colors.inkTertiary }]}>
              {expandedSection === 'ledger_rules' ? '▾' : '›'}
            </Text>
          </TouchableOpacity>
          {expandedSection === 'ledger_rules' && (
          <View style={{ marginTop: 12 }}>

          {/* Group Settlement Engine Selector — Clean Radio Card List */}
          <View style={{ marginBottom: 12 }}>
            <Text style={[styles.infoKey, { color: colors.inkSecondary, marginBottom: 8 }]}>
              Settlement Engine
            </Text>
            <View style={{ gap: 8 }}>
              {SETTLEMENT_ENGINE_OPTIONS.map((opt) => {
                const isActive = (profile?.settlementEngine || 'classic') === opt.mode;
                const meta =
                  opt.mode === 'classic'
                    ? { icon: '⚡', hint: 'Direct pairwise A ↔ B netting' }
                    : opt.mode === 'advance'
                    ? { icon: '🧠', hint: 'Fewest possible group transfers' }
                    : opt.mode === 'pool'
                    ? { icon: '🏦', hint: 'Settle via one Group Treasurer' }
                    : opt.mode === 'exact'
                    ? { icon: '🎯', hint: 'Matches exact 0-sum subgroups first' }
                    : { icon: '🧾', hint: 'Strict bill-by-bill reimbursement' };
                return (
                  <TouchableOpacity
                    key={opt.mode}
                    style={[
                      styles.engineRadioCard,
                      {
                        backgroundColor: isActive ? colors.brandTint : colors.surface2,
                        borderColor: isActive ? colors.brandPrimary : colors.borderSubtle,
                      },
                    ]}
                    onPress={() => void handleSelectSettlementEngine(opt.mode)}
                    activeOpacity={0.75}
                  >
                    <View style={[styles.engineRadioIconBox, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
                      <Text style={{ fontSize: 16 }}>{meta.icon}</Text>
                    </View>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text
                        style={{
                          fontSize: 13.5,
                          fontWeight: '700',
                          color: isActive ? colors.brandPrimary : colors.inkPrimary,
                        }}
                      >
                        {opt.shortName}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: colors.inkSecondary, marginTop: 1 }} numberOfLines={1}>
                        {meta.hint}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.radioOuter,
                        { borderColor: isActive ? colors.brandPrimary : colors.inkTertiary },
                      ]}
                    >
                      {isActive ? <View style={[styles.radioInner, { backgroundColor: colors.brandPrimary }]} /> : null}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={[styles.divider, isDarkMode && styles.dividerDark]} />

          {/* Currency row: tap to switch display currency */}
          <TouchableOpacity
            style={styles.infoRow}
            onPress={() => setShowCurrencyPicker((prev) => !prev)}
            activeOpacity={0.7}
          >
            <Text style={[styles.infoKey, isDarkMode && styles.textSecondaryDark]}>Currency</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <KhataCircleEmblem size={22} />
              <Text style={[styles.infoVal, isDarkMode && styles.textPrimaryDark]}>
                {currency.symbol.trim()} {currency.code} ({currency.name}) {showCurrencyPicker ? '▴' : '▾'}
              </Text>
            </View>
          </TouchableOpacity>

          {showCurrencyPicker && (
            <View style={[styles.themeGrid, { marginTop: 8, marginBottom: 8 }]}>
              {SUPPORTED_CURRENCIES.map((opt) => {
                const isSelected = currencyCode === opt.code;
                return (
                  <TouchableOpacity
                    key={opt.code}
                    onPress={() => {
                      setCurrencyCode(opt.code);
                      setShowCurrencyPicker(false);
                    }}
                    style={[
                      styles.themeOptionCard,
                      {
                        backgroundColor: isSelected ? colors.brandTint : colors.surface2,
                        borderColor: isSelected ? colors.brandPrimary : colors.borderSubtle,
                      },
                    ]}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: '700',
                        color: isSelected ? colors.brandPrimary : colors.inkPrimary,
                      }}
                    >
                      {opt.symbol.trim()} {opt.code}
                    </Text>
                    <Text style={{ fontSize: 11, color: colors.inkSecondary, marginTop: 2 }}>
                      {opt.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          <View style={[styles.divider, isDarkMode && styles.dividerDark]} />

          <View style={{ paddingVertical: 6 }}>
            <Text style={[styles.infoKey, isDarkMode && styles.textSecondaryDark, { marginBottom: 8 }]}>
              Default Split Method (6 Modes)
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {([
                { key: 'equal', label: '⚖️ Equal (=)' },
                { key: 'percentage', label: '📊 Percent (%)' },
                { key: 'custom', label: `💵 Custom (${currency.symbol.trim()})` },
                { key: 'itemized', label: '🧾 Itemized' },
                { key: 'shares', label: '✖️ Shares (1x)' },
                { key: 'adjustment', label: `± Equal ±${currency.symbol.trim()}` },
              ] as Array<{ key: DefaultSplitPreference; label: string }>).map((opt) => {
                const active = (profile?.defaultSplitMethod || 'equal') === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[
                      styles.themeOptionCard,
                      {
                        minWidth: '30%',
                        backgroundColor: active ? colors.brandTint : colors.surface2,
                        borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                      },
                    ]}
                    onPress={() => void handleSelectDefaultSplit(opt.key)}
                    activeOpacity={0.75}
                  >
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={{
                        fontSize: 12.5,
                        fontWeight: '700',
                        color: active ? colors.brandPrimary : colors.inkSecondary,
                      }}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={[styles.divider, isDarkMode && styles.dividerDark]} />

          <View style={{ paddingVertical: 6 }}>
            <Text style={[styles.infoKey, { color: colors.inkSecondary, marginBottom: 8 }]}>
              WhatsApp Reminder Tone
            </Text>
            <View style={styles.splitPillsRow}>
              {([
                { key: 'polite', label: '🙏 Polite' },
                { key: 'short', label: '⚡ Short' },
                { key: 'formal', label: '💼 Formal' },
              ] as Array<{ key: 'polite' | 'short' | 'formal'; label: string }>).map((opt) => {
                const active = reminderTone === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[
                      styles.splitPrefPill,
                      {
                        backgroundColor: active ? colors.brandTint : colors.surface2,
                        borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                      },
                    ]}
                    onPress={() => void handleSelectReminderTone(opt.key)}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.splitPrefPillText,
                        { color: active ? colors.brandPrimary : colors.inkSecondary },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={[styles.settingRow, { borderBottomColor: colors.borderSubtle, paddingTop: 10 }]}>
            <View style={styles.rowTextCol}>
              <Text style={[styles.rowLabel, { color: colors.inkPrimary }]}>Include UPI ID in Reminders</Text>
              <Text style={[styles.rowSub, { color: colors.inkSecondary }]}>
                Append your UPI payment handle to WhatsApp nudges
              </Text>
            </View>
            <Switch
              value={includeUpiInReminders}
              onValueChange={handleToggleIncludeUpi}
              trackColor={{ false: '#CBD5E1', true: colors.brandPrimary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.infoRow, { paddingTop: 10 }]}>
            <Text style={[styles.infoKey, isDarkMode && styles.textSecondaryDark]}>Data Storage</Text>
            <Text style={[styles.infoVal, isDarkMode && styles.textPrimaryDark]}>Saved on this device</Text>
          </View>
          </View>
          )}
        </View>

        {/* 4. Cloud Sync & Account Controls */}
        <View style={[styles.sectionCard, cardSurfaceStyle]}>
          <TouchableOpacity
            style={styles.accordionHeader}
            onPress={() => toggleSection('cloud')}
            activeOpacity={0.7}
          >
            <View style={[styles.sectionIconBadge, { backgroundColor: 'rgba(20, 184, 166, 0.16)' }]}>
              <Text style={styles.sectionIconEmoji}>☁️</Text>
            </View>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={[styles.sectionTitle, { color: colors.inkPrimary, marginBottom: 2 }]}>
                {t('settings.cloudSync')}
              </Text>
              <Text style={[styles.accordionSub, { color: colors.inkSecondary }]} numberOfLines={1}>
                {isOnline ? 'Online' : 'Offline'} •{' '}
                {pendingSyncCount === 0 ? 'All synced' : `${pendingSyncCount} pending`}
              </Text>
            </View>
            <Text style={[styles.accordionChevron, { color: colors.inkTertiary }]}>
              {expandedSection === 'cloud' ? '▾' : '›'}
            </Text>
          </TouchableOpacity>
          {expandedSection === 'cloud' && (
          <View style={{ marginTop: 12 }}>

          <View style={styles.infoRow}>
            <Text style={[styles.infoKey, { color: colors.inkSecondary }]}>Connection Status</Text>
            <View style={[styles.statusPill, { backgroundColor: colors.assetBg, borderColor: colors.borderSubtle }]}>
              <Text style={[styles.statusPillText, { color: colors.assetPrimary }]}>
                {isOnline ? '● Online' : '○ Offline Mode'}
              </Text>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          <View style={styles.infoRow}>
            <Text style={[styles.infoKey, { color: colors.inkSecondary }]}>Pending Sync Queue</Text>
            <Text
              style={[
                styles.infoVal,
                { color: pendingSyncCount > 0 ? colors.brandPrimary : colors.assetPrimary },
              ]}
            >
              {pendingSyncCount === 0
                ? '✓ All synced'
                : `${pendingSyncCount} change${pendingSyncCount === 1 ? '' : 's'} pending`}
            </Text>
          </View>

          <View style={[styles.settingRow, { borderBottomColor: colors.borderSubtle, paddingTop: 10 }]}>
            <View style={styles.rowTextCol}>
              <Text style={[styles.rowLabel, { color: colors.inkPrimary }]}>Automatic Background Sync</Text>
              <Text style={[styles.rowSub, { color: colors.inkSecondary }]}>
                Sync ledger deltas automatically when online
              </Text>
            </View>
            <Switch
              value={autoSyncEnabled}
              onValueChange={handleToggleAutoSync}
              trackColor={{ false: '#CBD5E1', true: colors.brandPrimary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <StatusPill
            labels={{
              idle: '⚡ Back Up & Optimize Ledger',
              loading: 'Optimizing & Syncing…',
              success: 'Ledger Synced',
            }}
            onPress={handleOptimizeLedger}
            style={{ marginTop: 12 }}
          />

          {(profile?.authMode === 'google' || !!profile?.googleEmail) && (
            <View style={{ marginTop: 12, gap: 8 }}>
              <View style={styles.infoRow}>
                <Text style={[styles.infoKey, { color: colors.inkSecondary }]}>Linked Account</Text>
                <Text style={[styles.infoVal, { color: colors.inkPrimary }]} numberOfLines={1}>
                  {profile?.googleEmail || 'Cloud Linked'}
                </Text>
              </View>
              <TouchableOpacity
                style={[
                  styles.actionPill,
                  { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, marginTop: 0 },
                ]}
                onPress={handleDisconnectGoogle}
                activeOpacity={0.75}
              >
                <Text style={[styles.actionPillText, { color: colors.liabilityPrimary }]}>
                  Switch / Disconnect Google Account
                </Text>
              </TouchableOpacity>
            </View>
          )}
          </View>
          )}
        </View>

        <Text style={[styles.groupLabel, { color: colors.inkTertiary }]}>
          {language === 'hinglish' ? 'DATA AUR APP' : 'DATA & APP'}
        </Text>

        {/* 5. Backup & Recovery */}
        <View style={[styles.sectionCard, cardSurfaceStyle]}>
          <TouchableOpacity
            style={styles.accordionHeader}
            onPress={() => toggleSection('backup')}
            activeOpacity={0.7}
          >
            <View style={[styles.sectionIconBadge, { backgroundColor: 'rgba(16, 185, 129, 0.16)' }]}>
              <Text style={styles.sectionIconEmoji}>💾</Text>
            </View>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <View style={styles.backupHeaderRow}>
                <Text style={[styles.sectionTitle, { color: colors.inkPrimary, marginBottom: 0 }]}>
                  {t('settings.backup')}
                </Text>
                <View style={[styles.backupBadge, { backgroundColor: colors.assetBg, borderColor: colors.assetPrimary }]}>
                  <Text style={[styles.backupBadgeText, { color: colors.assetPrimary }]}>E2E ENCRYPTED</Text>
                </View>
              </View>
              <Text style={[styles.accordionSub, { color: colors.inkSecondary, marginTop: 2 }]} numberOfLines={1}>
                Google Sync • Restore
              </Text>
            </View>
            <Text style={[styles.accordionChevron, { color: colors.inkTertiary }]}>
              {expandedSection === 'backup' ? '▾' : '›'}
            </Text>
          </TouchableOpacity>
          {expandedSection === 'backup' && (
          <View style={{ marginTop: 12 }}>

          <View style={[styles.backupMetaBox, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
            <View style={styles.backupMetaRow}>
              <Text style={[styles.infoKey, { color: colors.inkSecondary }]}>Google Recovery</Text>
              <Text style={[styles.infoVal, { color: colors.assetPrimary, fontWeight: '700' }]}>
                Optional & Encrypted
              </Text>
            </View>

            <View style={[styles.divider, isDarkMode && styles.dividerDark, { marginVertical: 8 }]} />

            <View style={styles.backupMetaRow}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={[styles.infoKey, { color: colors.inkSecondary }]}>Cloud Retention</Text>
                <Text style={[styles.backupMetaSub, { color: colors.inkTertiary }]}>
                  Local ledger backup is permanent
                </Text>
              </View>
              <View style={[styles.retentionChip, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
                <Text style={[styles.retentionChipText, { color: colors.inkPrimary }]}>12 Months</Text>
              </View>
            </View>
          </View>

          <TouchableOpacity
            style={[
              styles.backupActionBtn,
              styles.backupActionPrimary,
              { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary },
            ]}
            onPress={() => navigation.navigate('BackupRecovery')}
            activeOpacity={0.8}
          >
            <View style={[styles.backupActionIconBox, { backgroundColor: colors.surface1, borderColor: colors.brandPrimary }]}>
              <Text style={styles.backupActionEmoji}>☁️</Text>
            </View>
            <View style={styles.backupActionTextCol}>
              <Text style={[styles.backupActionTitle, { color: colors.brandPrimary }]} numberOfLines={1}>
                Google Backup & Cloud Sync
              </Text>
              <Text style={[styles.backupActionSub, { color: colors.inkSecondary }]} numberOfLines={1}>
                Configure encrypted cloud recovery
              </Text>
            </View>
            <Text style={[styles.backupActionChevron, { color: colors.brandPrimary }]}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.backupActionBtn,
              styles.backupActionSecondary,
              { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
            ]}
            onPress={() => navigation.navigate('RestoreBackup')}
            activeOpacity={0.8}
          >
            <View style={[styles.backupActionIconBox, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
              <Text style={styles.backupActionEmoji}>📥</Text>
            </View>
            <View style={styles.backupActionTextCol}>
              <Text style={[styles.backupActionTitle, { color: colors.inkPrimary }]} numberOfLines={1}>
                Restore / Import Data
              </Text>
              <Text style={[styles.backupActionSub, { color: colors.inkSecondary }]} numberOfLines={1}>
                Recover from JSON or backup file
              </Text>
            </View>
            <Text style={[styles.backupActionChevron, { color: colors.inkTertiary }]}>›</Text>
          </TouchableOpacity>
          </View>
          )}
        </View>

        {/* 6. Data & Danger Zone */}
        <View style={[styles.sectionCard, cardSurfaceStyle]}>
          <TouchableOpacity
            style={styles.accordionHeader}
            onPress={() => toggleSection('data')}
            activeOpacity={0.7}
          >
            <View style={[styles.sectionIconBadge, { backgroundColor: 'rgba(239, 68, 68, 0.16)' }]}>
              <Text style={styles.sectionIconEmoji}>⚠️</Text>
            </View>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={[styles.sectionTitle, { color: colors.inkPrimary, marginBottom: 2 }]}>
                {t('settings.dataZone')}
              </Text>
              <Text style={[styles.accordionSub, { color: colors.inkSecondary }]} numberOfLines={1}>
                Full JSON Export • Reset Local Data
              </Text>
            </View>
            <Text style={[styles.accordionChevron, { color: colors.inkTertiary }]}>
              {expandedSection === 'data' ? '▾' : '›'}
            </Text>
          </TouchableOpacity>
          {expandedSection === 'data' && (
          <View style={{ marginTop: 12 }}>

          <TouchableOpacity
            style={[
              styles.actionPill,
              { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, marginTop: 0, marginBottom: 10 },
            ]}
            onPress={handleFullJsonExport}
            disabled={isExportingJson}
            activeOpacity={0.75}
          >
            {isExportingJson ? (
              <ActivityIndicator size="small" color={colors.brandPrimary} />
            ) : (
              <Text style={[styles.actionPillText, { color: colors.brandPrimary }]}>
                📦 1-Tap Full Export (JSON)
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.actionPill,
              { backgroundColor: colors.liabilityBg, borderColor: colors.liabilityPrimary, marginTop: 0 },
            ]}
            onPress={handleResetLocalData}
            activeOpacity={0.75}
          >
            <Text style={[styles.actionPillText, { color: colors.liabilityPrimary }]}>
              ⚠️ Reset All Local Data
            </Text>
          </TouchableOpacity>
          </View>
          )}
        </View>

        {/* 7. About */}
        <View style={[styles.sectionCard, cardSurfaceStyle]}>
          <TouchableOpacity
            style={styles.accordionHeader}
            onPress={() => toggleSection('about')}
            activeOpacity={0.7}
          >
            <View style={[styles.sectionIconBadge, { backgroundColor: 'rgba(100, 116, 139, 0.18)' }]}>
              <Text style={styles.sectionIconEmoji}>ℹ️</Text>
            </View>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={[styles.sectionTitle, { color: colors.inkPrimary, marginBottom: 2 }]}>
                {t('settings.about')}
              </Text>
              <Text style={[styles.accordionSub, { color: colors.inkSecondary }]} numberOfLines={1}>
                Version {Constants.expoConfig?.version || '2.1.0'} • Features &amp; Privacy Policy
              </Text>
            </View>
            <Text style={[styles.accordionChevron, { color: colors.inkTertiary }]}>
              {expandedSection === 'about' ? '▾' : '›'}
            </Text>
          </TouchableOpacity>
          {expandedSection === 'about' && (
          <View style={{ marginTop: 12 }}>
          <View style={styles.aboutRow}>
            <KhataCircleLogo size={36} textSize={18} />
            <Text style={[styles.appVersion, isDarkMode && styles.textSecondaryDark]}>
              Version {Constants.expoConfig?.version || '2.1.0'}
            </Text>
          </View>
          <Text style={[styles.appDesc, isDarkMode && styles.textSecondaryDark]}>
            Simple personal ledger and shared expense tracker that works offline anytime.
          </Text>

          <TouchableOpacity
            style={[
              styles.backupActionBtn,
              styles.backupActionPrimary,
              { marginTop: 12, marginBottom: 0, backgroundColor: colors.brandTint, borderColor: colors.brandPrimary },
            ]}
            onPress={() => navigation.navigate('FeaturesGuide')}
            activeOpacity={0.8}
          >
            <View style={[styles.sectionIconBadge, { backgroundColor: 'rgba(99, 102, 241, 0.16)' }]}>
              <Text style={styles.sectionIconEmoji}>✨</Text>
            </View>
            <View style={styles.backupActionTextCol}>
              <Text style={[styles.backupActionTitle, { color: colors.brandPrimary }]} numberOfLines={1}>
                Explore All Features & Guide
              </Text>
              <Text style={[styles.backupActionSub, { color: colors.inkSecondary }]} numberOfLines={1}>
                5 engines, swipes, privacy peek, offline, QR & exports
              </Text>
            </View>
            <Text style={[styles.backupActionChevron, { color: colors.brandPrimary }]}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.backupActionBtn,
              styles.backupActionPrimary,
              { marginTop: 10, marginBottom: 0, backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
            ]}
            onPress={() => navigation.navigate('PrivacyPolicy')}
            activeOpacity={0.8}
          >
            <View style={[styles.sectionIconBadge, { backgroundColor: 'rgba(16, 185, 129, 0.16)' }]}>
              <Text style={styles.sectionIconEmoji}>🛡️</Text>
            </View>
            <View style={styles.backupActionTextCol}>
              <Text style={[styles.backupActionTitle, { color: colors.inkPrimary }]} numberOfLines={1}>
                Privacy Policy
              </Text>
              <Text style={[styles.backupActionSub, { color: colors.inkSecondary }]} numberOfLines={1}>
                Offline storage, Circle sync, camera & data controls
              </Text>
            </View>
            <Text style={[styles.backupActionChevron, { color: colors.inkTertiary }]}>›</Text>
          </TouchableOpacity>
          </View>
          )}
        </View>

        {/* 6. On-Device Identity Info */}
        <View style={[styles.deviceNoticeBox, isDarkMode && styles.deviceNoticeBoxDark]}>
          <Text style={[styles.deviceNoticeText, isDarkMode && styles.textSecondaryDark]}>
            Device ID: {profile?.shortId || 'KC-LOCAL'} • Share and join groups easily using Circle codes or QR.
          </Text>
        </View>

        {/* Verified Creator Watermark Footer */}
        <CreatorBadge />
      </ScrollView>

      {/* UPI QR Code Modal */}
      <UpiQrModal
        visible={showQrModal}
        onClose={() => setShowQrModal(false)}
        upiId={isEditingProfile && editUpi.trim() ? editUpi.trim() : profile?.upiId || ''}
        name={isEditingProfile && editName.trim() ? editName.trim() : profile?.displayName}
      />

      <PinPromptModal
        visible={showDisableLockPinModal}
        title="Disable App Lock"
        subtitle="Enter your current 4-digit PIN to disable App Lock protection."
        confirmLabel="Disable Lock"
        onSuccess={async () => {
          if (!app) return;
          await app.appLock.disableAppLock();
          setIsAppLockEnabled(false);
          setBiometricEnabled(false);
          await app.secureStorage.set('kc_pref_biometric_unlock', 'false');
          Alert.alert('App PIN Lock', 'PIN security has been disabled.');
        }}
        onClose={() => setShowDisableLockPinModal(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  containerDark: {
    backgroundColor: '#090D16',
  },
  scrollContainer: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  header: {
    marginBottom: 16,
    paddingHorizontal: 2,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  headerTitleDark: {
    color: '#F8FAFC',
  },
  headerSub: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#64748B',
    marginTop: 2,
  },
  headerSubDark: {
    color: '#94A3B8',
  },

  // Profile Card
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  cardDark: {
    backgroundColor: '#111827',
    borderColor: '#1E293B',
    shadowColor: '#000000',
  },
  textPrimaryDark: {
    color: '#F8FAFC',
  },
  textSecondaryDark: {
    color: '#94A3B8',
  },
  dividerDark: {
    backgroundColor: '#1E293B',
  },
  settingRowDark: {
    borderBottomColor: '#1E293B',
  },
  themeBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  themeBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  engineCardDark: {
    backgroundColor: '#1F2937',
    borderColor: '#374151',
  },
  deviceNoticeBoxDark: {
    backgroundColor: '#111827',
    borderColor: '#1E293B',
  },
  profileContent: {
    padding: 18,
    zIndex: 1,
  },
  profileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#EEF2FF',
    borderWidth: 1.5,
    borderColor: '#C7D2FE',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  avatarText: {
    fontSize: 22,
    fontWeight: '800',
    color: '#4F46E5',
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  accountBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 4,
  },
  accountBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  profileTypeSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '500',
  },
  editBtn: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  editBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4F46E5',
  },
  upiDisplayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  upiTextCol: {
    flex: 1,
    marginRight: 10,
  },
  upiLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  upiValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
  },
  qrButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    gap: 6,
  },
  qrButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4F46E5',
  },
  upiInputHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
    marginTop: 6,
  },
  previewQrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 4,
  },
  previewQrBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4F46E5',
  },

  // Edit Form
  editForm: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  fieldLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    color: '#64748B',
    marginBottom: 4,
    marginTop: 6,
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    height: 40,
    fontSize: 13.5,
    color: '#0F172A',
  },
  saveProfileBtn: {
    backgroundColor: '#4F46E5',
    borderRadius: 12,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  saveProfileBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },

  // Section Card
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    padding: 16,
    marginBottom: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1.5,
  },
  groupLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.0,
    marginTop: 4,
    marginBottom: 8,
    marginLeft: 4,
  },
  sectionIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  sectionIconEmoji: {
    fontSize: 18,
  },
  engineRadioCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  engineRadioIconBox: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.1,
    color: '#0F172A',
    marginBottom: 12,
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  accordionSub: {
    fontSize: 12,
    fontWeight: '500',
  },
  accordionChevron: {
    fontSize: 18,
    fontWeight: '700',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowTextCol: {
    flex: 1,
    marginRight: 12,
  },
  rowLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  rowSub: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
    marginTop: 2,
  },
  actionPill: {
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
    marginTop: 10,
  },
  actionPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#4F46E5',
  },
  securityNoticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },
  securityNoticeIcon: {
    fontSize: 14,
    marginRight: 8,
  },
  securityNoticeText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '500',
    color: '#475569',
    lineHeight: 16,
  },

  // Info Rows
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  infoKey: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#334155',
  },
  infoVal: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 8,
  },
  statusPill: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  backupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  backupBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  backupBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  backupMetaBox: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  backupMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backupMetaSub: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  retentionChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  retentionChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  backupActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1.5,
    ...theme.brutal.shadowSm,
  },
  backupActionPrimary: {
    borderTopLeftRadius: 0,
    borderTopRightRadius: 14,
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 0,
    marginBottom: 10,
  },
  backupActionSecondary: {
    borderTopLeftRadius: 14,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 14,
  },
  backupActionIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  backupActionEmoji: {
    fontSize: 16,
  },
  backupActionTextCol: {
    flex: 1,
  },
  backupActionTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  backupActionSub: {
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 1,
  },
  backupActionChevron: {
    fontSize: 20,
    fontWeight: '700',
    marginLeft: 8,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  optimizeBtn: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  optimizeBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4F46E5',
  },

  // About
  aboutRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  appName: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  appVersion: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  appDesc: {
    fontSize: 12,
    fontWeight: '500',
    color: '#94A3B8',
    lineHeight: 16,
    marginTop: 2,
  },

  // Device Notice
  deviceNoticeBox: {
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    padding: 14,
    marginTop: 8,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  deviceNoticeText: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 18,
    textAlign: 'center',
  },

  // Settlement Engine Preferences
  engineSectionHeader: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  engineSectionSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  engineCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  engineCardActive: {
    borderColor: '#4F46E5',
    backgroundColor: '#EEF2FF',
  },
  engineHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  engineTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  engineTitleActive: {
    color: '#4338CA',
  },
  engineDesc: {
    fontSize: 11.5,
    color: '#64748B',
    lineHeight: 16,
  },
  activeEngineBadge: {
    backgroundColor: '#4338CA',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  activeEngineBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  inactiveEngineBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  inactiveEngineBadgeText: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '700',
  },
  accordionSelectBtn: {
    marginTop: 8,
    alignSelf: 'flex-start',
    backgroundColor: '#4F46E5',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  themeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  themeOptionCard: {
    flex: 1,
    minWidth: '46%',
    borderRadius: 12,
    borderWidth: 1.5,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  swatchPair: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  swatchDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
  },
  swatchDotOverlap: {
    marginLeft: -6,
  },
  themeOptionTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  themeOptionSub: {
    fontSize: 10,
    fontWeight: '500',
    marginTop: 2,
    textAlign: 'center',
  },
  accordionSelectBtnText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  splitPillsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  splitPrefPill: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  splitPrefPillDark: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  splitPrefPillActive: {
    backgroundColor: '#EEF2FF',
    borderColor: '#4F46E5',
  },
  splitPrefPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  splitPrefPillTextActive: {
    color: '#4338CA',
    fontWeight: '800',
  },
  authorFooter: {
    marginTop: 20,
    marginBottom: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorFooterText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
  },
  authorLink: {
    color: '#D97706',
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
});
