/**
 * KhataCircle — UPI QR Code Modal
 * Renders an official UPI-compliant payment QR code for standard Indian UPI apps
 * (Google Pay, PhonePe, Paytm, BHIM, CRED, Navi, etc.)
 */

import React, { useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Share,
  Platform,
  NativeModules,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import ViewShot from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { QrCodeIcon } from './svg/LedgerIcons';
import { PaymentAppIcon, PaymentAppId } from './PaymentAppSelector';
import { validateUpiId, buildUpiUri } from '../utils/upi';
import { runWithoutAutoLock } from '../utils/appLockGuard';
import { copyTextWithFallback } from '../utils/clipboard';
import { useApp } from '../context/AppContext';
import { BlurredModalBackdrop } from './BlurredModalBackdrop';
import { PastelBackdrop } from './PastelBackdrop';

interface UpiQrModalProps {
  visible: boolean;
  onClose: () => void;
  upiId: string;
  name?: string;
  amount?: number;
}

export const UpiQrModal: React.FC<UpiQrModalProps> = ({
  visible,
  onClose,
  upiId,
  name = 'KhataCircle User',
  amount,
}) => {
  const { colors, isDarkMode, themeMode } = useApp();
  const [copied, setCopied] = useState(false);
  const [isSharingImage, setIsSharingImage] = useState(false);
  const qrShotRef = useRef<React.ComponentRef<typeof ViewShot> | null>(null);

  if (!upiId) return null;

  const validation = validateUpiId(upiId);
  const cleanUpi = validation.sanitizedUpiId;
  const cleanName = (name || 'KhataCircle User').trim();
  const pspMetadata = validation.pspMetadata;

  const matchedAppId: PaymentAppId | null = (() => {
    const label = (pspMetadata?.bankOrAppName || '').toLowerCase();
    if (label.includes('google pay') || label.includes('gpay')) return 'gpay';
    if (label.includes('phonepe')) return 'phonepe';
    if (label.includes('paytm')) return 'paytm';
    if (label.includes('bhim')) return 'bhim';
    if (label.includes('cred')) return 'cred';
    if (label.includes('amazon')) return 'amazonpay';
    return null;
  })();

  const { uri: upiUri } = validation.isValid
    ? buildUpiUri({
        upiId: cleanUpi,
        payeeName: cleanName,
        amount,
      })
    : { uri: null };

  const handleShare = async () => {
    const shareText = amount && amount > 0
      ? `Pay ₹${amount.toFixed(2)} to ${cleanName} via UPI: ${cleanUpi}\nLink: ${upiUri}`
      : `Pay to ${cleanName} via UPI: ${cleanUpi}\nLink: ${upiUri}`;

    if (Platform.OS !== 'web' && validation.isValid && qrShotRef.current?.capture) {
      setIsSharingImage(true);
      try {
        const uri = await qrShotRef.current.capture();
        if (uri) {
          if (NativeModules.RNShare) {
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            const RNShare = require('react-native-share').default;
            await runWithoutAutoLock(() =>
              RNShare.open({
                title: `Pay ${cleanName}`,
                message: shareText,
                url: uri,
                type: 'image/png',
              })
            );
            return;
          }
          if (Platform.OS === 'ios') {
            await runWithoutAutoLock(() =>
              Share.share({
                message: shareText,
                url: uri,
              })
            );
            return;
          }
          const canShare = await Sharing.isAvailableAsync();
          if (canShare) {
            await runWithoutAutoLock(() =>
              Sharing.shareAsync(uri, {
                mimeType: 'image/png',
                dialogTitle: `Share ${cleanName}'s UPI QR`,
              })
            );
            return;
          }
        }
      } catch {
        // User cancelled or share failed; do not open a second fallback dialog if native share was shown
        return;
      } finally {
        setIsSharingImage(false);
      }
    }

    try {
      await runWithoutAutoLock(() =>
        Share.share({
          message: shareText,
        })
      );
    } catch {
      // Ignored
    }
  };

  const handleCopy = () => {
    void copyTextWithFallback(cleanUpi);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={[styles.backdrop, { backgroundColor: 'transparent' }]}>
        <BlurredModalBackdrop />
        <View
          style={[
            styles.modalCard,
            {
              backgroundColor: colors.surface1,
              borderColor: themeMode === 'pastel' ? '#A5B4FC' : colors.borderSubtle,
              borderWidth: 1,
              overflow: 'hidden',
            },
          ]}
        >
          <PastelBackdrop />
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.headerTitleRow}>
              <QrCodeIcon size={22} color={colors.brandPrimary} />
              <Text style={[styles.headerTitle, { color: colors.inkPrimary }]}>UPI Payment QR</Text>
            </View>
            <TouchableOpacity
              style={[styles.closeBtn, { backgroundColor: colors.surface2 }]}
              onPress={onClose}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={[styles.closeBtnText, { color: colors.inkSecondary }]}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Capturable QR Card (Payee + UPI + Amount + QR + Supported Apps) */}
          <ViewShot
            ref={qrShotRef}
            options={{ format: 'png', quality: 1.0 }}
            style={{
              width: '100%',
              alignItems: 'center',
              backgroundColor: colors.surface1,
              paddingVertical: 6,
              paddingHorizontal: 4,
              borderRadius: 16,
            }}
          >
            {/* Payee Info */}
            <View style={styles.payeeInfo}>
              <Text style={[styles.payeeName, { color: colors.inkPrimary }]} numberOfLines={1}>
                {cleanName}
              </Text>
              {validation.isValid ? (
                <TouchableOpacity
                  style={[styles.upiPill, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}
                  onPress={handleCopy}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.upiPillText, { color: colors.brandPrimary }]}>{cleanUpi}</Text>
                  <Text style={[styles.copyBadge, { color: colors.inkTertiary }]}>{copied ? '✓ Copied' : '📋'}</Text>
                </TouchableOpacity>
              ) : null}

              {pspMetadata && (
                <View style={[styles.pspBadge, { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary, flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                  {matchedAppId ? <PaymentAppIcon id={matchedAppId} size={14} /> : null}
                  <Text style={[styles.pspBadgeText, { color: colors.brandPrimary }]}>
                    {matchedAppId ? pspMetadata.bankOrAppName : `⚡ ${pspMetadata.bankOrAppName}`}
                  </Text>
                </View>
              )}
            </View>

            {/* Amount Badge */}
            {amount && amount > 0 && validation.isValid ? (
              <View style={[styles.amountBadge, { backgroundColor: colors.assetBg, borderColor: colors.assetPrimary }]}>
                <Text style={[styles.amountLabel, { color: isDarkMode ? colors.assetPrimary : colors.assetDark }]}>
                  Requested Amount
                </Text>
                <Text style={[styles.amountValue, { color: isDarkMode ? colors.assetPrimary : colors.assetDark }]}>
                  ₹{amount.toFixed(2)}
                </Text>
              </View>
            ) : null}

            {/* The QR Code Container (white inner quietZone for reliable camera scanning) */}
            <View style={[styles.qrWrapper, { borderColor: colors.borderSubtle }]}>
              {validation.isValid && upiUri ? (
                <View style={{ position: 'relative', alignItems: 'center', justifyContent: 'center' }}>
                  <QRCode
                    value={upiUri}
                    size={200}
                    ecl="H"
                    enableLinearGradient
                    linearGradient={['#0F172A', '#312E81']}
                    backgroundColor="#FFFFFF"
                    quietZone={10}
                  />
                  <View style={styles.qrCenterBadge}>
                    <Text style={styles.qrCenterBadgeText}>₹</Text>
                  </View>
                </View>
              ) : (
                <View style={{ padding: 20, alignItems: 'center' }}>
                  <Text style={{ fontSize: 32, marginBottom: 8 }}>⚠️</Text>
                  <Text style={{ fontSize: 16, fontWeight: '700', color: colors.liabilityPrimary, marginBottom: 4 }}>
                    Invalid UPI ID
                  </Text>
                  <Text style={{ fontSize: 13, color: colors.inkSecondary, textAlign: 'center' }}>
                    {validation.error || 'Please configure a valid UPI ID (e.g. name@okhdfcbank).'}
                  </Text>
                </View>
              )}
            </View>

            {/* Supported Apps Reassurance */}
            <Text style={[styles.supportedAppsTitle, { color: colors.inkTertiary }]}>
              Scan with any UPI app to pay directly
            </Text>
            <View style={styles.appsRow}>
              {(['gpay', 'phonepe', 'paytm', 'bhim', 'cred'] as PaymentAppId[]).map((appId) => (
                <View
                  key={appId}
                  style={[styles.appChip, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, borderWidth: 1 }]}
                >
                  <PaymentAppIcon id={appId} size={18} />
                </View>
              ))}
            </View>
          </ViewShot>

          {/* Action Buttons (asymmetric diagonal geometry) */}
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[styles.shareBtn, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}
              onPress={handleShare}
              disabled={isSharingImage}
              activeOpacity={0.8}
            >
              <Text style={[styles.shareBtnText, { color: colors.inkPrimary }]}>
                {isSharingImage ? 'Preparing...' : Platform.OS !== 'web' && validation.isValid ? 'Share QR Card' : 'Share Details'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.doneBtn, { backgroundColor: colors.brandPrimary }]}
              onPress={onClose}
              activeOpacity={0.8}
            >
              <Text style={styles.doneBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 10,
  },
  headerRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '800',
  },
  payeeInfo: {
    alignItems: 'center',
    marginBottom: 12,
  },
  payeeName: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
  },
  upiPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    gap: 6,
  },
  upiPillText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#4F46E5',
  },
  copyBadge: {
    fontSize: 11,
    color: '#64748B',
  },
  pspBadge: {
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 3,
    backgroundColor: '#EEF2FF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  pspBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#4F46E5',
  },
  amountBadge: {
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginBottom: 12,
  },
  amountLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#059669',
    letterSpacing: 0.4,
  },
  amountValue: {
    fontSize: 18,
    fontWeight: '900',
    color: '#065F46',
  },
  qrWrapper: {
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
    marginBottom: 14,
  },
  qrCenterBadge: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#4F46E5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrCenterBadgeText: {
    fontSize: 17,
    fontWeight: '900',
    color: '#4F46E5',
  },
  supportedAppsTitle: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
    marginBottom: 8,
    textAlign: 'center',
  },
  appsRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 16,
  },
  appChip: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  appChipText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#475569',
  },
  actionsRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
  },
  shareBtn: {
    flex: 1,
    height: 44,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  doneBtn: {
    flex: 1,
    height: 44,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 14,
    backgroundColor: '#4F46E5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
