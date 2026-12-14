/**
 * KhataCircle — App Lock Screen (PIN Security)
 * Screen 41 specification: 4-digit PIN keypad verification, setup, and unlock.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Platform,
} from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import Svg, { Path } from 'react-native-svg';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { theme } from '../utils/theme';
import { triggerErrorHaptic, triggerLightHaptic, triggerSuccessHaptic } from '../utils/haptics';
import { HandDrawnUnderline } from '../components/svg/HandDrawnUnderline';

type RouteProps = RouteProp<RootStackParamList, 'AppLockScreen'>;
type NavProp = NativeStackNavigationProp<RootStackParamList, 'AppLockScreen'>;

export const AppLockScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProp>();
  const { mode = 'unlock' } = route.params || {};
  const { app, colors, hapticsEnabled } = useApp();

  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState(''); // for setup confirmation
  const [isConfirming, setIsConfirming] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const biometricInFlightRef = useRef(false);

  const isLockedOut = mode === 'unlock' && lockoutSeconds > 0;

  useEffect(() => {
    if (mode !== 'unlock' || !app) return;
    let active = true;
    void app.appLock.getLockoutStatus().then((status) => {
      if (active && status.isLockedOut) {
        setLockoutSeconds(status.remainingSeconds);
      }
    });
    return () => {
      active = false;
    };
  }, [mode, app]);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockoutSeconds((prev) => {
        if (prev <= 1) {
          setErrorMsg('');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutSeconds]);

  const navigateAfterUnlock = useCallback(async () => {
    if (!app) return;
    await app.appLock.recordActivity();
    const profile = await app.profileRepo.getProfile();
    if (profile) {
      navigation.replace('MainTabs', { screen: 'Personal' });
    } else {
      navigation.replace('Onboarding');
    }
  }, [app, navigation]);

  const handleBiometricUnlock = useCallback(async () => {
    if (Platform.OS === 'web' || !app || biometricInFlightRef.current) return;
    biometricInFlightRef.current = true;
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock KhataCircle',
        fallbackLabel: 'Use PIN',
        cancelLabel: 'Cancel',
      });
      if (result.success) {
        await app.appLock.unlockWithBiometrics();
        await navigateAfterUnlock();
      }
    } catch (err) {
      console.warn('Biometric authentication failed:', err);
    } finally {
      biometricInFlightRef.current = false;
    }
  }, [app, navigateAfterUnlock]);

  useEffect(() => {
    let mounted = true;
    async function checkBiometric() {
      if (mode !== 'unlock' || !app || Platform.OS === 'web') return;
      try {
        const bioPref = await app.secureStorage.get('kc_pref_biometric_unlock');
        if (bioPref !== 'true') return;

        const [hasHardware, isEnrolled] = await Promise.all([
          LocalAuthentication.hasHardwareAsync(),
          LocalAuthentication.isEnrolledAsync(),
        ]);
        if (mounted && hasHardware && isEnrolled) {
          setBiometricAvailable(true);
          void handleBiometricUnlock();
        }
      } catch (err) {
        console.warn('Biometric check failed:', err);
      }
    }
    void checkBiometric();
    return () => {
      mounted = false;
    };
  }, [mode, app, handleBiometricUnlock]);

  const handleDigit = async (digit: string) => {
    if (pin.length >= 4 || isLockedOut) return;
    triggerLightHaptic(hapticsEnabled);
    setErrorMsg('');
    const nextPin = pin + digit;
    setPin(nextPin);

    if (nextPin.length === 4) {
      if (mode === 'unlock') {
        if (!app) return;
        const valid = await app.appLock.verifyPin(nextPin);
        if (valid) {
          triggerSuccessHaptic(hapticsEnabled);
          await navigateAfterUnlock();
        } else {
          triggerErrorHaptic(hapticsEnabled);
          const lockout = await app.appLock.getLockoutStatus();
          if (lockout.isLockedOut) {
            setLockoutSeconds(lockout.remainingSeconds);
          } else {
            const msg = 'Incorrect PIN. Please try again.';
            setErrorMsg(msg);
            Alert.alert('Incorrect PIN', msg);
          }
          setPin('');
        }
      } else if (mode === 'setup' || mode === 'change') {
        if (!isConfirming) {
          setFirstPin(nextPin);
          setIsConfirming(true);
          setPin('');
        } else {
          if (nextPin === firstPin) {
            if (app) {
              await app.appLock.setPin(nextPin, nextPin);
              await app.appLock.recordActivity();
            }
            Alert.alert('PIN Set', 'App Lock has been successfully configured.');
            navigation.goBack();
          } else {
            setErrorMsg('PINs did not match. Please try again.');
            Alert.alert('Mismatch', 'PINs did not match. Please try again.');
            setPin('');
            setFirstPin('');
            setIsConfirming(false);
          }
        }
      }
    }
  };

  const handleBackspace = () => {
    if (isLockedOut) return;
    setErrorMsg('');
    if (pin.length > 0) {
      setPin(pin.slice(0, -1));
    }
  };

  const digits = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    ['', '0', '⌫'],
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <View style={styles.headerBox}>
        <View style={[styles.lockCircle, { backgroundColor: colors.brandTint, borderWidth: 1.5, borderColor: colors.borderSubtle }]}>
          <Text style={styles.lockIcon}>🔒</Text>
        </View>

        <Text style={[styles.title, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
          {mode === 'unlock'
            ? 'Enter Security PIN'
            : isConfirming
            ? 'Confirm 4-Digit PIN'
            : 'Set 4-Digit PIN'}
        </Text>
        <HandDrawnUnderline width={155} height={7} style={{ marginTop: 2, marginBottom: 6 }} />
        <Text style={[styles.subTitle, { color: colors.inkSecondary }]}>
          {mode === 'unlock'
            ? 'Enter your PIN to access your KhataCircle records'
            : isConfirming
            ? 'Re-enter your 4-digit PIN to confirm'
            : 'Choose a memorable 4-digit PIN to protect your ledger'}
        </Text>

        {/* 4 PIN dots */}
        <View style={styles.dotsRow}>
          {[0, 1, 2, 3].map((idx) => (
            <View
              key={idx}
              style={[
                styles.dot,
                { borderColor: colors.borderSubtle },
                pin.length > idx && { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
                errorMsg || isLockedOut ? styles.dotError : undefined,
              ]}
            />
          ))}
        </View>

        {isLockedOut ? (
          <Text style={styles.errorText}>
            Too many failed attempts. Try again in {lockoutSeconds}s.
          </Text>
        ) : errorMsg ? (
          <Text style={styles.errorText}>{errorMsg}</Text>
        ) : null}

        {mode === 'unlock' && biometricAvailable && (
          <TouchableOpacity
            onPress={() => void handleBiometricUnlock()}
            style={[
              styles.bioPill,
              {
                backgroundColor: colors.brandTint,
                borderColor: colors.brandPrimary,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              },
            ]}
            activeOpacity={0.75}
          >
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
              <Path
                d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4M14 13.12c0 2.38 0 6.38-1 8.88M17.29 21.02c.12-.6.43-2.3.5-3.02M2 12a10 10 0 0 1 18-6M2 16h.01M21.8 16c.2-2 .131-5.354 0-6M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2M8.65 22c.21-.66.45-1.32.57-2M9 6.8a6 6 0 0 1 9 5.2v2"
                stroke={colors.brandPrimary}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
            <Text style={[styles.bioPillText, { color: colors.brandPrimary }]}>
              Unlock with Biometrics
            </Text>
          </TouchableOpacity>
        )}

        {mode !== 'unlock' && (
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.cancelSetupBtn}
          >
            <Text style={[styles.cancelSetupText, { color: colors.brandPrimary }]}>Cancel</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Number Pad Grid */}
      <View style={[styles.padContainer, isLockedOut && { opacity: 0.4 }]}>
        {digits.map((row, rIdx) => (
          <View key={rIdx} style={styles.padRow}>
            {row.map((btn, bIdx) => (
              <TouchableOpacity
                key={bIdx}
                style={[
                  styles.padBtn,
                  { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
                  !btn && styles.padBtnEmpty,
                ]}
                disabled={!btn || isLockedOut}
                onPress={() => (btn === '⌫' ? handleBackspace() : handleDigit(btn))}
                activeOpacity={0.6}
              >
                <Text style={[styles.padBtnText, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingSemiBold }]}>
                  {btn}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.light.canvas,
    justifyContent: 'space-between',
    padding: 24,
    paddingTop: 60,
  },
  headerBox: {
    alignItems: 'center',
  },
  lockCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: theme.colors.light.brandTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  lockIcon: {
    fontSize: 28,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: theme.colors.light.inkPrimary,
    marginBottom: 6,
  },
  subTitle: {
    fontSize: 13,
    color: theme.colors.light.inkSecondary,
    textAlign: 'center',
    marginBottom: 28,
    lineHeight: 18,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 16,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: theme.colors.light.borderStrong,
  },
  dotFilled: {
    backgroundColor: theme.colors.light.brandPrimary,
    borderColor: theme.colors.light.brandPrimary,
  },
  dotError: {
    borderColor: '#EF4444',
  },
  errorText: {
    marginTop: 14,
    fontSize: 13,
    fontWeight: '700',
    color: '#EF4444',
    textAlign: 'center',
  },
  bioPill: {
    marginTop: 18,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  bioPillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  cancelSetupBtn: {
    marginTop: 16,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  cancelSetupText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
  },
  padContainer: {
    marginBottom: 32,
  },
  padRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 16,
  },
  padBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: theme.colors.light.surface1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
  },
  padBtnEmpty: {
    backgroundColor: 'transparent',
    borderWidth: 0,
  },
  padBtnText: {
    fontSize: 26,
    fontWeight: '600',
    color: theme.colors.light.inkPrimary,
  },
});
