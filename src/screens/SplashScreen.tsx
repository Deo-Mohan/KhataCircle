/**
 * KhataCircle — Splash Screen
 * Screen 1 specification: Circle trace branding, session & profile check,
 * and routing to Login or Dashboard.
 */

import React, { useEffect } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { theme } from '../utils/theme';
import { KhataCircleLogo } from '../components/svg/KhataCircleLogo';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'Splash'>;

export const SplashScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { app, isReady, colors } = useApp();

  useEffect(() => {
    if (!isReady || !app) return;

    const timer = setTimeout(async () => {
      try {
        const isLocked = await app.appLock.isAppLockEnabled();
        if (isLocked) {
          navigation.replace('AppLockScreen', { mode: 'unlock' });
          return;
        }

        const profile = await app.profileRepo.getProfile();
        if (profile) {
          navigation.replace('MainTabs', { screen: 'Personal' });
        } else {
          navigation.replace('Onboarding');
        }
      } catch (err) {
        console.warn('Splash routing error:', err);
        navigation.replace('Onboarding');
      }
    }, 600);

    return () => clearTimeout(timer);
  }, [isReady, app, navigation]);

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <KhataCircleLogo size={84} textSize={30} direction="column" showTagline />
      <ActivityIndicator style={styles.spinner} color={colors.brandPrimary} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.light.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  logoCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: theme.colors.light.brandTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  logoSymbol: {
    fontSize: 48,
    color: theme.colors.light.brandPrimary,
    fontWeight: 'bold',
  },
  appName: {
    fontSize: 28,
    fontWeight: '800',
    color: theme.colors.light.inkPrimary,
    letterSpacing: -0.5,
  },
  tagline: {
    fontSize: 14,
    color: theme.colors.light.inkSecondary,
    marginTop: 6,
  },
  spinner: {
    marginTop: 36,
  },
});

