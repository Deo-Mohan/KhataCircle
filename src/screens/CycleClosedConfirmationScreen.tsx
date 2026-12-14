/**
 * KhataCircle — Cycle Closed Success Confirmation
 * Screen 24 specification: Celebratory circle stamp, audit metrics,
 * and seamless transition to the new active cycle or home dashboard.
 */

import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { ExpenseCycle } from '../types/index';
import { formatCurrency } from '../utils/money';
import { theme } from '../utils/theme';
import { HandDrawnUnderline } from '../components/svg/HandDrawnUnderline';
import { Coin3D } from '../components/Coin3D';
import { formatCycleClosedWhatsAppSummary } from '../utils/whatsappSummary';
import { copyTextWithFallback, shareToWhatsAppOrSystem } from '../utils/clipboard';
import { CopyClipboardIcon, WhatsAppBubbleIcon } from '../components/svg/LedgerIcons';

type RouteProps = RouteProp<RootStackParamList, 'CycleClosedConfirmation'>;
type NavProp = NativeStackNavigationProp<RootStackParamList, 'CycleClosedConfirmation'>;

export const CycleClosedConfirmationScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProp>();
  const { cycleId } = route.params;
  const { app, colors } = useApp();

  const [cycle, setCycle] = useState<ExpenseCycle | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const buildSummary = () =>
    formatCycleClosedWhatsAppSummary({
      cycleTitle: cycle?.cycleTitle || 'Closed Cycle',
      cycleNumber: cycle?.cycleNumber || 1,
      totalSpending: cycle?.totalSpending || 0,
    });

  const handleCopySummary = async () => {
    const result = await copyTextWithFallback(buildSummary());
    if (result === 'copied') {
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2200);
    }
  };

  const handleShareSummary = async () => {
    await shareToWhatsAppOrSystem(buildSummary(), 'KhataCircle Cycle Summary');
  };

  useEffect(() => {
    async function loadCycle() {
      if (!app) return;
      try {
        const row = await app.db.get<{
          id: string;
          group_id: string;
          cycle_number: number;
          cycle_title: string;
          start_date: string;
          end_date?: string;
          status: ExpenseCycle['status'];
          total_spending: number;
          created_at: string;
          updated_at: string;
        }>('SELECT * FROM expense_cycles WHERE id = ?', [cycleId]);
        if (row) {
          setCycle({
            id: row.id,
            groupId: row.group_id,
            cycleNumber: Number(row.cycle_number) || 1,
            cycleTitle: row.cycle_title || 'Closed Cycle',
            startDate: row.start_date,
            status: row.status,
            totalSpending: Number(row.total_spending) || 0,
            syncStatus: 'synced',
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          });
        }
      } catch (err) {
        console.warn('Failed to load closed cycle:', err);
      }
    }
    void loadCycle();
  }, [app, cycleId]);

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <View style={[styles.contentCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <Coin3D size={84} style={{ marginBottom: 16 }} />

        <Text style={[styles.title, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
          Cycle Finalized & Zeroed!
        </Text>
        <HandDrawnUnderline width={180} height={9} style={{ marginTop: 2, marginBottom: 8 }} />
        <Text style={[styles.subTitle, { color: colors.inkSecondary }]}>
          {cycle ? `${cycle.cycleTitle}` : 'The expense cycle'} has been locked and permanently archived.
        </Text>

        <View style={[styles.metricCard, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.metricLabel, { color: colors.inkTertiary }]}>Total Certified Spending</Text>
          <Text style={[styles.metricAmount, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
            {formatCurrency(cycle?.totalSpending || 0)}
          </Text>
        </View>

        <View style={[styles.banner, { backgroundColor: colors.brandTint }]}>
          <Text style={[styles.bannerText, { color: colors.brandPrimary }]}>
            ✨ Fresh Cycle #{cycle ? cycle.cycleNumber + 1 : 2} is now active starting at ₹0.00
          </Text>
        </View>

        <View style={styles.shareRow}>
          <TouchableOpacity
            style={[
              styles.shareBtn,
              {
                backgroundColor: copiedSummary ? colors.assetBg : colors.surface2,
                borderColor: copiedSummary ? colors.assetPrimary : colors.borderSubtle,
              },
            ]}
            onPress={handleCopySummary}
            activeOpacity={0.75}
          >
            <CopyClipboardIcon
              size={15}
              color={copiedSummary ? colors.assetPrimary : colors.inkPrimary}
            />
            <Text
              style={[
                styles.shareBtnText,
                { color: copiedSummary ? colors.assetPrimary : colors.inkPrimary },
              ]}
              numberOfLines={1}
            >
              {copiedSummary ? 'Copied' : 'Copy'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.shareBtn,
              { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
            ]}
            onPress={handleShareSummary}
            activeOpacity={0.75}
          >
            <WhatsAppBubbleIcon size={15} color={colors.brandPrimary} />
            <Text style={[styles.shareBtnText, { color: colors.brandPrimary }]} numberOfLines={1}>
              WhatsApp
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[styles.doneBtn, { backgroundColor: colors.brandPrimary }]}
          onPress={() => navigation.navigate('MainTabs', { screen: 'Circles' })}
          activeOpacity={0.8}
        >
          <Text style={styles.doneBtnText}>Back to Circles</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.light.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  contentCard: {
    width: '100%',
    backgroundColor: theme.colors.light.surface1,
    borderRadius: theme.radius.xl,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
  },
  stampCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: theme.colors.light.assetBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 2,
    borderColor: theme.colors.light.assetPrimary,
  },
  stampCheck: {
    color: theme.colors.light.assetPrimary,
    fontSize: 36,
    fontWeight: 'bold',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: theme.colors.light.inkPrimary,
    textAlign: 'center',
    marginBottom: 6,
  },
  subTitle: {
    fontSize: 13,
    color: theme.colors.light.inkSecondary,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 18,
  },
  metricCard: {
    width: '100%',
    backgroundColor: theme.colors.light.surface2,
    borderRadius: theme.radius.md,
    padding: 16,
    alignItems: 'center',
    marginBottom: 16,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.light.inkTertiary,
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  metricAmount: {
    fontSize: 24,
    fontWeight: '800',
    color: theme.colors.light.inkPrimary,
  },
  banner: {
    backgroundColor: theme.colors.light.brandTint,
    borderRadius: theme.radius.md,
    padding: 12,
    width: '100%',
    marginBottom: 24,
  },
  bannerText: {
    fontSize: 13,
    color: theme.colors.light.brandPrimary,
    fontWeight: '600',
    textAlign: 'center',
  },
  shareRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginBottom: 14,
  },
  shareBtn: {
    flex: 1,
    height: 40,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  doneBtn: {
    width: '100%',
    height: theme.spacing.ctaHeight,
    backgroundColor: theme.colors.light.brandPrimary,
    borderRadius: theme.radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});

