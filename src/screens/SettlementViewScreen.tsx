/**
 * KhataCircle — Settlement View & UPI Deep Link
 * Screen 22 specification: UPI intent link generator (GPay, PhonePe, Paytm, BHIM)
 * and manual "Mark Settled in Cash" reconciliation.
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Linking,
  AppState,
} from 'react-native';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { formatCurrency } from '../utils/money';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';
import { QrCodeIcon, WhatsAppBubbleIcon } from '../components/svg/LedgerIcons';
import { UpiQrModal } from '../components/UpiQrModal';
import { validateUpiId, buildUpiUri } from '../utils/upi';
import { useApp } from '../context/AppContext';
import { formatPolitePaymentReminder, ReminderTone } from '../utils/whatsappSummary';
import { shareToWhatsAppOrSystem, copyTextWithFallback } from '../utils/clipboard';

type RouteProps = RouteProp<RootStackParamList, 'SettlementView'>;

export const SettlementViewScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation();
  const { app, colors, currencyCode } = useApp();
  const isInrCurrency = currencyCode === 'INR';
  const { amount, payeeName, payeeUpiId } = route.params;
  const [showQr, setShowQr] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const pendingUpiReturnRef = useRef(false);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && pendingUpiReturnRef.current) {
        pendingUpiReturnRef.current = false;
        Alert.alert(
          'Complete UPI Settlement?',
          `Did you complete the ${formatCurrency(amount)} UPI payment to ${payeeName}?`,
          [
            { text: 'Not Yet', style: 'cancel' },
            {
              text: 'Yes, Mark Settled',
              onPress: () => {
                Alert.alert('Settled', 'UPI settlement marked as completed.');
                navigation.goBack();
              },
            },
          ]
        );
      }
    });
    return () => sub.remove();
  }, [amount, payeeName, navigation]);

  const handlePayViaUpi = async () => {
    if (!upiLink) return;
    try {
      pendingUpiReturnRef.current = true;
      await Linking.openURL(upiLink);
    } catch {
      pendingUpiReturnRef.current = false;
      Alert.alert('UPI App Unavailable', 'No UPI app found to handle this link. You can copy the UPI ID or scan the QR code instead.');
    }
  };

  const handleCopyUpi = () => {
    if (!cleanUpi) return;
    void copyTextWithFallback(cleanUpi);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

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
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <OfflineBanner />

      <View style={styles.content}>
        <View style={[styles.card, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.headerLabel, { color: colors.inkTertiary }]}>Direct Settlement</Text>
          <Text style={[styles.amountDisplay, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
            {formatCurrency(amount)}
          </Text>
          <Text style={[styles.payeeLabel, { color: colors.inkSecondary }]}>Paying to: {payeeName}</Text>
          {isInrCurrency && isUpiValid ? (
            <View style={[styles.upiRow, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, borderWidth: 1 }]}>
              <TouchableOpacity
                style={{ flex: 1, marginRight: 8 }}
                onPress={handleCopyUpi}
                activeOpacity={0.7}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={[styles.upiIdLabel, { color: colors.inkPrimary }]}>UPI: {cleanUpi}</Text>
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '700',
                      color: copiedUpi ? colors.assetPrimary : colors.brandPrimary,
                    }}
                  >
                    {copiedUpi ? '✓ Copied' : '📋 Copy'}
                  </Text>
                </View>
                {validation?.pspMetadata && (
                  <Text style={{ fontSize: 11, color: colors.assetPrimary, fontWeight: '600', marginTop: 2 }}>
                    ⚡ {validation.pspMetadata.bankOrAppName}
                  </Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.qrBtn, { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary, borderWidth: 1 }]}
                onPress={() => setShowQr(true)}
                activeOpacity={0.7}
              >
                <QrCodeIcon size={14} color={colors.brandPrimary} />
                <Text style={[styles.qrBtnText, { color: colors.brandPrimary }]}>QR</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={{ backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.borderSubtle, borderRadius: 10, padding: 10, marginVertical: 10 }}>
              <Text style={{ fontSize: 12, color: colors.inkSecondary, textAlign: 'center' }}>
                ℹ️ {payeeName} has not configured a UPI ID. Settle directly with cash or outside the app.
              </Text>
            </View>
          )}

          {/* Primary Pay via UPI App CTA */}
          {isInrCurrency && isUpiValid && upiLink ? (
            <TouchableOpacity
              style={[styles.cashBtn, { backgroundColor: colors.brandPrimary, marginTop: 14 }]}
              onPress={handlePayViaUpi}
              activeOpacity={0.85}
            >
              <Text style={[styles.cashBtnText, { color: '#FFFFFF' }]}>
                ⚡ Pay {formatCurrency(amount)} via UPI App
              </Text>
            </TouchableOpacity>
          ) : null}

          {/* Mark Settled in Cash */}
          <TouchableOpacity
            style={[styles.cashBtn, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, borderWidth: 1, marginTop: isUpiValid ? 10 : 20 }]}
            onPress={handleMarkCashSettled}
            activeOpacity={0.8}
          >
            <Text style={[styles.cashBtnText, { color: colors.inkPrimary }]}>Mark Settled in Cash / External</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.cashBtn,
              {
                marginTop: 10,
                flexDirection: 'row',
                gap: 8,
                backgroundColor: colors.surface2,
                borderColor: colors.borderSubtle,
              },
            ]}
            onPress={async () => {
              let tone: ReminderTone = 'polite';
              let includeUpi = true;
              if (app) {
                const [tonePref, upiPref] = await Promise.all([
                  app.secureStorage.get('kc_pref_reminder_tone'),
                  app.secureStorage.get('kc_pref_include_upi_in_reminders'),
                ]);
                if (tonePref === 'polite' || tonePref === 'short' || tonePref === 'formal') {
                  tone = tonePref;
                }
                if (upiPref !== null) {
                  includeUpi = upiPref === 'true';
                }
              }
              const msg = formatPolitePaymentReminder({
                recipientName: payeeName,
                amountRupees: amount,
                upiId: includeUpi && isUpiValid ? cleanUpi : undefined,
                upiLink: includeUpi ? upiLink || undefined : undefined,
                tone,
                includeUpi,
              });
              void shareToWhatsAppOrSystem(msg, 'KhataCircle Settlement Reminder');
            }}
            activeOpacity={0.8}
          >
            <WhatsAppBubbleIcon size={16} color={colors.brandPrimary} />
            <Text style={[styles.cashBtnText, { color: colors.brandPrimary }]}>
              WhatsApp
            </Text>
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
    marginTop: 10,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    width: '100%',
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
    borderTopLeftRadius: 14,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 14,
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
    borderTopLeftRadius: 14,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cashBtnText: {
    color: theme.colors.light.inkSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
});
