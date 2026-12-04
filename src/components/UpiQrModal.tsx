/**
 * KhataCircle — UPI QR Code Modal
 * Renders an official UPI-compliant payment QR code for standard Indian UPI apps
 * (Google Pay, PhonePe, Paytm, BHIM, CRED, Navi, etc.)
 */

import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Share,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { QrCodeIcon } from './svg/LedgerIcons';
import { validateUpiId, buildUpiUri } from '../utils/upi';
import { runWithoutAutoLock } from '../utils/appLockGuard';
import { BlurredModalBackdrop } from './BlurredModalBackdrop';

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
  const [copied, setCopied] = useState(false);

  if (!upiId) return null;

  const validation = validateUpiId(upiId);
  const cleanUpi = validation.sanitizedUpiId;
  const cleanName = (name || 'KhataCircle User').trim();
  const pspMetadata = validation.pspMetadata;

  const { uri: upiUri } = validation.isValid
    ? buildUpiUri({
        upiId: cleanUpi,
        payeeName: cleanName,
        amount,
      })
    : { uri: null };

  const handleShare = async () => {
    try {
      await runWithoutAutoLock(() =>
        Share.share({
          message: `Pay to ${cleanName} via UPI: ${cleanUpi}\nLink: ${upiUri}`,
        })
      );
    } catch {
      // Ignored
    }
  };

  const handleCopy = () => {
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
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.headerTitleRow}>
              <QrCodeIcon size={22} color="#4F46E5" />
              <Text style={styles.headerTitle}>UPI Payment QR</Text>
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Payee Info */}
          <View style={styles.payeeInfo}>
            <Text style={styles.payeeName} numberOfLines={1}>
              {cleanName}
            </Text>
            {validation.isValid ? (
              <TouchableOpacity
                style={styles.upiPill}
                onPress={handleCopy}
                activeOpacity={0.7}
              >
                <Text style={styles.upiPillText}>{cleanUpi}</Text>
                <Text style={styles.copyBadge}>{copied ? '✓ Copied' : '📋'}</Text>
              </TouchableOpacity>
            ) : null}

            {pspMetadata && (
              <View style={styles.pspBadge}>
                <Text style={styles.pspBadgeText}>⚡ {pspMetadata.bankOrAppName}</Text>
              </View>
            )}
          </View>

          {/* Amount Badge (Optional) */}
          {amount && amount > 0 && validation.isValid ? (
            <View style={styles.amountBadge}>
              <Text style={styles.amountLabel}>Requested Amount</Text>
              <Text style={styles.amountValue}>₹{amount.toFixed(2)}</Text>
            </View>
          ) : null}

          {/* The QR Code Container */}
          <View style={styles.qrWrapper}>
            {validation.isValid && upiUri ? (
              <QRCode
                value={upiUri}
                size={200}
                color="#0F172A"
                backgroundColor="#FFFFFF"
                quietZone={10}
              />
            ) : (
              <View style={{ padding: 20, alignItems: 'center' }}>
                <Text style={{ fontSize: 32, marginBottom: 8 }}>⚠️</Text>
                <Text style={{ fontSize: 16, fontWeight: '700', color: '#B91C1C', marginBottom: 4 }}>
                  Invalid UPI ID
                </Text>
                <Text style={{ fontSize: 13, color: '#64748B', textAlign: 'center' }}>
                  {validation.error || 'Please configure a valid UPI ID (e.g. name@okhdfcbank).'}
                </Text>
              </View>
            )}
          </View>

          {/* Supported Apps Reassurance */}
          <Text style={styles.supportedAppsTitle}>
            Scan with any UPI app to pay directly
          </Text>
          <View style={styles.appsRow}>
            <View style={styles.appChip}>
              <Text style={styles.appChipText}>GPay</Text>
            </View>
            <View style={styles.appChip}>
              <Text style={styles.appChipText}>PhonePe</Text>
            </View>
            <View style={styles.appChip}>
              <Text style={styles.appChipText}>Paytm</Text>
            </View>
            <View style={styles.appChip}>
              <Text style={styles.appChipText}>BHIM</Text>
            </View>
            <View style={styles.appChip}>
              <Text style={styles.appChipText}>CRED</Text>
            </View>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.shareBtn}
              onPress={handleShare}
              activeOpacity={0.8}
            >
              <Text style={styles.shareBtnText}>Share Details</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.doneBtn}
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
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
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
    borderRadius: 12,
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
