/**
 * KhataCircle — App Lock Screen (PIN Security)
 * Screen 41 specification: 4-digit PIN keypad verification, setup, and unlock.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { theme } from '../utils/theme';

type RouteProps = RouteProp<RootStackParamList, 'AppLockScreen'>;
type NavProp = NativeStackNavigationProp<RootStackParamList, 'AppLockScreen'>;

export const AppLockScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProp>();
  const { mode = 'unlock' } = route.params || {};
  const { app } = useApp();

  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState(''); // for setup confirmation
  const [isConfirming, setIsConfirming] = useState(false);

  const handleDigit = async (digit: string) => {
    if (pin.length >= 4) return;
    const nextPin = pin + digit;
    setPin(nextPin);

    if (nextPin.length === 4) {
      if (mode === 'unlock') {
        if (!app) return;
        const valid = await app.appLock.verifyPin(nextPin);
        if (valid) {
          navigation.replace('MainTabs', { screen: 'Personal' });
        } else {
          Alert.alert('Incorrect PIN', 'Please try again.');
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
            }
            Alert.alert('PIN Set', 'App Lock has been successfully configured.');
            navigation.goBack();
          } else {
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
    <View style={styles.container}>
      <View style={styles.headerBox}>
        <View style={styles.lockCircle}>
          <Text style={styles.lockIcon}>🔒</Text>
        </View>

        <Text style={styles.title}>
          {mode === 'unlock'
            ? 'Enter Security PIN'
            : isConfirming
            ? 'Confirm 4-Digit PIN'
            : 'Set 4-Digit PIN'}
        </Text>
        <Text style={styles.subTitle}>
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
              style={[styles.dot, pin.length > idx && styles.dotFilled]}
            />
          ))}
        </View>
      </View>

      {/* Number Pad Grid */}
      <View style={styles.padContainer}>
        {digits.map((row, rIdx) => (
          <View key={rIdx} style={styles.padRow}>
            {row.map((btn, bIdx) => (
              <TouchableOpacity
                key={bIdx}
                style={[styles.padBtn, !btn && styles.padBtnEmpty]}
                disabled={!btn}
                onPress={() => (btn === '⌫' ? handleBackspace() : handleDigit(btn))}
                activeOpacity={0.6}
              >
                <Text style={styles.padBtnText}>{btn}</Text>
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
