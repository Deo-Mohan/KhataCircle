/**
 * KhataCircle — Secure Deletion Confirmation Modal
 * Requires PIN verification if App Lock is enabled in the app.
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useApp } from '../context/AppContext';
import { BlurredModalBackdrop } from './BlurredModalBackdrop';

interface ConfirmDeleteWithPinModalProps {
  visible: boolean;
  itemType: 'customer' | 'group';
  itemTitle: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

export const ConfirmDeleteWithPinModal: React.FC<ConfirmDeleteWithPinModalProps> = ({
  visible,
  itemType,
  itemTitle,
  onConfirm,
  onClose,
}) => {
  const { app, colors } = useApp();
  const [isPinRequired, setIsPinRequired] = useState(false);
  const [enteredPin, setEnteredPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [isCheckingLock, setIsCheckingLock] = useState(true);

  useEffect(() => {
    if (!visible) {
      setEnteredPin('');
      setPinError('');
      setIsDeleting(false);
      return;
    }

    async function checkLock() {
      setIsCheckingLock(true);
      if (app && app.appLock) {
        try {
          const enabled = await app.appLock.isAppLockEnabled();
          setIsPinRequired(enabled);
        } catch {
          setIsPinRequired(false);
        }
      } else {
        setIsPinRequired(false);
      }
      setIsCheckingLock(false);
    }
    void checkLock();
  }, [visible, app]);

  const handleConfirm = async () => {
    setPinError('');

    if (isPinRequired) {
      if (!enteredPin || enteredPin.length < 4) {
        setPinError('Please enter your 4-6 digit App PIN.');
        return;
      }

      if (!app || !app.appLock) {
        setPinError('Security service unavailable.');
        return;
      }

      const isValid = await app.appLock.verifyPin(enteredPin);
      if (!isValid) {
        setPinError('Incorrect App PIN. Deletion cancelled.');
        return;
      }
    }

    setIsDeleting(true);
    try {
      await onConfirm();
      onClose();
    } catch (err: unknown) {
      setPinError(err instanceof Error ? err.message : 'Deletion failed');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: 'transparent' }]}>
        <BlurredModalBackdrop />
        <View style={[styles.card, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle, borderWidth: 1 }]}>
          {/* Header Warning Icon */}
          <View style={[styles.iconCircle, { backgroundColor: colors.liabilityBg }]}>
            <Text style={styles.iconText}>🗑️</Text>
          </View>

          <Text style={[styles.title, { color: colors.inkPrimary }]}>
            Delete {itemType === 'customer' ? 'Customer' : 'Circle'}?
          </Text>

          <Text style={[styles.desc, { color: colors.inkSecondary }]}>
            Are you sure you want to delete <Text style={[styles.boldTitle, { color: colors.inkPrimary }]}>"{itemTitle}"</Text>? All
            associated records, transactions, and balances will be permanently removed.
          </Text>

          {isCheckingLock ? (
            <ActivityIndicator style={{ marginVertical: 16 }} color={colors.brandPrimary} />
          ) : isPinRequired ? (
            <View style={[styles.pinSection, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
              <View style={styles.pinHeader}>
                <Text style={[styles.pinLabel, { color: colors.inkPrimary }]}>🔒 ENTER APP LOCK PIN</Text>
                <Text style={[styles.pinHint, { color: colors.inkTertiary }]}>Required for secure deletion</Text>
              </View>

              <TextInput
                style={[
                  styles.pinInput,
                  { backgroundColor: colors.surface1, borderColor: colors.borderSubtle, color: colors.inkPrimary },
                  Boolean(pinError) && { borderColor: colors.liabilityPrimary },
                ]}
                value={enteredPin}
                onChangeText={(val) => {
                  setEnteredPin(val.replace(/[^0-9]/g, ''));
                  if (pinError) setPinError('');
                }}
                placeholder="••••"
                placeholderTextColor={colors.inkTertiary}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                autoFocus
              />

              {Boolean(pinError) && <Text style={[styles.errorText, { color: colors.liabilityPrimary }]}>{pinError}</Text>}
            </View>
          ) : null}

          {/* Action Buttons */}
          <View style={styles.btnRow}>
            <TouchableOpacity
              style={[styles.cancelBtn, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, borderWidth: 1 }]}
              onPress={onClose}
              disabled={isDeleting}
            >
              <Text style={[styles.cancelBtnText, { color: colors.inkSecondary }]}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.deleteBtn,
                { backgroundColor: colors.liabilityPrimary },
                isDeleting && styles.deleteBtnDisabled,
              ]}
              onPress={handleConfirm}
              disabled={isDeleting || isCheckingLock}
            >
              {isDeleting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.deleteBtnText}>Confirm Delete</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.18,
        shadowRadius: 20,
      },
      android: {
        elevation: 10,
      },
      web: {
        boxShadow: '0 12px 36px rgba(15, 23, 42, 0.2)',
      },
    }),
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  iconText: {
    fontSize: 26,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 8,
    textAlign: 'center',
  },
  desc: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  boldTitle: {
    fontWeight: '800',
    color: '#0F172A',
  },
  pinSection: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  pinHeader: {
    marginBottom: 8,
  },
  pinLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#334155',
    letterSpacing: 0.5,
  },
  pinHint: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  pinInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 18,
    textAlign: 'center',
    letterSpacing: 6,
    color: '#0F172A',
    fontWeight: '700',
  },
  pinInputError: {
    borderColor: '#EF4444',
    backgroundColor: '#FEF2F2',
  },
  errorText: {
    fontSize: 11.5,
    color: '#DC2626',
    fontWeight: '600',
    marginTop: 6,
    textAlign: 'center',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    marginTop: 4,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
  },
  deleteBtn: {
    flex: 1.2,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#EF4444',
    alignItems: 'center',
  },
  deleteBtnDisabled: {
    opacity: 0.6,
  },
  deleteBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
