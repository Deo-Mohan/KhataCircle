/**
 * KhataCircle — Authentication Screen
 * Supports Mode A (Google Cloud Identity) and Mode B (100% Offline Mode).
 * Features a stylish vector illustration and privacy reassurance.
 */

import React, { useEffect, useState } from 'react';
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
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { theme } from '../utils/theme';
import { GoogleLogoIcon } from '../components/svg/LedgerIcons';
import { SignInIllustration } from '../components/svg/SignInIllustration';
import { KhataCircleLogo } from '../components/svg/KhataCircleLogo';
import { CreatorBadge } from '../components/CreatorBadge';
import { HandDrawnUnderline } from '../components/svg/HandDrawnUnderline';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'GoogleLogin'>;

type AuthView = 'options' | 'google' | 'email' | 'reset' | 'offline';

export const GoogleLoginScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { app, refreshProfile, colors } = useApp();

  const [authView, setAuthView] = useState<AuthView>('options');
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleName, setGoogleName] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [offlineName, setOfflineName] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Automatically complete sign-in if returning from Supabase Google OAuth redirect
  useEffect(() => {
    if (!app) return;
    let mounted = true;
    app.googleAuthService
      .syncAuthSessionFromSupabase()
      .then(async (res) => {
        if (mounted && res?.profile) {
          await refreshProfile();
          navigation.replace('Onboarding', { profileId: res.profile.id });
        }
      })
      .catch(() => {
        // Ignore if no active OAuth redirect session
      });
    return () => {
      mounted = false;
    };
  }, [app, navigation, refreshProfile]);

  const handleStartGoogleLogin = async () => {
    setStatusBanner(null);
    if (!app) return;
    if (Platform.OS === 'web') {
      setIsLoading(true);
      try {
        const oauth = await app.googleAuthService.signInWithGoogleOAuth();
        if (oauth.started) return;
      } catch {
        // Fall through to Google email form
      } finally {
        setIsLoading(false);
      }
    }
    setAuthView('google');
  };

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

  const handleEmailAuth = async () => {
    if (!app) return;
    setStatusBanner(null);
    const cleanEmail = emailInput.toLowerCase().trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      Alert.alert('Required', 'Please enter a valid email address.');
      return;
    }
    if (passwordInput.length < 6) {
      Alert.alert('Password Too Short', 'Please enter at least 6 characters.');
      return;
    }

    setIsLoading(true);
    try {
      if (isSignUp) {
        const res = await app.googleAuthService.signUpWithEmail(
          cleanEmail,
          passwordInput,
          displayNameInput
        );
        if (res.needsEmailConfirmation) {
          setStatusBanner(
            `Confirmation link sent to ${cleanEmail}. Verify your email, then sign in.`
          );
          setIsSignUp(false);
          return;
        }
        if (res.profile) {
          await refreshProfile();
          navigation.replace('Onboarding', { profileId: res.profile.id });
        }
      } else {
        const res = await app.googleAuthService.signInWithEmail(cleanEmail, passwordInput);
        await refreshProfile();
        navigation.replace('Onboarding', { profileId: res.profile.id });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      Alert.alert('Authentication Error', msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendPasswordReset = async () => {
    if (!app) return;
    setStatusBanner(null);
    const cleanEmail = resetEmail.toLowerCase().trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      Alert.alert('Required', 'Please enter your Google or Email account address.');
      return;
    }

    setIsLoading(true);
    try {
      await app.googleAuthService.sendPasswordReset(cleanEmail);
      setStatusBanner(
        `Password reset link sent to ${cleanEmail}. Check your inbox (and spam folder).`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to send reset link';
      Alert.alert('Reset Error', msg);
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
      style={[styles.container, { backgroundColor: colors.canvas }]}
      contentContainerStyle={[styles.contentContainer, { paddingTop: topInset + 16, paddingBottom: insets.bottom + 24 }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.card, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        {/* Stylish Vector Graphic Hero */}
        <View style={[styles.heroWrapper, { backgroundColor: colors.surface2 }]}>
          <SignInIllustration width={320} height={190} />
        </View>

        <View style={styles.brandRow}>
          <KhataCircleLogo size={40} textSize={22} direction="row" />
        </View>

        <Text style={[styles.heading, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
          Financial Clarity & Group Splits
        </Text>
        <HandDrawnUnderline width={195} height={9} style={{ alignSelf: 'center', marginBottom: 8 }} />
        <Text style={[styles.subheading, { color: colors.inkSecondary }]}>
          Keep 1-on-1 personal khata and split group expenses without ever losing your data.
        </Text>

        {/* Feature Highlights Pills */}
        <View style={styles.featurePillsRow}>
          <View style={[styles.featurePill, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
            <Text style={[styles.featurePillText, { color: colors.inkPrimary }]}>⚡ 100% Offline</Text>
          </View>
          <View style={[styles.featurePill, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
            <Text style={[styles.featurePillText, { color: colors.inkPrimary }]}>👥 Group Splits</Text>
          </View>
          <View style={[styles.featurePill, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}>
            <Text style={[styles.featurePillText, { color: colors.inkPrimary }]}>⟳ ZERO Cycle</Text>
          </View>
        </View>

        {statusBanner ? (
          <View style={[styles.bannerBox, { backgroundColor: colors.assetBg, borderColor: colors.assetPrimary }]}>
            <Text style={[styles.bannerText, { color: colors.assetPrimary }]}>{statusBanner}</Text>
          </View>
        ) : null}

        {authView === 'options' ? (
          <View style={styles.actionContainer}>
            {/* Mode A: Continue with Google */}
            <TouchableOpacity
              style={[styles.googleBtn, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}
              onPress={handleStartGoogleLogin}
              disabled={isLoading}
              activeOpacity={0.85}
            >
              <GoogleLogoIcon size={24} />
              <Text style={[styles.googleBtnText, { color: colors.inkPrimary }]}>CONTINUE WITH GOOGLE</Text>
            </TouchableOpacity>

            {/* Mode B: Sign In / Up with Email */}
            <TouchableOpacity
              style={[styles.offlineBtn, { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary }]}
              onPress={() => {
                setStatusBanner(null);
                setAuthView('email');
              }}
              activeOpacity={0.85}
            >
              <Text style={[styles.offlineBtnText, { color: colors.brandPrimary }]}>
                ✉️ SIGN IN OR SIGN UP WITH EMAIL
              </Text>
            </TouchableOpacity>

            {/* Mode C: Continue Offline */}
            <TouchableOpacity
              style={[styles.offlineBtn, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}
              onPress={() => {
                setStatusBanner(null);
                setAuthView('offline');
              }}
              activeOpacity={0.85}
            >
              <Text style={[styles.offlineBtnText, { color: colors.inkPrimary }]}>
                ⚡ USE 100% OFFLINE (NO ACCOUNT NEEDED)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.backLink}
              onPress={() => {
                setStatusBanner(null);
                setAuthView('reset');
              }}
            >
              <Text style={[styles.backLinkText, { color: colors.brandPrimary }]}>
                Forgot Password? Reset via Email
              </Text>
            </TouchableOpacity>
          </View>
        ) : authView === 'google' ? (
          <View style={styles.formContainer}>
            <Text style={[styles.formTitle, { color: colors.inkPrimary }]}>Sign In with Google</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, color: colors.inkPrimary }]}
              placeholder="Google Email (e.g. user@gmail.com)"
              placeholderTextColor={colors.inkTertiary}
              keyboardType="email-address"
              autoCapitalize="none"
              value={googleEmail}
              onChangeText={setGoogleEmail}
            />
            <TextInput
              style={[styles.input, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, color: colors.inkPrimary }]}
              placeholder="Your Name (e.g. Krishna)"
              placeholderTextColor={colors.inkTertiary}
              value={googleName}
              onChangeText={setGoogleName}
            />
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: colors.brandPrimary }]}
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
              onPress={() => {
                setResetEmail(googleEmail);
                setStatusBanner(null);
                setAuthView('reset');
              }}
            >
              <Text style={[styles.backLinkText, { color: colors.brandPrimary }]}>
                Forgot / Reset Password for Google Email?
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.backLink}
              onPress={() => setAuthView('options')}
            >
              <Text style={[styles.backLinkText, { color: colors.inkSecondary }]}>← Back to Options</Text>
            </TouchableOpacity>
          </View>
        ) : authView === 'email' ? (
          <View style={styles.formContainer}>
            <Text style={[styles.formTitle, { color: colors.inkPrimary }]}>
              {isSignUp ? 'Create Email Account' : 'Sign In with Email'}
            </Text>
            {isSignUp && (
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, color: colors.inkPrimary }]}
                placeholder="Your Name (e.g. Krishna)"
                placeholderTextColor={colors.inkTertiary}
                value={displayNameInput}
                onChangeText={setDisplayNameInput}
              />
            )}
            <TextInput
              style={[styles.input, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, color: colors.inkPrimary }]}
              placeholder="Email Address"
              placeholderTextColor={colors.inkTertiary}
              keyboardType="email-address"
              autoCapitalize="none"
              value={emailInput}
              onChangeText={setEmailInput}
            />
            <TextInput
              style={[styles.input, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, color: colors.inkPrimary }]}
              placeholder="Password (min 6 characters)"
              placeholderTextColor={colors.inkTertiary}
              secureTextEntry
              value={passwordInput}
              onChangeText={setPasswordInput}
            />
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: colors.brandPrimary }]}
              onPress={handleEmailAuth}
              disabled={isLoading}
              activeOpacity={0.85}
            >
              {isLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {isSignUp ? 'CREATE ACCOUNT' : 'SIGN IN WITH EMAIL'}
                </Text>
              )}
            </TouchableOpacity>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: '100%' }}>
              <TouchableOpacity
                style={styles.backLink}
                onPress={() => {
                  setIsSignUp((prev) => !prev);
                  setStatusBanner(null);
                }}
              >
                <Text style={[styles.backLinkText, { color: colors.brandPrimary }]}>
                  {isSignUp ? 'Already have an account? Sign In' : 'New here? Create Account'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.backLink}
                onPress={() => {
                  setResetEmail(emailInput);
                  setStatusBanner(null);
                  setAuthView('reset');
                }}
              >
                <Text style={[styles.backLinkText, { color: colors.brandPrimary }]}>Forgot Password?</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={styles.backLink}
              onPress={() => setAuthView('options')}
            >
              <Text style={[styles.backLinkText, { color: colors.inkSecondary }]}>← Back to Options</Text>
            </TouchableOpacity>
          </View>
        ) : authView === 'reset' ? (
          <View style={styles.formContainer}>
            <Text style={[styles.formTitle, { color: colors.inkPrimary }]}>Reset Password</Text>
            <Text style={[styles.subheading, { color: colors.inkSecondary, marginBottom: 4 }]}>
              Works for both Email accounts and Google-linked email accounts.
            </Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, color: colors.inkPrimary }]}
              placeholder="Enter your account email"
              placeholderTextColor={colors.inkTertiary}
              keyboardType="email-address"
              autoCapitalize="none"
              value={resetEmail}
              onChangeText={setResetEmail}
            />
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: colors.brandPrimary }]}
              onPress={handleSendPasswordReset}
              disabled={isLoading}
              activeOpacity={0.85}
            >
              {isLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>SEND PASSWORD RESET LINK</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.backLink}
              onPress={() => setAuthView('options')}
            >
              <Text style={[styles.backLinkText, { color: colors.inkSecondary }]}>← Back to Options</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.formContainer}>
            <Text style={[styles.formTitle, { color: colors.inkPrimary }]}>Offline Ledger Mode</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, color: colors.inkPrimary }]}
              placeholder="Your Name or Business Name"
              placeholderTextColor={colors.inkTertiary}
              value={offlineName}
              onChangeText={setOfflineName}
            />
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: colors.brandPrimary }]}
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
              onPress={() => setAuthView('options')}
            >
              <Text style={[styles.backLinkText, { color: colors.inkSecondary }]}>← Back to Options</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Privacy Reassurance */}
        <View style={styles.trustFooter}>
          <Text style={styles.trustText}>🔒 ZERO SPAM SMS • 100% PRIVATE DATA</Text>
        </View>

        {/* Verified Creator Watermark Footer */}
        <CreatorBadge compact />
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
  bannerBox: {
    width: '100%',
    borderWidth: 1,
    borderRadius: theme.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  bannerText: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 17,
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
