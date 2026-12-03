/**
 * KhataCircle — Circle Join Preview Screen
 * Displays safe non-financial metadata (Circle name, creator name, member count).
 * No transaction records or debt matrices are exposed before joining.
 * Submits join request or joins instantly if open join is enabled.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { theme } from '../utils/theme';

type RouteProps = RouteProp<RootStackParamList, 'CircleJoinPreview'>;
type NavProps = NativeStackNavigationProp<RootStackParamList>;

export const CircleJoinPreviewScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProps>();
  const { circleId, circleTitle, creatorName, memberCount, requiresApproval } = route.params;
  const { app, profile, colors } = useApp();

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const handleJoin = async () => {
    if (!app || !profile) return;
    setIsSubmitting(true);
    try {
      const res = await app.groupRepo.requestToJoinCircle(circleId, {
        userId: profile.id,
        displayName: profile.displayName || 'Khata User',
        shortId: profile.shortId || 'KC-USER',
      });

      if (res.status === 'accepted') {
        Alert.alert(
          'Welcome to the Circle!',
          `You are now a member of ${circleTitle}.`,
          [
            {
              text: 'Go to Circle',
              onPress: () => {
                navigation.replace('GroupWorkspace', { groupId: circleId });
              },
            },
          ]
        );
      } else {
        Alert.alert(
          'Request Submitted',
          `Your request to join ${circleTitle} has been sent to the Circle owner for approval.`,
          [
            {
              text: 'OK',
              onPress: () => {
                navigation.navigate('MainTabs', { screen: 'Circles' });
              },
            },
          ]
        );
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to join Circle';
      Alert.alert('Error', message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <View style={[styles.card, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <View style={[styles.badge, { backgroundColor: colors.brandTint }]}>
          <Text style={[styles.badgeText, { color: colors.brandPrimary }]}>CIRCLE PREVIEW</Text>
        </View>

        <Text style={[styles.title, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
          {circleTitle}
        </Text>

        <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

        <View style={styles.metaRow}>
          <Text style={[styles.metaLabel, { color: colors.inkTertiary }]}>Created by</Text>
          <Text style={[styles.metaValue, { color: colors.inkPrimary }]}>{creatorName || 'Circle Owner'}</Text>
        </View>

        <View style={styles.metaRow}>
          <Text style={[styles.metaLabel, { color: colors.inkTertiary }]}>Members</Text>
          <Text style={[styles.metaValue, { color: colors.inkPrimary }]}>
            {memberCount} {memberCount === 1 ? 'member' : 'members'}
          </Text>
        </View>

        <View style={styles.metaRow}>
          <Text style={[styles.metaLabel, { color: colors.inkTertiary }]}>Join Mode</Text>
          <Text style={[styles.metaValue, { color: colors.inkPrimary }]}>
            {requiresApproval ? 'Requires Owner Approval' : 'Instant Open Join'}
          </Text>
        </View>

        <View style={styles.privacyNotice}>
          <Text style={styles.privacyNoticeText}>
            KhataCircle protects group privacy. Transaction history and settlement balances become visible only after membership is approved.
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={[styles.btn, styles.btnPrimary, isSubmitting && styles.btnDisabled]}
        onPress={handleJoin}
        disabled={isSubmitting}
        activeOpacity={0.8}
      >
        {isSubmitting ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.btnPrimaryText}>
            {requiresApproval ? 'Request to Join' : 'Join Circle'}
          </Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.cancelBtn}
        onPress={() => navigation.goBack()}
        disabled={isSubmitting}
      >
        <Text style={styles.cancelBtnText}>Cancel</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    padding: 20,
    justifyContent: 'center',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
    marginBottom: 24,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 12,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.light.brandPrimary,
    letterSpacing: 0.8,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 18,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  metaLabel: {
    fontSize: 14,
    color: '#64748B',
  },
  metaValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  privacyNotice: {
    marginTop: 14,
    backgroundColor: '#F8FAFC',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  privacyNoticeText: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 18,
  },
  btn: {
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  btnPrimary: {
    backgroundColor: theme.colors.light.brandPrimary,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  btnPrimaryText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  cancelBtn: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  cancelBtnText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '600',
  },
});
