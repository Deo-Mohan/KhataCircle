/**
 * KhataCircle — Signature ZERO Cycle Closing Modal
 * Screen 23 specification: The signature Zero Ceremony.
 * Checks for unsynced mutations, presents "Some changes are still waiting to sync" warning,
 * provides [Sync Now], [Cancel], and [Proceed], locks active cycle into immutable archive,
 * and starts fresh Cycle #(N+1) at ₹0.00.
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { PastelBackdrop } from '../components/PastelBackdrop';
import { ZeroCyclePreview } from '../services/ZeroCycleEngine';
import { formatCurrency } from '../utils/money';
import { theme } from '../utils/theme';

type RouteProps = RouteProp<RootStackParamList, 'ZeroCycleModal'>;
type NavProp = NativeStackNavigationProp<RootStackParamList, 'ZeroCycleModal'>;

export const ZeroCycleModalScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProp>();
  const { groupId } = route.params;
  const { app, profile, syncNow, colors, themeMode } = useApp();

  const [preview, setPreview] = useState<ZeroCyclePreview | null>(null);
  const [customCycleName, setCustomCycleName] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isExecuting, setIsExecuting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const loadPreview = useCallback(async () => {
    if (!app || !profile) return;
    try {
      const p = await app.zeroCycleEngine.generateCyclePreview({
        groupId,
        currentUserId: profile.id,
      });
      setPreview(p);
    } catch (err) {
      console.warn('Failed to generate zero cycle preview:', err);
    } finally {
      setIsLoading(false);
    }
  }, [app, profile, groupId]);

  useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

  const handleSyncNow = async () => {
    setIsSyncing(true);
    try {
      await syncNow();
      await loadPreview();
      Alert.alert('Synchronized', 'Pending changes have been synchronized with the cloud.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sync failed';
      Alert.alert('Sync Error', msg);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleExecuteZero = async (allowUnsynced = false) => {
    if (!app || !profile) return;
    setIsExecuting(true);
    try {
      const result = await app.zeroCycleEngine.executeZeroCycle({
        groupId,
        closedByProfileId: profile.id,
        allowUnsynced,
        customCycleTitle: customCycleName.trim() || undefined,
      });

      navigation.replace('CycleClosedConfirmation', { cycleId: result.archivedCycleId });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to close expense cycle';
      Alert.alert('Zero Cycle Blocked', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  if (isLoading) {
    return (
      <View style={[styles.darkContainer, { backgroundColor: colors.canvas }]}>
        <ActivityIndicator size="large" color={colors.zeroRadiant} />
      </View>
    );
  }

  if (!preview) {
    return (
      <View style={[styles.darkContainer, { backgroundColor: colors.canvas }]}>
        <Text style={[styles.errorText, { color: colors.liabilityPrimary }]}>Unable to load active cycle information.</Text>
        <TouchableOpacity style={[styles.backBtn, { backgroundColor: colors.surface2 }]} onPress={() => navigation.goBack()}>
          <Text style={[styles.backBtnText, { color: colors.inkPrimary }]}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const hasUnsynced = preview.hasUnsyncedChanges;

  return (
    <View style={[styles.darkContainer, { backgroundColor: colors.canvas }]}>
      <PastelBackdrop />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content}>
      {/* Ceremony Card */}
      <View
        style={[
          styles.ceremonyCard,
          { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
        ]}
      >
        <View
          style={[
            styles.iconCircle,
            { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary },
          ]}
        >
          <Text style={[styles.ceremonyIcon, { color: colors.brandPrimary }]}>⟳</Text>
        </View>

        <Text style={[styles.title, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
          Close & Zero This Cycle?
        </Text>
        <Text style={[styles.subtitle, { color: colors.inkSecondary }]}>
          This will finalize {preview.currentCycle.cycleTitle} and initialize a fresh slate starting at {formatCurrency(0)}.
        </Text>

        {/* Custom Cycle Name */}
        <View style={styles.nameInputWrap}>
          <Text style={[styles.nameInputLabel, { color: colors.inkSecondary }]}>CYCLE NAME</Text>
          <TextInput
            style={[
              styles.nameInput,
              {
                backgroundColor: colors.surface2,
                borderColor: colors.borderSubtle,
                color: colors.inkPrimary,
              },
            ]}
            placeholder={`e.g. Goa Trip, Nov Rent (Default: ${preview.currentCycle.cycleTitle.replace(/\s*\(Active\)\s*$/i, '')})`}
            placeholderTextColor={colors.inkTertiary}
            value={customCycleName}
            onChangeText={setCustomCycleName}
            maxLength={48}
          />
        </View>

        {/* Financial Summary */}
        <View
          style={[
            styles.summaryBox,
            { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
          ]}
        >
          <View style={styles.summaryRow}>
            <Text style={[styles.summaryLabel, { color: colors.inkSecondary }]}>Total Cycle Spending</Text>
            <Text style={[styles.summaryValue, { color: colors.inkPrimary }]}>
              {formatCurrency(preview.balances.totalSpendingRupees)}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={[styles.summaryLabel, { color: colors.inkSecondary }]}>Pending Debts to Settle</Text>
            <Text style={[styles.summaryValue, { color: colors.inkPrimary }]}>
              {preview.settlementInstructions.length} transfer{preview.settlementInstructions.length === 1 ? '' : 's'}
            </Text>
          </View>
        </View>

        {/* Unsynced Changes Warning Banner */}
        {hasUnsynced && (
          <View style={styles.warningBox}>
            <Text style={styles.warningTitle}>⚠️ Some changes are still waiting to sync</Text>
            <Text style={styles.warningText}>
              There are {preview.pendingUnsyncedCount} changes waiting to upload. We recommend synchronizing before closing the cycle to avoid conflicts.
            </Text>
            <View style={styles.syncActionRow}>
              <TouchableOpacity
                style={styles.syncNowBtn}
                onPress={handleSyncNow}
                disabled={isSyncing}
              >
                {isSyncing ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.syncNowBtnText}>Sync Now</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Certified Commitments */}
        <View style={styles.commitmentsList}>
          <View style={styles.commitmentRow}>
            <Text style={[styles.checkIcon, { color: colors.assetPrimary }]}>✓</Text>
            <Text style={[styles.commitmentText, { color: colors.inkSecondary }]}>
              All balances permanently archived in certified ledger history
            </Text>
          </View>
          <View style={styles.commitmentRow}>
            <Text style={[styles.checkIcon, { color: colors.assetPrimary }]}>✓</Text>
            <Text style={[styles.commitmentText, { color: colors.inkSecondary }]}>
              Cycle #{preview.currentCycle.cycleNumber + 1} starts fresh at {formatCurrency(0)}
            </Text>
          </View>
          <View style={styles.commitmentRow}>
            <Text style={[styles.checkIcon, { color: colors.assetPrimary }]}>✓</Text>
            <Text style={[styles.commitmentText, { color: colors.inkSecondary }]}>
              Past receipts, notes, and locations are preserved and immutable
            </Text>
          </View>
        </View>

        {/* Primary CTAs */}
        <View style={styles.buttonStack}>
          {hasUnsynced ? (
            <>
              <TouchableOpacity
                style={styles.proceedWarningBtn}
                onPress={() => handleExecuteZero(true)}
                disabled={isExecuting}
              >
                {isExecuting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.proceedWarningBtnText}>Proceed Anyway</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.cancelBtn, { backgroundColor: colors.surface2 }]}
                onPress={() => navigation.goBack()}
                disabled={isExecuting}
              >
                <Text style={[styles.cancelBtnText, { color: colors.inkSecondary }]}>Cancel</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TouchableOpacity
                style={[styles.zeroConfirmBtn, { backgroundColor: colors.brandPrimary }]}
                onPress={() => handleExecuteZero(false)}
                disabled={isExecuting}
              >
                {isExecuting ? (
                  <ActivityIndicator color={themeMode === 'walnut' ? colors.canvas : '#FFFFFF'} />
                ) : (
                  <Text style={[styles.zeroConfirmBtnText, { color: themeMode === 'walnut' ? colors.canvas : '#FFFFFF' }]}>
                    Confirm & Zero Cycle
                  </Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.cancelBtn, { backgroundColor: colors.surface2 }]}
                onPress={() => navigation.goBack()}
                disabled={isExecuting}
              >
                <Text style={[styles.cancelBtnText, { color: colors.inkSecondary }]}>Cancel</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  darkContainer: {
    flex: 1,
    backgroundColor: '#090D16',
  },
  content: {
    padding: 20,
    justifyContent: 'center',
    minHeight: '100%',
  },
  errorText: {
    color: '#94A3B8',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 20,
  },
  backBtn: {
    backgroundColor: '#1E293B',
    padding: 12,
    borderRadius: theme.radius.md,
    alignSelf: 'center',
  },
  backBtnText: {
    color: '#F8FAFC',
    fontWeight: '600',
  },
  ceremonyCard: {
    backgroundColor: '#111827',
    borderRadius: theme.radius.xl,
    padding: 24,
    borderWidth: 1,
    borderColor: '#1E293B',
    alignItems: 'center',
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(6, 182, 212, 0.15)',
    borderWidth: 2,
    borderColor: '#06B6D4',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  ceremonyIcon: {
    fontSize: 32,
    color: '#06B6D4',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#F8FAFC',
    textAlign: 'center',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    color: '#94A3B8',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  nameInputWrap: {
    width: '100%',
    marginBottom: 16,
  },
  nameInputLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  nameInput: {
    width: '100%',
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: '#F8FAFC',
  },
  summaryBox: {
    width: '100%',
    backgroundColor: '#1E293B',
    borderRadius: theme.radius.md,
    padding: 14,
    marginBottom: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  summaryLabel: {
    fontSize: 13,
    color: '#94A3B8',
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#F8FAFC',
  },
  warningBox: {
    width: '100%',
    backgroundColor: 'rgba(217, 119, 6, 0.15)',
    borderWidth: 1,
    borderColor: '#D97706',
    borderRadius: theme.radius.md,
    padding: 12,
    marginBottom: 16,
  },
  warningTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FBBF24',
    marginBottom: 4,
  },
  warningText: {
    fontSize: 12,
    color: '#FDE68A',
    lineHeight: 16,
    marginBottom: 8,
  },
  syncActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  syncNowBtn: {
    backgroundColor: '#D97706',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.sm,
  },
  syncNowBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  commitmentsList: {
    width: '100%',
    marginBottom: 24,
    gap: 10,
  },
  commitmentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  checkIcon: {
    color: '#06B6D4',
    fontSize: 14,
    fontWeight: 'bold',
    marginRight: 8,
    marginTop: 2,
  },
  commitmentText: {
    flex: 1,
    fontSize: 13,
    color: '#CBD5E1',
    lineHeight: 18,
  },
  buttonStack: {
    width: '100%',
    gap: 10,
  },
  zeroConfirmBtn: {
    height: 52,
    backgroundColor: '#06B6D4',
    borderRadius: theme.radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zeroConfirmBtnText: {
    color: '#090D16',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  proceedWarningBtn: {
    height: 52,
    backgroundColor: '#D97706',
    borderRadius: theme.radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  proceedWarningBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  cancelBtn: {
    height: 48,
    backgroundColor: '#1E293B',
    borderRadius: theme.radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    color: '#94A3B8',
    fontSize: 14,
    fontWeight: '600',
  },
});
