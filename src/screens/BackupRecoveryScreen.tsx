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
      await Share.share({
        title: `KhataCircle-Backup-${pkg.user.shortId || 'Data'}.json`,
        message: jsonStr,
      });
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
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Header Profile Identity */}
      <View style={styles.heroCard}>
        <DecorativeCorner variant="brand" size={130} position="top-right" />
        <Text style={styles.heroSub}>KHATACIRCLE IDENTITY</Text>
        <Text style={styles.heroTitle}>{profile?.displayName || 'User'}</Text>
        <Text style={styles.heroId}>ID: {profile?.shortId || 'KC-LOCAL'}</Text>
        <View style={styles.heroStatusRow}>
          <Text style={styles.heroStatusText}>
            {isGoogleConnected ? '● Cloud Recovery Active' : '○ Local-Only (On-Device Storage)'}
          </Text>
        </View>
      </View>

      {/* 1. Google Account Connection Section */}
      <View style={styles.sectionCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <GoogleLogoIcon size={22} />
          <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>Google Account Recovery</Text>
        </View>
        <Text style={styles.sectionDesc}>
          Connect your Google account to enable cross-device restoration and safe cloud recovery if you lose your phone. Your local data remains active even without Google.
        </Text>

        {isGoogleConnected ? (
          <View style={styles.connectedBox}>
            <View>
              <Text style={styles.connectedLabel}>Connected Account</Text>
              <Text style={styles.connectedEmail}>{profile?.googleEmail || 'Google Account Linked'}</Text>
            </View>
            <View style={styles.connectedBadge}>
              <Text style={styles.connectedBadgeText}>✓ Active</Text>
            </View>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.connectBtn}
            onPress={() => navigation.navigate('GoogleLogin')}
          >
            <Text style={styles.connectBtnText}>Connect Google Account</Text>
          </TouchableOpacity>
        )}

        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.btn, styles.backupBtn]}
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
            style={[styles.btn, styles.restoreNavBtn]}
            onPress={() => navigation.navigate('RestoreBackup')}
          >
            <Text style={styles.restoreNavBtnText}>Restore Data</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 2. Cloud Data Retention Policy (12 Months) */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Cloud Data Retention Policy</Text>
        <View style={styles.retentionBadge}>
          <Text style={styles.retentionBadgeText}>12-Month Cloud Expense Retention</Text>
        </View>
        <Text style={styles.retentionDesc}>
          Expense and transaction records synchronized to the cloud are retained for up to 12 months (365 days).
        </Text>
        <View style={styles.retentionInfoBox}>
          <Text style={styles.retentionInfoTitle}>Important Protection Guarantee:</Text>
          <Text style={styles.retentionInfoText}>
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
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Offline Backup & Export</Text>
        <Text style={styles.sectionDesc}>
          Export a complete, structured JSON backup of your KhataCircle ledgers and Circles for offline safekeeping or transferring between devices.
        </Text>

        <TouchableOpacity
          style={styles.exportBtn}
          onPress={handleExportJson}
          disabled={isExporting}
        >
          {isExporting ? (
            <ActivityIndicator color="#4F46E5" />
          ) : (
            <Text style={styles.exportBtnText}>📤 Export Structured Backup (JSON)</Text>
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
