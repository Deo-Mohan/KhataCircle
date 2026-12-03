/**
 * KhataCircle — Splash Screen
 * Screen 1 specification: Circle trace branding, session & profile check,
 * and routing to Login or Dashboard.
 */

import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Easing } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { theme } from '../utils/theme';
import { KhataCircleEmblem, KhataCircleWordmark } from '../components/svg/KhataCircleLogo';
import { HandDrawnUnderline } from '../components/svg/HandDrawnUnderline';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'Splash'>;

export const SplashScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { app, isReady, colors } = useApp();

  const iconScale = useRef(new Animated.Value(0.95)).current;
  const wordmarkOpacity = useRef(new Animated.Value(0)).current;
  const wordmarkTranslateY = useRef(new Animated.Value(10)).current;
  const underlineOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const pulseAnim = Animated.loop(
      Animated.sequence([
        Animated.timing(iconScale, {
          toValue: 1.09,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(iconScale, {
          toValue: 0.96,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    const textFadeAnim = Animated.parallel([
      Animated.timing(wordmarkOpacity, {
        toValue: 1,
        duration: 550,
        delay: 150,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.timing(wordmarkTranslateY, {
        toValue: 0,
        duration: 550,
        delay: 150,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.timing(underlineOpacity, {
        toValue: 1,
        duration: 500,
        delay: 350,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    ]);

    pulseAnim.start();
    textFadeAnim.start();

    return () => {
      pulseAnim.stop();
      textFadeAnim.stop();
    };
  }, [iconScale, wordmarkOpacity, wordmarkTranslateY, underlineOpacity]);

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
    }, 1200);

    return () => clearTimeout(timer);
  }, [isReady, app, navigation]);

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <Animated.View style={{ transform: [{ scale: iconScale }] }}>
        <KhataCircleEmblem size={88} />
      </Animated.View>

      <Animated.View
        style={[
          styles.wordmarkWrap,
          {
            opacity: wordmarkOpacity,
            transform: [{ translateY: wordmarkTranslateY }],
          },
        ]}
      >
        <KhataCircleWordmark textSize={30} showTagline style={{ alignItems: 'center' }} />
      </Animated.View>

      <Animated.View style={{ opacity: underlineOpacity, marginTop: 6 }}>
        <HandDrawnUnderline width={190} height={9} />
      </Animated.View>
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
  wordmarkWrap: {
    marginTop: 12,
    alignItems: 'center',
  },
  spinner: {
    marginTop: 36,
  },
});

