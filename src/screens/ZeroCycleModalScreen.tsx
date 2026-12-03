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
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { ZeroCyclePreview } from '../services/ZeroCycleEngine';
import { formatCurrency } from '../utils/money';
import { theme } from '../utils/theme';

type RouteProps = RouteProp<RootStackParamList, 'ZeroCycleModal'>;
type NavProp = NativeStackNavigationProp<RootStackParamList, 'ZeroCycleModal'>;

export const ZeroCycleModalScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProp>();
  const { groupId } = route.params;
  const { app, profile, syncNow } = useApp();

  const [preview, setPreview] = useState<ZeroCyclePreview | null>(null);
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
      <View style={styles.darkContainer}>
        <ActivityIndicator size="large" color={theme.colors.light.zeroRadiant} />
      </View>
    );
  }

  if (!preview) {
    return (
      <View style={styles.darkContainer}>
        <Text style={styles.errorText}>Unable to load active cycle information.</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const hasUnsynced = preview.hasUnsyncedChanges;

  return (
    <ScrollView style={styles.darkContainer} contentContainerStyle={styles.content}>
      {/* Obsidian Ceremony Card */}
      <View style={styles.ceremonyCard}>
        <View style={styles.iconCircle}>
          <Text style={styles.ceremonyIcon}>⟳</Text>
        </View>

        <Text style={[styles.title, { fontFamily: theme.typography.fonts.headingBold }]}>
          Close & Zero This Cycle?
        </Text>
        <Text style={styles.subtitle}>
          This will finalize {preview.currentCycle.cycleTitle} and initialize a fresh slate starting at ₹0.00.
        </Text>

        {/* Financial Summary */}
        <View style={styles.summaryBox}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Total Cycle Spending</Text>
            <Text style={styles.summaryValue}>
              {formatCurrency(preview.balances.totalSpendingRupees)}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Pending Debts to Settle</Text>
            <Text style={styles.summaryValue}>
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
            <Text style={styles.checkIcon}>✓</Text>
            <Text style={styles.commitmentText}>
              All balances permanently archived in certified ledger history
            </Text>
          </View>
          <View style={styles.commitmentRow}>
            <Text style={styles.checkIcon}>✓</Text>
            <Text style={styles.commitmentText}>
              Cycle #{preview.currentCycle.cycleNumber + 1} starts fresh at ₹0.00
            </Text>
          </View>
          <View style={styles.commitmentRow}>
            <Text style={styles.checkIcon}>✓</Text>
            <Text style={styles.commitmentText}>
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
                style={styles.cancelBtn}
                onPress={() => navigation.goBack()}
                disabled={isExecuting}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TouchableOpacity
                style={styles.zeroConfirmBtn}
                onPress={() => handleExecuteZero(false)}
                disabled={isExecuting}
              >
                {isExecuting ? (
                  <ActivityIndicator color="#090D16" />
                ) : (
                  <Text style={styles.zeroConfirmBtnText}>Confirm & Zero Cycle</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => navigation.goBack()}
                disabled={isExecuting}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </ScrollView>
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
