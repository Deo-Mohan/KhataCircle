/**
 * KhataCircle — Settlement View & UPI Deep Link
 * Screen 22 specification: UPI intent link generator (GPay, PhonePe, Paytm, BHIM)
 * and manual "Mark Settled in Cash" reconciliation.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Linking,
} from 'react-native';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { formatCurrency } from '../utils/money';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';
import { QrCodeIcon } from '../components/svg/LedgerIcons';
import { UpiQrModal } from '../components/UpiQrModal';
import { validateUpiId, buildUpiUri } from '../utils/upi';

type RouteProps = RouteProp<RootStackParamList, 'SettlementView'>;

export const SettlementViewScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation();
  const { amount, payeeName, payeeUpiId } = route.params;
  const [showQr, setShowQr] = useState(false);

  // Validate UPI ID strictly without fake fallbacks
  const validation = payeeUpiId ? validateUpiId(payeeUpiId) : null;
  const isUpiValid = validation?.isValid === true;
  const cleanUpi = validation?.sanitizedUpiId || '';

  const { uri: upiLink } = isUpiValid
    ? buildUpiUri({
        upiId: cleanUpi,
        payeeName,
        amount,
        note: `KhataCircle Settlement to ${payeeName}`,
      })
    : { uri: null };

  const handlePayViaUPI = async () => {
    if (!upiLink) {
      Alert.alert(
        'UPI Payment Intent',
        `No valid UPI ID configured for ${payeeName}. You can mark it settled in cash instead.`
      );
      return;
    }
    try {
      const supported = await Linking.canOpenURL(upiLink);
      if (supported) {
        await Linking.openURL(upiLink);
      } else {
        Alert.alert(
          'UPI App Not Found',
          `Could not open UPI apps automatically on this device.\n\nURI: ${upiLink}`
        );
      }
    } catch {
      Alert.alert(
        'UPI Payment Intent',
        `Generated UPI Link:\n${upiLink}\n\nYou can pay via Google Pay, PhonePe, or Paytm.`
      );
    }
  };

  const handleMarkCashSettled = () => {
    Alert.alert(
      'Confirm Cash Settlement',
      `Confirm that ₹${amount.toFixed(2)} was handed over or settled outside the app?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm Settled',
          onPress: () => {
            Alert.alert('Settled', 'Settlement marked as completed.');
            navigation.goBack();
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <OfflineBanner />

      <View style={styles.content}>
        <View style={styles.card}>
          <Text style={styles.headerLabel}>Direct Settlement</Text>
          <Text style={styles.amountDisplay}>{formatCurrency(amount)}</Text>
          <Text style={styles.payeeLabel}>Paying to: {payeeName}</Text>
          {isUpiValid ? (
            <View style={styles.upiRow}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={styles.upiIdLabel}>UPI: {cleanUpi}</Text>
                {validation?.pspMetadata && (
                  <Text style={{ fontSize: 11, color: '#059669', fontWeight: '600' }}>
                    ⚡ {validation.pspMetadata.bankOrAppName}
                  </Text>
                )}
              </View>
              <TouchableOpacity
                style={styles.qrBtn}
                onPress={() => setShowQr(true)}
                activeOpacity={0.7}
              >
                <QrCodeIcon size={14} color="#4F46E5" />
                <Text style={styles.qrBtnText}>Show QR</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={{ backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, padding: 10, marginVertical: 10 }}>
              <Text style={{ fontSize: 12, color: '#64748B', textAlign: 'center' }}>
                ℹ️ {payeeName} has not configured a UPI ID. Settle directly with cash or outside the app.
              </Text>
            </View>
          )}

          {/* UPI Intent Button */}
          {isUpiValid ? (
            <TouchableOpacity
              style={styles.upiBtn}
              onPress={handlePayViaUPI}
              activeOpacity={0.8}
            >
              <Text style={styles.upiBtnText}>Pay via UPI (GPay / PhonePe / Paytm)</Text>
            </TouchableOpacity>
          ) : null}

          <View style={styles.dividerRow}>
            <View style={styles.line} />
            <Text style={styles.orText}>OR</Text>
            <View style={styles.line} />
          </View>

          {/* Mark Settled in Cash */}
          <TouchableOpacity
            style={styles.cashBtn}
            onPress={handleMarkCashSettled}
            activeOpacity={0.8}
          >
            <Text style={styles.cashBtnText}>Mark Settled in Cash / External</Text>
          </TouchableOpacity>
        </View>
      </View>

      <UpiQrModal
        visible={showQr}
        onClose={() => setShowQr(false)}
        upiId={payeeUpiId || ''}
        name={payeeName}
        amount={amount}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.light.canvas,
  },
  content: {
    padding: 20,
    justifyContent: 'center',
    flex: 1,
  },
  card: {
    backgroundColor: theme.colors.light.surface1,
    borderRadius: theme.radius.xl,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
  },
  headerLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.light.inkTertiary,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  amountDisplay: {
    fontSize: 36,
    fontWeight: '800',
    color: theme.colors.light.inkPrimary,
    marginVertical: 12,
  },
  payeeLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.light.inkSecondary,
  },
  upiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  upiIdLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#475569',
  },
  qrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 4,
  },
  qrBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4F46E5',
  },
  upiBtn: {
    width: '100%',
    height: theme.spacing.ctaHeight,
    backgroundColor: theme.colors.light.assetPrimary,
    borderRadius: theme.radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
  },
  upiBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginVertical: 16,
  },
  line: {
    flex: 1,
    height: 1,
    backgroundColor: theme.colors.light.borderSubtle,
  },
  orText: {
    marginHorizontal: 12,
    fontSize: 12,
    color: theme.colors.light.inkTertiary,
    fontWeight: '700',
  },
  cashBtn: {
    width: '100%',
    height: 48,
    backgroundColor: theme.colors.light.surface2,
    borderRadius: theme.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cashBtnText: {
    color: theme.colors.light.inkSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
});
