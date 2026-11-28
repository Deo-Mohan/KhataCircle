/**
 * KhataCircle — Authentication Screen
 * Supports Mode A (Google Cloud Identity) and Mode B (100% Offline Mode).
 * Features a stylish vector illustration and privacy reassurance.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Platform,
  StatusBar,
  ScrollView,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { theme } from '../utils/theme';
import { SignInIllustration } from '../components/svg/SignInIllustration';
import { KhataCircleLogo } from '../components/svg/KhataCircleLogo';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'GoogleLogin'>;

export const GoogleLoginScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { app, refreshProfile } = useApp();

  const [isGoogleModalOpen, setIsGoogleModalOpen] = useState(false);
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleName, setGoogleName] = useState('');
  const [offlineName, setOfflineName] = useState('');
  const [isOfflineModalOpen, setIsOfflineModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    if (!app) return;
    const cleanEmail = googleEmail.toLowerCase().trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      Alert.alert('Required', 'Please enter a valid Google/Gmail address.');
      return;
    }

    setIsLoading(true);
    try {
      const displayName = googleName.trim() || cleanEmail.split('@')[0] || 'KhataCircle User';
      const result = await app.googleAuthService.signInWithGoogle({
        email: cleanEmail,
        userId: `cloud_${cleanEmail.replace(/[^a-z0-9]/g, '_')}`,
        displayName,
      });

      await refreshProfile();
      navigation.replace('Onboarding', { profileId: result.profile.id });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sign in failed';
      Alert.alert('Error', msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOfflineMode = async () => {
    if (!app) return;
    const name = offlineName.trim() || 'My Ledger';

    setIsLoading(true);
    try {
      await app.profileRepo.createOfflineProfile(name);
      await refreshProfile();
      navigation.replace('MainTabs', { screen: 'Personal' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create offline profile';
      Alert.alert('Error', msg);
    } finally {
      setIsLoading(false);
    }
  };

  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight || 24) : 0
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.contentContainer, { paddingTop: topInset + 16, paddingBottom: insets.bottom + 24 }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.card}>
        {/* Stylish Vector Graphic Hero */}
        <View style={styles.heroWrapper}>
          <SignInIllustration width={320} height={190} />
        </View>

        <View style={styles.brandRow}>
          <KhataCircleLogo size={40} textSize={22} direction="row" />
        </View>

        <Text style={styles.heading}>Financial Clarity & Group Splits</Text>
        <Text style={styles.subheading}>
          Keep 1-on-1 personal khata and split group expenses without ever losing your data.
        </Text>

        {/* Feature Highlights Pills */}
        <View style={styles.featurePillsRow}>
          <View style={styles.featurePill}>
            <Text style={styles.featurePillText}>⚡ 100% Offline</Text>
          </View>
          <View style={styles.featurePill}>
            <Text style={styles.featurePillText}>👥 Group Splits</Text>
          </View>
          <View style={styles.featurePill}>
            <Text style={styles.featurePillText}>⟳ ZERO Cycle</Text>
          </View>
        </View>

        {!isGoogleModalOpen && !isOfflineModalOpen ? (
          <View style={styles.actionContainer}>
            {/* Mode A: Continue with Google */}
            <TouchableOpacity
              style={styles.googleBtn}
              onPress={() => setIsGoogleModalOpen(true)}
              activeOpacity={0.85}
            >
              <View style={styles.googleIconCircle}>
                <Text style={styles.googleG}>G</Text>
              </View>
              <Text style={styles.googleBtnText}>CONTINUE WITH GOOGLE</Text>
            </TouchableOpacity>

            {/* Mode B: Continue Offline */}
            <TouchableOpacity
              style={styles.offlineBtn}
              onPress={() => setIsOfflineModalOpen(true)}
              activeOpacity={0.85}
            >
              <Text style={styles.offlineBtnText}>⚡ USE 100% OFFLINE (NO ACCOUNT NEEDED)</Text>
            </TouchableOpacity>
          </View>
        ) : isGoogleModalOpen ? (
          <View style={styles.formContainer}>
            <Text style={styles.formTitle}>Sign In with Google</Text>
            <TextInput
              style={styles.input}
              placeholder="Google Email (e.g. user@gmail.com)"
              placeholderTextColor={theme.colors.light.inkTertiary}
              keyboardType="email-address"
              autoCapitalize="none"
              value={googleEmail}
              onChangeText={setGoogleEmail}
            />
            <TextInput
              style={styles.input}
              placeholder="Your Name (e.g. Krishna)"
              placeholderTextColor={theme.colors.light.inkTertiary}
              value={googleName}
              onChangeText={setGoogleName}
            />
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handleGoogleSignIn}
              disabled={isLoading}
              activeOpacity={0.85}
            >
              {isLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>SIGN IN WITH GOOGLE</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.backLink}
              onPress={() => setIsGoogleModalOpen(false)}
            >
              <Text style={styles.backLinkText}>← Back to Options</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.formContainer}>
            <Text style={styles.formTitle}>Offline Ledger Mode</Text>
            <TextInput
              style={styles.input}
              placeholder="Your Name or Business Name"
              placeholderTextColor={theme.colors.light.inkTertiary}
              value={offlineName}
              onChangeText={setOfflineName}
            />
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handleOfflineMode}
              disabled={isLoading}
              activeOpacity={0.85}
            >
              {isLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>START OFFLINE LEDGER</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.backLink}
              onPress={() => setIsOfflineModalOpen(false)}
            >
              <Text style={styles.backLinkText}>← Back to Options</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Privacy Reassurance */}
        <View style={styles.trustFooter}>
          <Text style={styles.trustText}>🔒 ZERO SPAM SMS • 100% PRIVATE DATA</Text>
        </View>

        {/* Author Credit Footer */}
        <View style={styles.authorFooter}>
          <Text style={styles.authorFooterText}>
            Created ❤️ by{' '}
            <Text
              style={styles.authorLink}
              onPress={() => Linking.openURL('https://krishnamohandeo.netlify.app')}
            >
              Krishna
            </Text>
          </Text>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.light.canvas,
  },
  contentContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: theme.colors.light.surface1,
    borderRadius: theme.radius.lg,
    padding: 20,
    alignItems: 'center',
    ...theme.brutal.border,
    ...theme.brutal.shadowLg,
  },
  heroWrapper: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    borderRadius: theme.radius.md,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    paddingVertical: 4,
  },
  brandRow: {
    marginBottom: 6,
    marginTop: 6,
  },
  brandBadge: {
    backgroundColor: theme.colors.light.brandTint,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: theme.colors.light.brandPrimary,
  },
  brandBadgeText: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.2,
    color: theme.colors.light.brandPrimary,
  },
  heading: {
    fontSize: 20,
    fontWeight: '900',
    color: theme.colors.light.inkPrimary,
    textAlign: 'center',
    marginBottom: 4,
    letterSpacing: -0.3,
  },
  subheading: {
    fontSize: 13,
    color: theme.colors.light.inkSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 14,
    paddingHorizontal: 8,
  },
  featurePillsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 16,
    flexWrap: 'wrap',
  },
  featurePill: {
    backgroundColor: theme.colors.light.surface2,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 14,
    ...theme.brutal.borderSm,
  },
  featurePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.colors.light.inkPrimary,
  },
  actionContainer: {
    width: '100%',
    gap: 10,
  },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: 50,
    backgroundColor: theme.colors.light.surface1,
    ...theme.brutal.button,
  },
  googleIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  googleG: {
    fontSize: 16,
    fontWeight: '900',
    color: '#4285F4',
  },
  googleBtnText: {
    fontSize: 13,
    fontWeight: '900',
    color: theme.colors.light.inkPrimary,
    letterSpacing: 0.5,
  },
  offlineBtn: {
    width: '100%',
    height: 48,
    backgroundColor: theme.colors.light.surface2,
    ...theme.brutal.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offlineBtnText: {
    fontSize: 11,
    fontWeight: '900',
    color: theme.colors.light.inkPrimary,
    letterSpacing: 0.3,
  },
  formContainer: {
    width: '100%',
    gap: 10,
  },
  formTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: theme.colors.light.inkPrimary,
    marginBottom: 2,
    textAlign: 'center',
  },
  input: {
    backgroundColor: theme.colors.light.surface2,
    borderRadius: theme.radius.sm,
    ...theme.brutal.borderSm,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.light.inkPrimary,
  },
  primaryBtn: {
    height: 48,
    backgroundColor: theme.colors.light.inkPrimary,
    ...theme.brutal.button,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 14,
    letterSpacing: 0.5,
  },
  backLink: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  backLinkText: {
    fontSize: 13,
    fontWeight: '800',
    color: theme.colors.light.inkSecondary,
  },
  trustFooter: {
    marginTop: 18,
    borderTopWidth: 1.5,
    borderTopColor: theme.colors.light.borderBold,
    paddingTop: 12,
    width: '100%',
    alignItems: 'center',
  },
  trustText: {
    fontSize: 10,
    color: theme.colors.light.inkTertiary,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  authorFooter: {
    marginTop: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorFooterText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
  },
  authorLink: {
    color: '#D97706',
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
});
