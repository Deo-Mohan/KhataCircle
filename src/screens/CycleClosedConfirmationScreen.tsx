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

type RouteProps = RouteProp<RootStackParamList, 'CycleClosedConfirmation'>;
type NavProp = NativeStackNavigationProp<RootStackParamList, 'CycleClosedConfirmation'>;

export const CycleClosedConfirmationScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProp>();
  const { cycleId } = route.params;
  const { app } = useApp();

  const [cycle, setCycle] = useState<ExpenseCycle | null>(null);

  useEffect(() => {
    async function loadCycle() {
      if (!app) return;
      try {
        const c = await app.db.get<ExpenseCycle>(
          'SELECT * FROM expense_cycles WHERE id = ?',
          [cycleId]
        );
        if (c) setCycle(c);
      } catch (err) {
        console.warn('Failed to load closed cycle:', err);
      }
    }
    void loadCycle();
  }, [app, cycleId]);

  return (
    <View style={styles.container}>
      <View style={styles.contentCard}>
        <View style={styles.stampCircle}>
          <Text style={styles.stampCheck}>✓</Text>
        </View>

        <Text style={styles.title}>Cycle Finalized & Zeroed!</Text>
        <Text style={styles.subTitle}>
          {cycle ? `${cycle.cycleTitle}` : 'The expense cycle'} has been locked and permanently archived.
        </Text>

        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Total Certified Spending</Text>
          <Text style={styles.metricAmount}>
            {formatCurrency(cycle?.totalSpending || 0)}
          </Text>
        </View>

        <View style={styles.banner}>
          <Text style={styles.bannerText}>
            ✨ Fresh Cycle #{cycle ? cycle.cycleNumber + 1 : 2} is now active starting at ₹0.00
          </Text>
        </View>

        <TouchableOpacity
          style={styles.doneBtn}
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

