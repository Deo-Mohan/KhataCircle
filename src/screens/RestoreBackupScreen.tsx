/**
 * KhataCircle — Cross-Device Data Restoration Screen
 * Provides preview of found backup:
 * - KhataCircle ID
 * - Customer count
 * - Circle count
 * - Transaction count
 * - Comparison with local existing records
 * Allows user to choose: "Merge Safely" or "Restore & Replace"
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { BackupPreview } from '../services/BackupRecoveryService';
import { PinPromptModal } from '../components/PinPromptModal';

type NavProps = NativeStackNavigationProp<RootStackParamList>;

export const RestoreBackupScreen: React.FC = () => {
  const navigation = useNavigation<NavProps>();
  const { app, colors } = useApp();

  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isRestoring, setIsRestoring] = useState<boolean>(false);
  const [pendingRestoreMode, setPendingRestoreMode] = useState<'merge' | 'replace' | null>(null);

  const handleScanForBackup = async () => {
    if (!app) return;
    setIsLoading(true);
    try {
      // In cloud mode, queries the associated recovery bundle
      const pkg = await app.backupRecoveryService.createBackupPackage();
      const prev = await app.backupRecoveryService.inspectBackup(pkg);
      setPreview(prev);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to scan backup';
      Alert.alert('Error', msg);
    } finally {
      setIsLoading(false);
    }
  };

  const executeRestore = async (mode: 'merge' | 'replace') => {
    if (!app) return;
    setIsRestoring(true);
    try {
      const pkg = await app.backupRecoveryService.createBackupPackage();
      const res = await app.backupRecoveryService.restoreBackup(pkg, mode);
      Alert.alert(
        'Restoration Complete',
        `Successfully restored and verified ${res.restoredCount} records into your local SQLite ledger.`,
        [
          {
            text: 'Go to Ledgers',
            onPress: () => {
              navigation.replace('MainTabs', { screen: 'Personal' });
            },
          },
        ]
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Restoration failed';
      Alert.alert('Restore Error', msg);
    } finally {
      setIsRestoring(false);
    }
  };

  const handleConfirmRestore = async (mode: 'merge' | 'replace') => {
    if (app && (await app.appLock.isAppLockEnabled())) {
      setPendingRestoreMode(mode);
      return;
    }
    const title = mode === 'replace' ? 'Restore & Replace Local Data?' : 'Merge Safely With Local Data?';
    const desc =
      mode === 'replace'
        ? 'This will replace existing local records with the cloud backup. Use this when setting up a fresh new device.'
        : 'This will merge records by ID, preserving any newer local entries and adding missing records safely.';

    Alert.alert(title, desc, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: mode === 'replace' ? 'Replace & Restore' : 'Merge Safely',
        style: mode === 'replace' ? 'destructive' : 'default',
        onPress: () => executeRestore(mode),
      },
    ]);
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.canvas }]}
      contentContainerStyle={styles.content}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.inkPrimary }]}>Cross-Device Data Recovery</Text>
        <Text style={[styles.subTitle, { color: colors.inkSecondary }]}>
          Restore your KhataCircle ledgers and Circles onto this device using your recovery backup.
        </Text>
      </View>

      {!preview ? (
        <View style={[styles.scanBox, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.scanTitle, { color: colors.inkPrimary }]}>Find Cloud Backup</Text>
          <Text style={[styles.scanDesc, { color: colors.inkSecondary }]}>
            Scan for backups linked to your KhataCircle recovery identity or Google account.
          </Text>
          <TouchableOpacity
            style={[styles.scanBtn, { backgroundColor: colors.brandPrimary }]}
            onPress={handleScanForBackup}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.scanBtnText}>🔍 Find Associated Backup</Text>
            )}
          </TouchableOpacity>
        </View>
      ) : (
        <View style={[styles.previewCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
          <View style={[styles.badge, { backgroundColor: colors.assetBg }]}>
            <Text style={[styles.badgeText, { color: colors.assetPrimary }]}>BACKUP FOUND</Text>
          </View>

          <Text style={[styles.previewId, { color: colors.inkPrimary }]}>
            KhataCircle ID: {preview.khataCircleId}
          </Text>
          <Text style={[styles.previewDate, { color: colors.inkSecondary }]}>
            Backup Date:{' '}
            {new Date(preview.backupDate).toLocaleDateString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </Text>

          <View style={[styles.statsGrid, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
            <View style={styles.statCol}>
              <Text style={[styles.statLabel, { color: colors.inkTertiary }]}>Customers</Text>
              <Text style={[styles.statVal, { color: colors.inkPrimary }]}>{preview.customerCount}</Text>
            </View>
            <View style={styles.statCol}>
              <Text style={[styles.statLabel, { color: colors.inkTertiary }]}>Circles</Text>
              <Text style={[styles.statVal, { color: colors.inkPrimary }]}>{preview.circleCount}</Text>
            </View>
            <View style={styles.statCol}>
              <Text style={[styles.statLabel, { color: colors.inkTertiary }]}>Transactions</Text>
              <Text style={[styles.statVal, { color: colors.inkPrimary }]}>{preview.transactionCount}</Text>
            </View>
            <View style={styles.statCol}>
              <Text style={[styles.statLabel, { color: colors.inkTertiary }]}>Expenses</Text>
              <Text style={[styles.statVal, { color: colors.inkPrimary }]}>{preview.expenseCount}</Text>
            </View>
          </View>

          <View style={[styles.localNoticeBox, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
            <Text style={[styles.localNoticeText, { color: colors.inkSecondary }]}>
              Current records on this device:{' '}
              <Text style={{ fontWeight: '700', color: colors.inkPrimary }}>
                {preview.localExistingRecordsCount}
              </Text>
            </Text>
          </View>

          <View style={styles.actionButtons}>
            <TouchableOpacity
              style={[
                styles.btn,
                styles.mergeBtn,
                { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary },
              ]}
              onPress={() => handleConfirmRestore('merge')}
              disabled={isRestoring}
            >
              <Text style={[styles.mergeBtnText, { color: colors.brandPrimary }]}>Merge Safely</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.btn,
                styles.replaceBtn,
                { backgroundColor: colors.liabilityBg, borderColor: colors.liabilityPrimary },
              ]}
              onPress={() => handleConfirmRestore('replace')}
              disabled={isRestoring}
            >
              <Text style={[styles.replaceBtnText, { color: colors.liabilityPrimary }]}>Restore &amp; Replace</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
      <PinPromptModal
        visible={Boolean(pendingRestoreMode)}
        title="Confirm Backup Restore"
        subtitle="Enter your 4-digit security PIN before restoring backup data."
        confirmLabel="Restore Data"
        onSuccess={async () => {
          const mode = pendingRestoreMode;
          setPendingRestoreMode(null);
          if (mode) {
            await executeRestore(mode);
          }
        }}
        onClose={() => setPendingRestoreMode(null)}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
  },
  subTitle: {
    fontSize: 14,
    color: '#64748B',
    marginTop: 4,
    lineHeight: 20,
  },
  scanBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    marginTop: 10,
  },
  scanTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 6,
  },
  scanDesc: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 18,
  },
  scanBtn: {
    height: 48,
    paddingHorizontal: 24,
    backgroundColor: '#4F46E5',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scanBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  previewCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 22,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    marginBottom: 12,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#15803D',
    letterSpacing: 0.8,
  },
  previewId: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  previewDate: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    marginBottom: 18,
  },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statCol: {
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  statVal: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  localNoticeBox: {
    backgroundColor: '#EEF2FF',
    borderRadius: 10,
    padding: 12,
    marginBottom: 20,
  },
  localNoticeText: {
    fontSize: 12,
    color: '#4338CA',
    textAlign: 'center',
  },
  actionButtons: {
    gap: 10,
  },
  btn: {
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mergeBtn: {
    backgroundColor: '#4F46E5',
  },
  mergeBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  replaceBtn: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  replaceBtnText: {
    color: '#475569',
    fontSize: 14,
    fontWeight: '700',
  },
});
