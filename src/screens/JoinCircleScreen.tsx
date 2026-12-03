/**
 * KhataCircle — Join Circle Screen
 * Allows entering an 8-character join code (formatted as XXXX-XXXX)
 * or opening camera to scan a QR code.
 * Safe validation displays non-financial preview.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Modal,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { theme } from '../utils/theme';
import { triggerLightHaptic, triggerSuccessHaptic } from '../utils/haptics';

function extractJoinCodeFromQr(rawData: string): string | null {
  const trimmed = (rawData || '').trim();
  if (!trimmed) return null;

  const codeParamMatch = trimmed.match(/[?&]code=([a-zA-Z0-9-]+)/i);
  const candidate = codeParamMatch?.[1] || trimmed;
  const cleaned = candidate.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return cleaned.length >= 8 ? cleaned.slice(0, 8) : null;
}

type RouteProps = RouteProp<RootStackParamList, 'JoinCircle'>;
type NavProps = NativeStackNavigationProp<RootStackParamList>;

export const JoinCircleScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProps>();
  const { app, isOnline, colors, hapticsEnabled } = useApp();

  const [code, setCode] = useState<string>(route.params?.initialCode || '');
  const [isValidating, setIsValidating] = useState<boolean>(false);
  const [showScanner, setShowScanner] = useState<boolean>(false);
  const [scanLocked, setScanLocked] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [permission, requestPermission] = useCameraPermissions();

  // Format code to XXXX-XXXX uppercase
  const handleCodeChange = (text: string) => {
    // Strip non-alphanumeric, convert to uppercase
    const cleaned = text.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (cleaned.length <= 4) {
      setCode(cleaned);
    } else {
      setCode(`${cleaned.slice(0, 4)}-${cleaned.slice(4, 8)}`);
    }
  };

  const validateRawCode = async (rawInput: string) => {
    const raw = rawInput.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (raw.length < 8) {
      Alert.alert('Invalid Code', 'Please enter a valid 8-character Circle join code (e.g. G7K4-X9P2).');
      return;
    }

    if (!app) return;

    if (!isOnline) {
      Alert.alert(
        'Offline',
        'Connecting to a new Circle requires network connectivity to verify the join code with the group.',
        [{ text: 'OK' }]
      );
      // We still attempt local validation in case the circle exists on this device/sync state
    }

    setIsValidating(true);
    try {
      const preview = await app.groupRepo.validateJoinCode(raw);
      if (!preview.valid || !preview.circleId) {
        Alert.alert('Code Not Found or Expired', preview.error || 'This join code is invalid or has been revoked.');
        return;
      }

      navigation.navigate('CircleJoinPreview', {
        joinCode: raw,
        circleId: preview.circleId,
        circleTitle: preview.circleTitle || 'Expense Circle',
        creatorName: preview.creatorName,
        memberCount: preview.memberCount || 1,
        requiresApproval: preview.requiresApproval ?? true,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to validate join code';
      Alert.alert('Validation Error', message);
    } finally {
      setIsValidating(false);
    }
  };

  const handleValidate = async () => {
    await validateRawCode(code);
  };

  const handleOpenScanner = async () => {
    triggerLightHaptic(hapticsEnabled);
    setScanError(null);
    setScanLocked(false);

    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        Alert.alert(
          'Camera Permission Needed',
          'Please allow camera access to scan a KhataCircle invite QR code.'
        );
        return;
      }
    }
    setShowScanner(true);
  };

  const handleBarcodeScanned = ({ data }: { data: string }) => {
    if (scanLocked) return;
    const extracted = extractJoinCodeFromQr(data);
    if (!extracted) {
      setScanError('Not a valid KhataCircle invite QR code.');
      return;
    }

    setScanLocked(true);
    setScanError(null);
    triggerSuccessHaptic(hapticsEnabled);
    setShowScanner(false);
    setCode(`${extracted.slice(0, 4)}-${extracted.slice(4, 8)}`);
    void validateRawCode(extracted);
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.canvas }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
            Join a Circle
          </Text>
          <Text style={[styles.subtitle, { color: colors.inkSecondary }]}>
            Enter the 8-character invite code shared by the Circle owner
          </Text>
        </View>

        <View style={[styles.inputCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.label, { color: colors.inkTertiary }]}>CIRCLE JOIN CODE</Text>
          <TextInput
            style={[styles.input, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, color: colors.inkPrimary }]}
            value={code}
            onChangeText={handleCodeChange}
            placeholder="XXXX-XXXX"
            placeholderTextColor={colors.inkTertiary}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={9} // 8 chars + 1 hyphen
            keyboardType="default"
          />
          <Text style={[styles.hint, { color: colors.inkTertiary }]}>Example: G7K4-X9P2 (case-insensitive)</Text>
        </View>

        {!isOnline && (
          <View style={styles.offlineNotice}>
            <Text style={styles.offlineNoticeText}>
              Note: Joining a new Circle requires an internet connection.
            </Text>
          </View>
        )}

        <TouchableOpacity
          style={[
            styles.btn,
            styles.btnPrimary,
            { backgroundColor: colors.brandPrimary },
            isValidating && styles.btnDisabled,
          ]}
          onPress={handleValidate}
          disabled={isValidating}
          activeOpacity={0.8}
        >
          {isValidating ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.btnPrimaryText}>Continue</Text>
          )}
        </TouchableOpacity>

        <View style={styles.orRow}>
          <View style={[styles.orLine, { backgroundColor: colors.borderSubtle }]} />
          <Text style={[styles.orText, { color: colors.inkTertiary }]}>OR</Text>
          <View style={[styles.orLine, { backgroundColor: colors.borderSubtle }]} />
        </View>

        <TouchableOpacity
          style={[
            styles.scanBtn,
            { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary },
          ]}
          onPress={() => void handleOpenScanner()}
          disabled={isValidating}
          activeOpacity={0.8}
        >
          <Text style={[styles.scanBtnText, { color: colors.brandPrimary }]}>
            📷 Scan Circle QR Code
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {/* QR Code Scanner Modal */}
      <Modal
        visible={showScanner}
        animationType="slide"
        onRequestClose={() => setShowScanner(false)}
      >
        <View style={styles.scannerContainer}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={scanLocked ? undefined : handleBarcodeScanned}
          />
          <View style={styles.scannerOverlay}>
            <View style={styles.scannerHeader}>
              <Text style={styles.scannerTitle}>Scan Circle QR</Text>
              <TouchableOpacity
                style={styles.scannerCloseBtn}
                onPress={() => setShowScanner(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.scannerCloseText}>✕ Close</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.scannerFrameBox}>
              <View style={styles.scannerFrame} />
              <Text style={styles.scannerHint}>
                Point camera at the QR code on your friend&apos;s phone
              </Text>
              {scanError ? (
                <View style={styles.scannerErrorPill}>
                  <Text style={styles.scannerErrorText}>{scanError}</Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  content: {
    padding: 20,
    paddingTop: 32,
  },
  header: {
    marginBottom: 28,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 15,
    color: '#64748B',
    marginTop: 6,
    lineHeight: 22,
  },
  inputCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 1.2,
    marginBottom: 10,
  },
  input: {
    height: 56,
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    fontSize: 22,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
    letterSpacing: 3,
    fontFamily: 'monospace',
  },
  hint: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 8,
    textAlign: 'center',
  },
  offlineNotice: {
    backgroundColor: '#FEF3C7',
    padding: 12,
    borderRadius: 10,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  offlineNoticeText: {
    fontSize: 13,
    color: '#92400E',
    textAlign: 'center',
  },
  btn: {
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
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
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
    gap: 10,
  },
  orLine: {
    flex: 1,
    height: 1,
  },
  orText: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 1,
  },
  scanBtn: {
    height: 50,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 14,
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 0,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scanBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  scannerContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  scannerOverlay: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 20,
    paddingTop: Platform.OS === 'ios' ? 56 : 36,
    paddingBottom: 48,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  scannerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  scannerTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  scannerCloseBtn: {
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  scannerCloseText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  scannerFrameBox: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  scannerFrame: {
    width: 230,
    height: 230,
    borderRadius: 20,
    borderWidth: 3,
    borderColor: '#34D399',
    backgroundColor: 'transparent',
  },
  scannerHint: {
    color: '#F8FAFC',
    fontSize: 13.5,
    fontWeight: '600',
    marginTop: 18,
    textAlign: 'center',
  },
  scannerErrorPill: {
    marginTop: 12,
    backgroundColor: 'rgba(220, 38, 38, 0.9)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  scannerErrorText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
});
