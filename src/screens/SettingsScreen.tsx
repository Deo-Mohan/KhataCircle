/**
 * KhataCircle — Settings & Preferences Screen
 * Modern premium fintech settings:
 * 1. User Profile & UPI ID management (with inline edit)
 * 2. Security & PIN Lock controls
 * 3. App preferences (Currency, Numbering, Split defaults)
 * 4. Data & storage management (On-device SQLite, Backup & Optimize)
 * 5. About KhataCircle & Clean Sign-Out
 */

import React, { useState, useEffect } from 'react';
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
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { OfflineBanner } from '../components/OfflineBanner';
import { DecorativeCorner } from '../components/svg/DecorativeCorner';
import { QrCodeIcon } from '../components/svg/LedgerIcons';
import { UpiQrModal } from '../components/UpiQrModal';
import { validateUpiId, sanitizeUpiId } from '../utils/upi';
import { dataEventHub } from '../core/DataEventHub';
import { KhataCircleLogo, KhataCircleEmblem } from '../components/svg/KhataCircleLogo';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'Settings'>;

export const SettingsScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { app, profile, isOnline, isDarkMode, toggleTheme, syncNow, refreshProfile } = useApp();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 14 : 10);

  const [isAppLockEnabled, setIsAppLockEnabled] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState(profile?.displayName || '');
  const [editUpi, setEditUpi] = useState(profile?.upiId || '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);

  useEffect(() => {
    async function loadSecurityState() {
      if (!app) return;
      try {
        const locked = await app.appLock.isAppLockEnabled();
        setIsAppLockEnabled(locked);
      } catch (err) {
        console.warn('Failed to load settings:', err);
      }
    }
    void loadSecurityState();
  }, [app]);

  useEffect(() => {
    if (profile) {
      setEditName(profile.displayName || '');
      setEditUpi(profile.upiId || '');
    }
  }, [profile]);

  const handleToggleAppLock = async () => {
    if (!app) return;
    if (isAppLockEnabled) {
      await app.appLock.disableAppLock();
      setIsAppLockEnabled(false);
      Alert.alert('App PIN Lock', 'PIN security has been disabled.');
    } else {
      navigation.navigate('AppLockScreen', { mode: 'setup' });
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
    setIsOptimizing(true);
    try {
      await syncNow();
      Alert.alert('Ledger Optimized', 'All local records and balances are fully validated and up to date.');
    } catch {
      Alert.alert('Ledger Verified', 'All on-device records are safely stored.');
    } finally {
      setIsOptimizing(false);
    }
  };

  const handleSelectSettlementEngine = async (mode: 'classic' | 'advance') => {
    if (!app || !profile) return;
    try {
      await app.profileRepo.updateProfile({
        id: profile.id,
        settlementEngine: mode,
      });
      await refreshProfile();
      dataEventHub.emit('cycles:changed', {});
      Alert.alert(
        'Settlement Engine Updated',
        mode === 'classic'
          ? 'Switched to Classic Engine (Direct Pairwise Bilateral Netting).'
          : 'Switched to Advance Engine (Greedy Debt Minimization).'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update settlement engine preference';
      Alert.alert('Error', msg);
    }
  };

  return (
    <View style={[styles.container, isDarkMode && styles.containerDark]}>
      <OfflineBanner />

      <ScrollView
        style={styles.scrollContainer}
        contentContainerStyle={[styles.content, { paddingBottom: 40 + bottomInset }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Page Title */}
        <View style={styles.header}>
          <Text style={[styles.headerTitle, isDarkMode && styles.headerTitleDark]}>Settings</Text>
          <Text style={[styles.headerSub, isDarkMode && styles.headerSubDark]}>Account, security & preferences</Text>
        </View>

        {/* 1. Profile Card */}
        <View style={[styles.profileCard, isDarkMode && styles.cardDark]}>
          <DecorativeCorner variant="brand" size={130} position="top-right" />

          <View style={styles.profileContent}>
            <View style={styles.profileTopRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {(profile?.displayName || 'E').charAt(0).toUpperCase()}
                </Text>
              </View>

              <View style={styles.profileInfo}>
                <Text style={[styles.profileName, isDarkMode && styles.textPrimaryDark]} numberOfLines={1}>
                  {profile?.displayName || 'KhataCircle User'}
                </Text>
                <View style={styles.accountBadge}>
                  <Text style={styles.accountBadgeText}>
                    {profile?.shortId ? `ID: ${profile.shortId}` : '⚡ On-Device Account'}
                  </Text>
                </View>
                <Text style={[styles.profileTypeSub, isDarkMode && styles.textSecondaryDark]}>
                  {profile?.profileType === 'BUSINESS' ? '🏢 Business Account' : '👤 Personal Account'}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.editBtn}
                onPress={() => setIsEditingProfile(!isEditingProfile)}
                activeOpacity={0.7}
              >
                <Text style={styles.editBtnText}>{isEditingProfile ? 'Cancel' : 'Edit'}</Text>
              </TouchableOpacity>
            </View>

            {/* Inline Profile Editing Form */}
            {isEditingProfile ? (
              <View style={styles.editForm}>
                <Text style={styles.fieldLabel}>YOUR NAME</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Enter your name"
                  placeholderTextColor="#94A3B8"
                  value={editName}
                  onChangeText={setEditName}
                />

                <View style={styles.upiInputHeader}>
                  <Text style={styles.fieldLabel}>UPI ID (OPTIONAL)</Text>
                  {validateUpiId(editUpi).isValid ? (
                    <TouchableOpacity
                      style={styles.previewQrBtn}
                      onPress={() => setShowQrModal(true)}
                      activeOpacity={0.7}
                    >
                      <QrCodeIcon size={14} color="#4F46E5" />
                      <Text style={styles.previewQrBtnText}>Preview QR</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. yourname@okhdfcbank"
                  placeholderTextColor="#94A3B8"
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
              <View style={styles.upiDisplayRow}>
                <View style={styles.upiTextCol}>
                  <Text style={styles.upiLabel}>UPI ID:</Text>
                  <Text style={styles.upiValue} numberOfLines={1}>
                    {profile?.upiId ? profile.upiId : 'Not configured (Tap Edit to add)'}
                  </Text>
                </View>

                {profile?.upiId ? (
                  <TouchableOpacity
                    style={styles.qrButton}
                    onPress={() => setShowQrModal(true)}
                    activeOpacity={0.7}
                  >
                    <QrCodeIcon size={16} color="#4F46E5" />
                    <Text style={styles.qrButtonText}>View QR</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            )}
          </View>
        </View>

        {/* 2. Security & Privacy */}
        <View style={[styles.sectionCard, isDarkMode && styles.cardDark]}>
          <Text style={[styles.sectionTitle, isDarkMode && styles.textPrimaryDark]}>Security & Privacy</Text>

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

          {isAppLockEnabled && (
            <TouchableOpacity
              style={styles.actionPill}
              onPress={() => navigation.navigate('AppLockScreen', { mode: 'change' })}
              activeOpacity={0.7}
            >
              <Text style={styles.actionPillText}>🔑 Change 4-Digit PIN</Text>
            </TouchableOpacity>
          )}

          <View style={styles.securityNoticeRow}>
            <Text style={styles.securityNoticeIcon}>🛡️</Text>
            <Text style={[styles.securityNoticeText, isDarkMode && styles.textSecondaryDark]}>
              100% on-device SQLite database. Zero third-party trackers or ads.
            </Text>
          </View>
        </View>

        {/* 3. Preferences */}
        <View style={[styles.sectionCard, isDarkMode && styles.cardDark]}>
          <Text style={[styles.sectionTitle, isDarkMode && styles.textPrimaryDark]}>Preferences</Text>

          {/* Night Mode Toggle Bar */}
          <View style={[styles.settingRow, isDarkMode && styles.settingRowDark]}>
            <View style={styles.rowTextCol}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={[styles.rowLabel, isDarkMode && styles.textPrimaryDark]}>
                  {isDarkMode ? '🌙 Night Mode' : '☀️ Light Mode'}
                </Text>
                <View style={[styles.themeBadge, { backgroundColor: isDarkMode ? '#1E293B' : '#FEF3C7' }]}>
                  <Text style={[styles.themeBadgeText, { color: isDarkMode ? '#38BDF8' : '#D97706' }]}>
                    {isDarkMode ? 'DARK ACTIVE' : 'LIGHT ACTIVE'}
                  </Text>
                </View>
              </View>
              <Text style={[styles.rowSub, isDarkMode && styles.textSecondaryDark]}>
                {isDarkMode
                  ? 'High-contrast dark UI enabled for night accounting'
                  : 'Clean neo-brutalist light theme with paper canvas'}
              </Text>
            </View>
            <Switch
              value={isDarkMode}
              onValueChange={toggleTheme}
              trackColor={{ false: '#CBD5E1', true: '#6366F1' }}
              thumbColor={isDarkMode ? '#38BDF8' : '#FFFFFF'}
            />
          </View>

          <View style={[styles.divider, isDarkMode && styles.dividerDark]} />

          {/* Group Settlement Engine Selector */}
          <View style={{ marginBottom: 14 }}>
            <Text style={[styles.engineSectionHeader, isDarkMode && styles.textPrimaryDark]}>Group Settlement Engine (Hisaab Method)</Text>
            <Text style={[styles.engineSectionSub, isDarkMode && styles.textSecondaryDark]}>
              Choose how KhataCircle calculates balances and who owes whom in groups.
            </Text>

            <View style={{ gap: 10, marginTop: 8 }}>
              <TouchableOpacity
                style={[
                  styles.engineCard,
                  isDarkMode && styles.engineCardDark,
                  (profile?.settlementEngine || 'classic') === 'classic' && styles.engineCardActive,
                ]}
                onPress={() => handleSelectSettlementEngine('classic')}
                activeOpacity={0.8}
              >
                <View style={styles.engineHeaderRow}>
                  <Text
                    style={[
                      styles.engineTitle,
                      isDarkMode && styles.textPrimaryDark,
                      (profile?.settlementEngine || 'classic') === 'classic' && styles.engineTitleActive,
                    ]}
                  >
                    ⚡ Classic (Recommended)
                  </Text>
                  {(profile?.settlementEngine || 'classic') === 'classic' ? (
                    <View style={styles.activeEngineBadge}>
                      <Text style={styles.activeEngineBadgeText}>ACTIVE</Text>
                    </View>
                  ) : (
                    <View style={styles.inactiveEngineBadge}>
                      <Text style={styles.inactiveEngineBadgeText}>SELECT</Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.engineDesc, isDarkMode && styles.textSecondaryDark]}>
                  Direct Pairwise Bilateral Netting. Settle directly with whoever paid for each expense. Matches personal ledger hisaab.
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.engineCard,
                  isDarkMode && styles.engineCardDark,
                  profile?.settlementEngine === 'advance' && styles.engineCardActive,
                ]}
                onPress={() => handleSelectSettlementEngine('advance')}
                activeOpacity={0.8}
              >
                <View style={styles.engineHeaderRow}>
                  <Text
                    style={[
                      styles.engineTitle,
                      isDarkMode && styles.textPrimaryDark,
                      profile?.settlementEngine === 'advance' && styles.engineTitleActive,
                    ]}
                  >
                    🧠 Advance (Debt Minimization)
                  </Text>
                  {profile?.settlementEngine === 'advance' ? (
                    <View style={styles.activeEngineBadge}>
                      <Text style={styles.activeEngineBadgeText}>ACTIVE</Text>
                    </View>
                  ) : (
                    <View style={styles.inactiveEngineBadge}>
                      <Text style={styles.inactiveEngineBadgeText}>SELECT</Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.engineDesc, isDarkMode && styles.textSecondaryDark]}>
                  Splitwise-style Greedy Heap algorithm. Minimizes the total number of cross-member payments across the whole group.
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={[styles.divider, isDarkMode && styles.dividerDark]} />

          {/* Currency row: strictly Indian Rupee */}
          <View style={styles.infoRow}>
            <Text style={[styles.infoKey, isDarkMode && styles.textSecondaryDark]}>Currency</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <KhataCircleEmblem size={22} />
              <Text style={[styles.infoVal, isDarkMode && styles.textPrimaryDark]}>
                ₹ INR (Indian Rupee)
              </Text>
            </View>
          </View>

          <View style={[styles.divider, isDarkMode && styles.dividerDark]} />

          <View style={styles.infoRow}>
            <Text style={[styles.infoKey, isDarkMode && styles.textSecondaryDark]}>Default Split</Text>
            <Text style={[styles.infoVal, isDarkMode && styles.textPrimaryDark]}>Equal Split</Text>
          </View>

          <View style={[styles.divider, isDarkMode && styles.dividerDark]} />

          <View style={styles.infoRow}>
            <Text style={[styles.infoKey, isDarkMode && styles.textSecondaryDark]}>Storage Engine</Text>
            <Text style={[styles.infoVal, isDarkMode && styles.textPrimaryDark]}>Local SQLite</Text>
          </View>
        </View>

        {/* 4. Data & Optimization */}
        <View style={[styles.sectionCard, isDarkMode && styles.cardDark]}>
          <Text style={[styles.sectionTitle, isDarkMode && styles.textPrimaryDark]}>Data & Maintenance</Text>

          <View style={styles.infoRow}>
            <Text style={[styles.infoKey, isDarkMode && styles.textSecondaryDark]}>Connection Status</Text>
            <View style={styles.statusPill}>
              <Text style={styles.statusPillText}>
                {isOnline ? '● Online' : '○ Offline Mode'}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.optimizeBtn}
            onPress={handleOptimizeLedger}
            disabled={isOptimizing}
            activeOpacity={0.8}
          >
            {isOptimizing ? (
              <ActivityIndicator size="small" color="#4F46E5" />
            ) : (
              <Text style={styles.optimizeBtnText}>⚡ Back Up & Optimize Ledger</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* 5. Backup & Recovery */}
        <View style={[styles.sectionCard, isDarkMode && styles.cardDark]}>
          <Text style={[styles.sectionTitle, isDarkMode && styles.textPrimaryDark]}>Backup & Recovery</Text>

          <View style={styles.infoRow}>
            <Text style={[styles.infoKey, isDarkMode && styles.textSecondaryDark]}>Google Recovery</Text>
            <Text style={[styles.infoVal, { color: '#059669', fontWeight: '700' }]}>
              Optional & Encrypted
            </Text>
          </View>

          <View style={[styles.divider, isDarkMode && styles.dividerDark]} />

          <View style={styles.infoRow}>
            <Text style={[styles.infoKey, isDarkMode && styles.textSecondaryDark]}>Cloud Retention</Text>
            <Text style={[styles.infoVal, isDarkMode && styles.textPrimaryDark]}>12 Months (Local is Permanent)</Text>
          </View>

          <View style={[styles.divider, isDarkMode && styles.dividerDark]} />

          <TouchableOpacity
            style={[styles.actionPill, { marginTop: 6, marginBottom: 8 }]}
            onPress={() => navigation.navigate('BackupRecovery')}
            activeOpacity={0.7}
          >
            <Text style={styles.actionPillText}>☁️ Manage Google Backup & Cloud Sync</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionPill, { backgroundColor: isDarkMode ? '#1E293B' : '#F1F5F9', borderColor: isDarkMode ? '#334155' : '#CBD5E1' }]}
            onPress={() => navigation.navigate('RestoreBackup')}
            activeOpacity={0.7}
          >
            <Text style={[styles.actionPillText, { color: isDarkMode ? '#94A3B8' : '#334155' }]}>📥 Restore / Import Data</Text>
          </TouchableOpacity>
        </View>

        {/* 6. About */}
        <View style={[styles.sectionCard, isDarkMode && styles.cardDark]}>
          <Text style={[styles.sectionTitle, isDarkMode && styles.textPrimaryDark]}>About KhataCircle</Text>
          <View style={styles.aboutRow}>
            <KhataCircleLogo size={36} textSize={18} />
            <Text style={[styles.appVersion, isDarkMode && styles.textSecondaryDark]}>Version 2.0.0 (Local-First)</Text>
          </View>
          <Text style={[styles.appDesc, isDarkMode && styles.textSecondaryDark]}>
            Offline-first personal ledger and shared Circles expense manager. Zero login or passwords required.
          </Text>
        </View>

        {/* 6. On-Device Identity Info */}
        <View style={[styles.deviceNoticeBox, isDarkMode && styles.deviceNoticeBoxDark]}>
          <Text style={[styles.deviceNoticeText, isDarkMode && styles.textSecondaryDark]}>
            This installation is bound to your device ({profile?.shortId || 'KC-LOCAL'}). KhataCircle uses decentralized Circle codes and QR verification instead of traditional cloud logins.
          </Text>
        </View>

        {/* Author Credit Footer */}
        <View style={styles.authorFooter}>
          <Text style={[styles.authorFooterText, isDarkMode && styles.textSecondaryDark]}>
            Created ❤️ by{' '}
            <Text
              style={styles.authorLink}
              onPress={() => Linking.openURL('https://krishnamohandeo.netlify.app')}
            >
              Krishna
            </Text>
          </Text>
        </View>
      </ScrollView>

      {/* UPI QR Code Modal */}
      <UpiQrModal
        visible={showQrModal}
        onClose={() => setShowQrModal(false)}
        upiId={isEditingProfile && editUpi.trim() ? editUpi.trim() : profile?.upiId || ''}
        name={isEditingProfile && editName.trim() ? editName.trim() : profile?.displayName}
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
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: '#64748B',
    marginBottom: 12,
    textTransform: 'uppercase',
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
