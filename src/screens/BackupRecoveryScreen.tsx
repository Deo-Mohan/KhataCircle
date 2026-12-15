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
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { runWithoutAutoLock } from '../utils/appLockGuard';
import { recordBackupCompleted, getLastBackupDays } from '../utils/backupNudge';
import {
  getGoogleSessionInfo,
  signInWithGoogleDrive,
  signOutGoogle,
  findDriveBackup,
  uploadCompressedDriveBackup,
  downloadDriveBackup,
  deleteDriveBackup,
  DriveBackupMetadata,
  GoogleSessionInfo,
} from '../services/GoogleDriveBackupService';

type NavProps = NativeStackNavigationProp<RootStackParamList>;

export const BackupRecoveryScreen: React.FC = () => {
  const navigation = useNavigation<NavProps>();
  const { app, profile, colors, themeMode } = useApp();

  const [retentionInfo, setRetentionInfo] = useState<{
    retentionDays: number;
    recordsExpiringSoon: number;
    oldestRecordDate: string | null;
  } | null>(null);
  const [isBackingUp, setIsBackingUp] = useState<boolean>(false);
  const [isRestoringDrive, setIsRestoringDrive] = useState<boolean>(false);
  const [isDeletingDrive, setIsDeletingDrive] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [googleSession, setGoogleSession] = useState<GoogleSessionInfo>({
    email: null,
    name: null,
    providerToken: null,
  });
  const [driveBackup, setDriveBackup] = useState<DriveBackupMetadata | null>(null);
  const [lastLocalBackupDays, setLastLocalBackupDays] = useState<number | null>(null);
  const [recordCounts, setRecordCounts] = useState<{
    customers: number;
    transactions: number;
    circles: number;
  } | null>(null);

  const loadData = useCallback(async () => {
    if (!app) return;
    try {
      const [info, session, lastDays, pkg] = await Promise.all([
        app.backupRecoveryService.checkCloudRetentionStatus(),
        getGoogleSessionInfo(),
        getLastBackupDays(app.secureStorage),
        app.backupRecoveryService.createBackupPackage().catch(() => null),
      ]);
      setRetentionInfo(info);
      setGoogleSession(session);
      setLastLocalBackupDays(lastDays);
      if (pkg) {
        setRecordCounts({
          customers: pkg.metadata.customerCount,
          transactions: pkg.metadata.transactionCount,
          circles: pkg.metadata.circleCount,
        });
      }
      if (session.providerToken) {
        const meta = await findDriveBackup(session.providerToken).catch(() => null);
        setDriveBackup(meta);
      } else {
        setDriveBackup(null);
      }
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
      if (googleSession.providerToken) {
        const res = await uploadCompressedDriveBackup(googleSession.providerToken, pkg);
        const meta = await findDriveBackup(googleSession.providerToken).catch(() => null);
        setDriveBackup(meta);
        await recordBackupCompleted(app.secureStorage);
        const origKb = (res.originalBytes / 1024).toFixed(1);
        const compKb = (res.compressedBytes / 1024).toFixed(1);
        Alert.alert(
          'Google Drive Backup Saved',
          `Compressed ${origKb} KB → ${compKb} KB in your hidden Drive App Data folder (${pkg.metadata.customerCount} customers, ${pkg.metadata.transactionCount} transactions, ${pkg.metadata.circleCount} circles).`
        );
      } else {
        await recordBackupCompleted(app.secureStorage);
        Alert.alert(
          'Local Backup Verified',
          `Verified ${pkg.metadata.customerCount} customers, ${pkg.metadata.transactionCount} transactions, and ${pkg.metadata.circleCount} circles. Connect Google above to upload to Google Drive.`
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Backup failed';
      Alert.alert('Error', msg);
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleConnectGoogleDrive = async () => {
    try {
      await signInWithGoogleDrive();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed';
      Alert.alert('Google Sign-In Error', msg);
    }
  };

  const handleRestoreFromDrive = async () => {
    if (!app || !googleSession.providerToken) return;
    Alert.alert(
      'Restore from Google Drive',
      'Merge your compressed Google Drive backup into this device? Existing newer records will be preserved.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          onPress: async () => {
            setIsRestoringDrive(true);
            try {
              const pkg = await downloadDriveBackup(googleSession.providerToken!);
              const result = await app.backupRecoveryService.restoreBackup(pkg, 'merge');
              Alert.alert('Restore Complete', `Restored ${result.restoredCount} records from Google Drive.`);
            } catch (err: unknown) {
              const msg = err instanceof Error ? err.message : 'Restore failed';
              Alert.alert('Restore Error', msg);
            } finally {
              setIsRestoringDrive(false);
            }
          },
        },
      ]
    );
  };

  const handleDeleteDriveBackup = () => {
    if (!googleSession.providerToken) return;
    Alert.alert(
      'Delete Google Drive Backup',
      'This permanently deletes your KhataCircle backup from your Google Drive App Data folder. Your local device data will NOT be touched.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setIsDeletingDrive(true);
            try {
              await deleteDriveBackup(googleSession.providerToken!);
              setDriveBackup(null);
              Alert.alert('Deleted', 'Your Google Drive backup has been deleted.');
            } catch (err: unknown) {
              const msg = err instanceof Error ? err.message : 'Delete failed';
              Alert.alert('Delete Error', msg);
            } finally {
              setIsDeletingDrive(false);
            }
          },
        },
      ]
    );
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

  const isGoogleConnected =
    !!googleSession.email || profile?.authMode === 'google' || !!profile?.googleEmail;
  const connectedEmail = googleSession.email || profile?.googleEmail || 'Google Account Linked';

  const lastBackupDisplay = driveBackup?.modifiedTime
    ? new Date(driveBackup.modifiedTime).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : lastLocalBackupDays !== null
      ? lastLocalBackupDays === 0
        ? 'Today'
        : `${lastLocalBackupDays}d ago`
      : 'Never';

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.canvas, paddingTop: 16 }]}>
        <LoadingSkeleton count={4} themeMode={themeMode} />
      </View>
    );
  }

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.canvas }]} contentContainerStyle={styles.content}>
      {/* 1. Real-World Backup Health Hero */}
      <View style={[styles.heroCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <DecorativeCorner variant="brand" size={120} position="top-right" />
        <View style={styles.heroTopRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.heroSub, { color: colors.inkTertiary }]}>BACKUP &amp; RECOVERY</Text>
            <Text style={[styles.heroTitle, { color: colors.inkPrimary }]}>{profile?.displayName || 'User'}</Text>
            <Text style={[styles.heroId, { color: colors.brandPrimary }]}>ID: {profile?.shortId || 'KC-LOCAL'}</Text>
          </View>
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: isGoogleConnected ? colors.assetBg : colors.brandTint,
                borderColor: isGoogleConnected ? colors.assetPrimary : colors.borderSubtle,
              },
            ]}
          >
            <Text style={[styles.statusPillText, { color: isGoogleConnected ? colors.assetPrimary : colors.brandPrimary }]}>
              {isGoogleConnected ? '● Cloud Active' : '○ Local Only'}
            </Text>
          </View>
        </View>

        <View style={[styles.metricsStrip, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
          <View style={styles.metricItem}>
            <Text style={[styles.metricLabel, { color: colors.inkTertiary }]}>LAST BACKUP</Text>
            <Text style={[styles.metricValue, { color: colors.inkPrimary }]} numberOfLines={1}>
              {lastBackupDisplay}
            </Text>
          </View>
          <View style={[styles.metricDivider, { backgroundColor: colors.borderSubtle }]} />
          <View style={styles.metricItem}>
            <Text style={[styles.metricLabel, { color: colors.inkTertiary }]}>DRIVE SIZE</Text>
            <Text style={[styles.metricValue, { color: colors.inkPrimary }]}>
              {driveBackup ? `${(driveBackup.sizeBytes / 1024).toFixed(1)} KB` : '—'}
            </Text>
          </View>
          <View style={[styles.metricDivider, { backgroundColor: colors.borderSubtle }]} />
          <View style={styles.metricItem}>
            <Text style={[styles.metricLabel, { color: colors.inkTertiary }]}>RECORDS</Text>
            <Text style={[styles.metricValue, { color: colors.inkPrimary }]}>
              {recordCounts ? `${recordCounts.customers + recordCounts.transactions + recordCounts.circles}` : 'Local'}
            </Text>
          </View>
        </View>
      </View>

      {/* 2. Google Drive Backup (WhatsApp / Google One style) */}
      <View style={[styles.sectionCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <View style={styles.cardHeaderRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <GoogleLogoIcon size={24} />
            <View>
              <Text style={[styles.sectionTitle, { marginBottom: 0, color: colors.inkPrimary }]}>Google Drive Backup</Text>
              <Text style={{ fontSize: 11.5, color: colors.inkTertiary, fontWeight: '600' }}>
                Compressed &bull; Hidden App Folder
              </Text>
            </View>
          </View>
        </View>

        <Text style={[styles.sectionDesc, { color: colors.inkSecondary, marginTop: 10 }]}>
          Back up your Personal Khata, Shopping List, and Circles as a compressed file inside your Google Drive&rsquo;s private App Data folder. KhataCircle cannot access any other Drive files.
        </Text>

        {isGoogleConnected ? (
          <View style={[styles.connectedBox, { backgroundColor: colors.assetBg, borderColor: colors.borderSubtle }]}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={[styles.connectedLabel, { color: colors.assetPrimary }]}>GOOGLE ACCOUNT</Text>
              <Text style={[styles.connectedEmail, { color: colors.inkPrimary }]} numberOfLines={1}>
                {connectedEmail}
              </Text>
              {driveBackup ? (
                <Text style={{ fontSize: 11.5, color: colors.inkSecondary, marginTop: 2 }}>
                  Saved {(driveBackup.sizeBytes / 1024).toFixed(1)} KB &bull;{' '}
                  {new Date(driveBackup.modifiedTime).toLocaleDateString()}
                </Text>
              ) : (
                <Text style={{ fontSize: 11.5, color: colors.inkSecondary, marginTop: 2 }}>
                  No Drive backup uploaded yet
                </Text>
              )}
            </View>
            <TouchableOpacity
              style={[styles.signOutChip, { borderColor: colors.borderSubtle, backgroundColor: colors.surface1 }]}
              onPress={() => {
                void signOutGoogle().then(() => loadData());
              }}
            >
              <Text style={[styles.signOutChipText, { color: colors.inkSecondary }]}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={[styles.connectBtn, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}
            onPress={handleConnectGoogleDrive}
          >
            <GoogleLogoIcon size={18} />
            <Text style={[styles.connectBtnText, { color: colors.inkPrimary }]}>Connect Google Account</Text>
          </TouchableOpacity>
        )}

        {/* Primary Full-Width Backup CTA */}
        <TouchableOpacity
          style={[styles.primaryCta, { backgroundColor: colors.brandPrimary }]}
          onPress={isGoogleConnected ? handleBackupNow : handleConnectGoogleDrive}
          disabled={isBackingUp}
        >
          {isBackingUp ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryCtaText}>
              {googleSession.providerToken
                ? '☁️ Back Up to Google Drive Now'
                : isGoogleConnected
                  ? 'Verify Local Backup'
                  : 'Connect Google to Back Up'}
            </Text>
          )}
        </TouchableOpacity>

        {/* Secondary Drive Actions */}
        {googleSession.providerToken && driveBackup ? (
          <View style={[styles.actionRow, { marginTop: 10 }]}>
            <TouchableOpacity
              style={[styles.btn, styles.restoreNavBtn, { backgroundColor: colors.brandTint, borderColor: colors.borderSubtle }]}
              onPress={handleRestoreFromDrive}
              disabled={isRestoringDrive}
            >
              {isRestoringDrive ? (
                <ActivityIndicator color={colors.brandPrimary} />
              ) : (
                <Text style={[styles.restoreNavBtnText, { color: colors.brandPrimary }]}>⬇️ Restore Drive</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.btn, styles.deleteDriveBtn]}
              onPress={handleDeleteDriveBackup}
              disabled={isDeletingDrive}
            >
              {isDeletingDrive ? (
                <ActivityIndicator color="#DC2626" />
              ) : (
                <Text style={styles.deleteDriveBtnText}>🗑️ Delete Backup</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      {/* 3. Offline File Backup & Restore */}
      <View style={[styles.sectionCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>Offline File Backup</Text>
        <Text style={[styles.sectionDesc, { color: colors.inkSecondary }]}>
          Export a complete JSON backup file to your phone, WhatsApp, or email, or restore from an existing backup file.
        </Text>

        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.btn, styles.restoreNavBtn, { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary }]}
            onPress={handleExportJson}
            disabled={isExporting}
          >
            {isExporting ? (
              <ActivityIndicator color={colors.brandPrimary} />
            ) : (
              <Text style={[styles.restoreNavBtnText, { color: colors.brandPrimary }]}>📤 Export JSON</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.btn, styles.restoreNavBtn, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}
            onPress={() => navigation.navigate('RestoreBackup')}
          >
            <Text style={[styles.restoreNavBtnText, { color: colors.inkPrimary }]}>📥 Restore File</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 4. Data Safety Guarantees */}
      <View style={[styles.sectionCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>How Your Data Is Protected</Text>
        <View style={styles.guaranteeRow}>
          <Text style={styles.guaranteeIcon}>📱</Text>
          <View style={{ flex: 1 }}>
            <Text style={[styles.guaranteeTitle, { color: colors.inkPrimary }]}>Permanent On-Device SQLite</Text>
            <Text style={[styles.guaranteeDesc, { color: colors.inkSecondary }]}>
              Your local Khata records never expire and stay on your device even offline.
            </Text>
          </View>
        </View>
        <View style={styles.guaranteeRow}>
          <Text style={styles.guaranteeIcon}>🗜️</Text>
          <View style={{ flex: 1 }}>
            <Text style={[styles.guaranteeTitle, { color: colors.inkPrimary }]}>Compressed Private Drive Folder</Text>
            <Text style={[styles.guaranteeDesc, { color: colors.inkSecondary }]}>
              Backups are compressed before upload and isolated inside Google Drive&rsquo;s hidden app folder.
            </Text>
          </View>
        </View>
        <View style={[styles.guaranteeRow, { marginBottom: 0 }]}>
          <Text style={styles.guaranteeIcon}>☁️</Text>
          <View style={{ flex: 1 }}>
            <Text style={[styles.guaranteeTitle, { color: colors.inkPrimary }]}>12-Month Shared Circle Sync</Text>
            <Text style={[styles.guaranteeDesc, { color: colors.inkSecondary }]}>
              Synced group expenses are retained in the cloud for 365 days; local copies remain forever.
            </Text>
          </View>
        </View>

        {retentionInfo?.recordsExpiringSoon ? (
          <View style={styles.warningBox}>
            <Text style={styles.warningText}>
              ⚠️ {retentionInfo.recordsExpiringSoon} older cloud records are approaching the 12-month limit. Your local copies remain safe.
            </Text>
          </View>
        ) : null}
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
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  metricsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 14,
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
  },
  metricLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  metricValue: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  metricDivider: {
    width: 1,
    height: 26,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  signOutChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  signOutChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  primaryCta: {
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryCtaText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  deleteDriveBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  deleteDriveBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#DC2626',
  },
  guaranteeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 14,
  },
  guaranteeIcon: {
    fontSize: 20,
    marginTop: 1,
  },
  guaranteeTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    marginBottom: 2,
  },
  guaranteeDesc: {
    fontSize: 12.5,
    lineHeight: 17,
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
