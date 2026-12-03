/**
 * KhataCircle — Main Application Entry Point
 * Wires SafeAreaProvider, NavigationContainer, AppProvider DI Context, and RootNavigator.
 */

import { useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { registerRootComponent } from 'expo';
import { useFonts } from 'expo-font';
import {
  Fraunces_400Regular,
  Fraunces_600SemiBold,
  Fraunces_700Bold,
  Fraunces_800ExtraBold,
} from '@expo-google-fonts/fraunces';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from '@expo-google-fonts/inter';
import { AppProvider, useApp } from './context/AppContext';
import { RootNavigator } from './navigation/RootNavigator';
import { theme } from './utils/theme';
import { UndoSnackbarHost } from './components/UndoSnackbar';

function AppLockResumeOverlay() {
  const { app, isReady } = useApp();
  const [isOverlayLocked, setIsOverlayLocked] = useState(false);
  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const appStateRef = useRef<AppStateStatus>((AppState.currentState || 'active') as AppStateStatus);

  useEffect(() => {
    if (!isReady || !app) return;

    const subscription = AppState.addEventListener('change', async (nextAppState: AppStateStatus) => {
      const prev = appStateRef.current;
      appStateRef.current = nextAppState;

      if (nextAppState === 'background' || nextAppState === 'inactive') {
        await app.appLock.recordActivity();
      } else if (nextAppState === 'active' && (prev === 'background' || prev === 'inactive')) {
        const shouldLock = await app.appLock.handleAppResume();
        if (shouldLock) {
          setPin('');
          setErrorMsg('');
          setIsOverlayLocked(true);
        }
      }
    });

    return () => {
      subscription.remove();
    };
  }, [isReady, app]);

  const handleDigit = async (digit: string) => {
    if (pin.length >= 4 || !app) return;
    setErrorMsg('');
    const nextPin = pin + digit;
    setPin(nextPin);
    if (nextPin.length === 4) {
      const valid = await app.appLock.verifyPin(nextPin);
      if (valid) {
        setIsOverlayLocked(false);
        setPin('');
      } else {
        const lockout = await app.appLock.getLockoutStatus();
        setErrorMsg(
          lockout.isLockedOut
            ? `Too many failed attempts. Try again in ${lockout.remainingSeconds}s.`
            : 'Incorrect PIN. Please try again.'
        );
        setPin('');
      }
    }
  };

  if (!isOverlayLocked) return null;

  const digits = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    ['', '0', '⌫'],
  ];

  return (
    <Modal visible={isOverlayLocked} animationType="fade" transparent={false}>
      <View style={lockStyles.container}>
        <View style={lockStyles.headerBox}>
          <View style={lockStyles.lockCircle}>
            <Text style={lockStyles.lockIcon}>🔒</Text>
          </View>
          <Text style={lockStyles.title}>KhataCircle Locked</Text>
          <Text style={lockStyles.subTitle}>Enter your 4-digit PIN to resume</Text>
          <View style={lockStyles.dotsRow}>
            {[0, 1, 2, 3].map((idx) => (
              <View
                key={idx}
                style={[lockStyles.dot, pin.length > idx && lockStyles.dotFilled, errorMsg ? lockStyles.dotError : undefined]}
              />
            ))}
          </View>
          {errorMsg ? <Text style={lockStyles.errorText}>{errorMsg}</Text> : null}
        </View>

        <View style={lockStyles.padContainer}>
          {digits.map((row, rIdx) => (
            <View key={rIdx} style={lockStyles.padRow}>
              {row.map((btn, bIdx) => (
                <TouchableOpacity
                  key={bIdx}
                  style={[lockStyles.padBtn, !btn && lockStyles.padBtnEmpty]}
                  disabled={!btn}
                  onPress={() => (btn === '⌫' ? setPin((p) => p.slice(0, -1)) : void handleDigit(btn))}
                  activeOpacity={0.6}
                >
                  <Text style={lockStyles.padBtnText}>{btn}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const lockStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.light.canvas, justifyContent: 'space-between', padding: 24, paddingTop: 68 },
  headerBox: { alignItems: 'center' },
  lockCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: theme.colors.light.brandTint, alignItems: 'center', justifyContent: 'center', marginBottom: 16, borderWidth: 1.5, borderColor: theme.colors.light.borderBold },
  lockIcon: { fontSize: 28 },
  title: { fontSize: 24, fontFamily: theme.typography.fonts.headingBold, fontWeight: '700', color: theme.colors.light.inkPrimary, marginBottom: 6 },
  subTitle: { fontSize: 13, fontFamily: theme.typography.fonts.bodyRegular, color: theme.colors.light.inkSecondary, marginBottom: 24 },
  dotsRow: { flexDirection: 'row', gap: 16 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: theme.colors.light.borderSubtle },
  dotFilled: { backgroundColor: theme.colors.light.brandPrimary, borderColor: theme.colors.light.brandPrimary },
  dotError: { borderColor: '#EF4444' },
  errorText: { marginTop: 14, fontSize: 13, fontFamily: theme.typography.fonts.bodyBold, fontWeight: '700', color: '#EF4444' },
  padContainer: { marginBottom: 32 },
  padRow: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: 16 },
  padBtn: { width: 72, height: 72, borderRadius: 36, backgroundColor: theme.colors.light.surface1, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: theme.colors.light.borderSubtle },
  padBtnEmpty: { backgroundColor: 'transparent', borderWidth: 0 },
  padBtnText: { fontSize: 26, fontFamily: theme.typography.fonts.headingSemiBold, fontWeight: '600', color: theme.colors.light.inkPrimary },
});

function ThemedNavigationApp() {
  const { isDarkMode, colors } = useApp();

  const customDarkTheme = {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      background: colors.canvas,
      card: colors.surface1,
      text: colors.inkPrimary,
      border: colors.borderSubtle,
      primary: colors.brandPrimary,
    },
  };

  const customLightTheme = {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: colors.canvas,
      card: colors.surface1,
      text: colors.inkPrimary,
      border: colors.borderSubtle,
      primary: colors.brandPrimary,
    },
  };

  return (
    <NavigationContainer theme={isDarkMode ? customDarkTheme : customLightTheme}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <RootNavigator />
      <AppLockResumeOverlay />
      <UndoSnackbarHost />
    </NavigationContainer>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Fraunces_400Regular,
    Fraunces_600SemiBold,
    Fraunces_700Bold,
    Fraunces_800ExtraBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <AppProvider>
        <ThemedNavigationApp />
      </AppProvider>
    </SafeAreaProvider>
  );
}

// Register as Expo Root Component for mobile client launch
registerRootComponent(App);
