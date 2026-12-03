/**
 * KhataCircle — Reusable Sensitive-Action PIN Verification Modal
 * Enforces PIN verification + brute-force lockout feedback before destructive
 * or sensitive operations (disabling App Lock, restoring backups, etc.).
 */

import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { useApp } from '../context/AppContext';

export interface PinPromptModalProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  confirmLabel?: string;
  onSuccess: () => void | Promise<void>;
  onClose: () => void;
}

export const PinPromptModal: React.FC<PinPromptModalProps> = ({
  visible,
  title,
  subtitle = 'Enter your 4-digit security PIN to continue.',
  confirmLabel = 'Verify & Continue',
  onSuccess,
  onClose,
}) => {
  const { app, colors } = useApp();
  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const handleClose = () => {
    setPin('');
    setErrorMsg(null);
    onClose();
  };

  const handleVerify = async () => {
    if (!app || isVerifying) return;
    if (pin.length < 4) {
      setErrorMsg('Please enter your 4-digit PIN.');
      return;
    }

    setIsVerifying(true);
    setErrorMsg(null);
    try {
      const valid = await app.appLock.verifyPin(pin);
      if (!valid) {
        const lockout = await app.appLock.getLockoutStatus();
        setErrorMsg(
          lockout.isLockedOut
            ? `Too many failed attempts. Try again in ${lockout.remainingSeconds}s.`
            : 'Incorrect PIN. Please try again.'
        );
        setPin('');
        return;
      }

      setPin('');
      await onSuccess();
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.title, { color: colors.inkPrimary }]}>{title}</Text>
          <Text style={[styles.subtitle, { color: colors.inkSecondary }]}>{subtitle}</Text>

          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: colors.surface2,
                borderColor: errorMsg ? '#EF4444' : colors.borderSubtle,
                color: colors.inkPrimary,
              },
            ]}
            value={pin}
            onChangeText={(t) => {
              setPin(t.replace(/[^0-9]/g, '').slice(0, 6));
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="••••"
            placeholderTextColor={colors.inkTertiary}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            autoFocus
          />

          {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

          <View style={styles.btnRow}>
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: colors.surface2 }]}
              onPress={handleClose}
              disabled={isVerifying}
            >
              <Text style={[styles.cancelText, { color: colors.inkSecondary }]}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.btn, { backgroundColor: colors.brandPrimary }]}
              onPress={handleVerify}
              disabled={isVerifying}
            >
              {isVerifying ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.confirmText}>{confirmLabel}</Text>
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
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 14,
  },
  input: {
    borderWidth: 1.5,
    borderRadius: 12,
    height: 48,
    paddingHorizontal: 14,
    fontSize: 20,
    letterSpacing: 8,
    textAlign: 'center',
    fontWeight: '700',
  },
  errorText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
    textAlign: 'center',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  btn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  confirmText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
