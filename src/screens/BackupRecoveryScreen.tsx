/**
 * KhataCircle — Backup & Data Recovery Screen
 * Features:
 * 1. Optional Google account connection for cross-device recovery (never replaces KhataCircle ID)
 * 2. 12-Month Cloud Data Retention explanation and policy status
 * 3. Structured Data Export (JSON structured backup) & Local Storage details
 * 4. Restore Data from Cloud or Local Backup
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Share,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { DecorativeCorner } from '../components/svg/DecorativeCorner';
import { GoogleLogoIcon } from '../components/svg/LedgerIcons';
import { runWithoutAutoLock } from '../utils/appLockGuard';
import { recordBackupCompleted } from '../utils/backupNudge';

type NavProps = NativeStackNavigationProp<RootStackParamList>;

export const BackupRecoveryScreen: React.FC = () => {
  const navigation = useNavigation<NavProps>();
  const { app, profile, colors } = useApp();

  const [retentionInfo, setRetentionInfo] = useState<{
    retentionDays: number;
    recordsExpiringSoon: number;
    oldestRecordDate: string | null;
  } | null>(null);
  const [isBackingUp, setIsBackingUp] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const loadData = useCallback(async () => {
    if (!app) return;
    try {
      const info = await app.backupRecoveryService.checkCloudRetentionStatus();
      setRetentionInfo(info);
    } catch (err) {
      console.warn('Failed to load retention status:', err);
    } finally {
      setIsLoading(false);
    }
  }, [app]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleBackupNow = async () => {
    if (!app) return;
    setIsBackingUp(true);
    try {
      const pkg = await app.backupRecoveryService.createBackupPackage();
      await recordBackupCompleted(app.secureStorage);
      Alert.alert(
        'Backup Completed',
        `Successfully backed up ${pkg.metadata.customerCount} customers, ${pkg.metadata.transactionCount} transactions, and ${pkg.metadata.circleCount} circles.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Backup failed';
      Alert.alert('Error', msg);
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleExportJson = async () => {
    if (!app) return;
    setIsExporting(true);
    try {
      const pkg = await app.backupRecoveryService.createBackupPackage();
      const jsonStr = JSON.stringify(pkg, null, 2);
      await runWithoutAutoLock(() =>
        Share.share({
          title: `KhataCircle-Backup-${pkg.user.shortId || 'Data'}.json`,
          message: jsonStr,
        })
      );
      await recordBackupCompleted(app.secureStorage);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Export failed';
      Alert.alert('Export Error', msg);
    } finally {
      setIsExporting(false);
    }
  };

  const isGoogleConnected = profile?.authMode === 'google' || !!profile?.googleEmail;

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.canvas, justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={colors.brandPrimary} />
      </View>
    );
  }

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.canvas }]} contentContainerStyle={styles.content}>
      {/* Header Profile Identity */}
      <View style={[styles.heroCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <DecorativeCorner variant="brand" size={130} position="top-right" />
        <Text style={[styles.heroSub, { color: colors.inkTertiary }]}>KHATACIRCLE IDENTITY</Text>
        <Text style={[styles.heroTitle, { color: colors.inkPrimary }]}>{profile?.displayName || 'User'}</Text>
        <Text style={[styles.heroId, { color: colors.inkSecondary }]}>ID: {profile?.shortId || 'KC-LOCAL'}</Text>
        <View style={styles.heroStatusRow}>
          <Text style={[styles.heroStatusText, { color: isGoogleConnected ? colors.assetPrimary : colors.inkSecondary }]}>
            {isGoogleConnected ? '● Cloud Recovery Active' : '○ Local-Only (On-Device Storage)'}
          </Text>
        </View>
      </View>

      {/* 1. Google Account Connection Section */}
      <View style={[styles.sectionCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <GoogleLogoIcon size={22} />
          <Text style={[styles.sectionTitle, { marginBottom: 0, color: colors.inkPrimary }]}>Google Account Recovery</Text>
        </View>
        <Text style={[styles.sectionDesc, { color: colors.inkSecondary }]}>
          Connect your Google account to enable cross-device restoration and safe cloud recovery if you lose your phone. Your local data remains active even without Google.
        </Text>

        {isGoogleConnected ? (
          <View style={[styles.connectedBox, { backgroundColor: colors.assetBg, borderColor: colors.borderSubtle }]}>
            <View>
              <Text style={[styles.connectedLabel, { color: colors.assetPrimary }]}>Connected Account</Text>
              <Text style={[styles.connectedEmail, { color: colors.inkPrimary }]}>{profile?.googleEmail || 'Google Account Linked'}</Text>
            </View>
            <View style={[styles.connectedBadge, { backgroundColor: colors.assetPrimary }]}>
              <Text style={styles.connectedBadgeText}>✓ Active</Text>
            </View>
          </View>
        ) : (
          <TouchableOpacity
            style={[styles.connectBtn, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}
            onPress={() => navigation.navigate('GoogleLogin')}
          >
            <Text style={[styles.connectBtnText, { color: colors.inkPrimary }]}>Connect Google Account</Text>
          </TouchableOpacity>
        )}

        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.btn, styles.backupBtn, { backgroundColor: colors.brandPrimary }]}
            onPress={handleBackupNow}
            disabled={isBackingUp}
          >
            {isBackingUp ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.backupBtnText}>Backup Now</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.btn, styles.restoreNavBtn, { backgroundColor: colors.brandTint, borderColor: colors.borderSubtle }]}
            onPress={() => navigation.navigate('RestoreBackup')}
          >
            <Text style={[styles.restoreNavBtnText, { color: colors.brandPrimary }]}>Restore Data</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 2. Cloud Data Retention Policy (12 Months) */}
      <View style={[styles.sectionCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>Cloud Data Retention Policy</Text>
        <View style={[styles.retentionBadge, { backgroundColor: colors.brandTint }]}>
          <Text style={[styles.retentionBadgeText, { color: colors.brandPrimary }]}>12-Month Cloud Expense Retention</Text>
        </View>
        <Text style={[styles.retentionDesc, { color: colors.inkSecondary }]}>
          Expense and transaction records synchronized to the cloud are retained for up to 12 months (365 days).
        </Text>
        <View style={[styles.retentionInfoBox, { backgroundColor: colors.assetBg, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.retentionInfoTitle, { color: colors.assetPrimary }]}>Important Protection Guarantee:</Text>
          <Text style={[styles.retentionInfoText, { color: colors.inkPrimary }]}>
            Your local device records and complete historical ledger are stored permanently on your phone's SQLite database and will NOT be deleted when cloud retention expires.
          </Text>
        </View>

        {retentionInfo?.recordsExpiringSoon ? (
          <View style={styles.warningBox}>
            <Text style={styles.warningText}>
              ⚠️ {retentionInfo.recordsExpiringSoon} older cloud records are approaching the 12-month retention limit. Your local copies remain safe.
            </Text>
          </View>
        ) : null}
      </View>

      {/* 3. Local Data Export & Migration */}
      <View style={[styles.sectionCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>Offline Backup & Export</Text>
        <Text style={[styles.sectionDesc, { color: colors.inkSecondary }]}>
          Export a complete, structured JSON backup of your KhataCircle ledgers and Circles for offline safekeeping or transferring between devices.
        </Text>

        <TouchableOpacity
          style={[styles.exportBtn, { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary }]}
          onPress={handleExportJson}
          disabled={isExporting}
        >
          {isExporting ? (
            <ActivityIndicator color={colors.brandPrimary} />
          ) : (
            <Text style={[styles.exportBtnText, { color: colors.brandPrimary }]}>📤 Export Structured Backup (JSON)</Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    position: 'relative',
    overflow: 'hidden',
  },
  heroSub: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 1.2,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 4,
  },
  heroId: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4F46E5',
    fontFamily: 'monospace',
    marginTop: 2,
  },
  heroStatusRow: {
    marginTop: 10,
  },
  heroStatusText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 6,
  },
  sectionDesc: {
    fontSize: 13,
    color: '#64748B',
    lineHeight: 18,
    marginBottom: 14,
  },
  connectedBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  connectedLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  connectedEmail: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
  },
  connectedBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  connectedBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
  },
  connectBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  connectBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  btn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backupBtn: {
    backgroundColor: '#4F46E5',
  },
  backupBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  restoreNavBtn: {
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  restoreNavBtnText: {
    color: '#4F46E5',
    fontSize: 14,
    fontWeight: '700',
  },
  retentionBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 8,
  },
  retentionBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  retentionDesc: {
    fontSize: 13,
    color: '#64748B',
    lineHeight: 18,
    marginBottom: 10,
  },
  retentionInfoBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  retentionInfoTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  retentionInfoText: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 16,
  },
  warningBox: {
    marginTop: 10,
    backgroundColor: '#FEF3C7',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  warningText: {
    fontSize: 12,
    color: '#92400E',
    lineHeight: 16,
  },
  exportBtn: {
    height: 48,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  exportBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#4F46E5',
  },
});
