/**
 * KhataCircle — First-Time User Onboarding Screen
 * Replaces traditional login/passwords with instant Local Identity creation:
 * 1. Prompts for mandatory Name / Business Name
 * 2. Selects profile type: Personal or Business
 * 3. Generates permanent internal UUID + short readable identifier (KC-XXXXXXX)
 * 4. Navigates directly into the workspace with zero friction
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
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { ProfileType } from '../types/index';
import { DecorativeCorner } from '../components/svg/DecorativeCorner';
import { KhataCircleLogo } from '../components/svg/KhataCircleLogo';
import { CreatorBadge } from '../components/CreatorBadge';
import { HandDrawnUnderline } from '../components/svg/HandDrawnUnderline';
import { theme } from '../utils/theme';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'Onboarding'>;

export const OnboardingScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { app, refreshProfile } = useApp();
  const insets = useSafeAreaInsets();

  const [name, setName] = useState('');
  const [profileType, setProfileType] = useState<ProfileType>('PERSONAL');
  const [isLoading, setIsLoading] = useState(false);

  const handleContinue = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert('Required', 'Please enter your Name or Business Name to continue.');
      return;
    }

    if (!app) return;

    setIsLoading(true);
    try {
      await app.profileRepo.createLocalIdentity({
        displayName: trimmed,
        profileType,
      });

      await refreshProfile();
      navigation.replace('MainTabs', { screen: 'Personal' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create local profile';
      Alert.alert('Error', msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          <DecorativeCorner variant="brand" size={140} position="top-right" />

          {/* Logo Mark */}
          <View style={styles.brandRow}>
            <KhataCircleLogo size={42} textSize={22} direction="row" />
          </View>

          {/* Title & Description */}
          <Text style={[styles.title, { fontFamily: theme.typography.fonts.headingBold }]}>
            Welcome to KhataCircle
          </Text>
          <HandDrawnUnderline width={190} height={9} style={{ marginTop: 2, marginBottom: 8 }} />
          <Text style={styles.subtitle}>
            Your personal ledger and shared expense manager.
          </Text>

          {/* Account Type Selector */}
          <View style={styles.typeSelectorRow}>
            <TouchableOpacity
              style={[
                styles.typeOption,
                profileType === 'PERSONAL' && styles.typeOptionActive,
              ]}
              onPress={() => setProfileType('PERSONAL')}
              activeOpacity={0.8}
            >
              <Text style={styles.typeEmoji}>👤</Text>
              <Text
                style={[
                  styles.typeLabel,
                  profileType === 'PERSONAL' && styles.typeLabelActive,
                ]}
              >
                Personal
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.typeOption,
                profileType === 'BUSINESS' && styles.typeOptionActive,
              ]}
              onPress={() => setProfileType('BUSINESS')}
              activeOpacity={0.8}
            >
              <Text style={styles.typeEmoji}>🏪</Text>
              <Text
                style={[
                  styles.typeLabel,
                  profileType === 'BUSINESS' && styles.typeLabelActive,
                ]}
              >
                Business / Store
              </Text>
            </TouchableOpacity>
          </View>

          {/* Name Input */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>NAME / BUSINESS NAME *</Text>
            <TextInput
              style={styles.textInput}
              placeholder={
                profileType === 'PERSONAL'
                  ? 'e.g. Rahul Sharma'
                  : 'e.g. Rahul General Store'
              }
              placeholderTextColor="#94A3B8"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleContinue}
            />
            <Text style={styles.hintText}>
              Examples: Rahul Sharma, Rahul General Store, ABC Electronics
            </Text>
          </View>

          {/* Continue CTA */}
          <TouchableOpacity
            style={[styles.continueBtn, !name.trim() && styles.continueBtnDisabled]}
            disabled={!name.trim() || isLoading}
            onPress={handleContinue}
            activeOpacity={0.85}
          >
            {isLoading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.continueBtnText}>Continue →</Text>
            )}
          </TouchableOpacity>

          {/* Privacy & Local-First Reassurance */}
          <View style={styles.privacyBadge}>
            <Text style={styles.privacyIcon}>🔒</Text>
            <Text style={styles.privacyText}>
              100% Local-first. No passwords or account registration required.
            </Text>
          </View>

          <CreatorBadge compact />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 4,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  logoBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EEF2FF',
    borderWidth: 1.5,
    borderColor: '#C7D2FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoSymbol: {
    fontSize: 24,
    color: '#4F46E5',
    fontWeight: '900',
  },
  appNamePill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  appNameText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#4F46E5',
    letterSpacing: 1.2,
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: -0.4,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '500',
    color: '#64748B',
    lineHeight: 20,
    marginBottom: 20,
  },
  typeSelectorRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 18,
  },
  typeOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 10,
  },
  typeOptionActive: {
    backgroundColor: '#EEF2FF',
    borderColor: '#4F46E5',
  },
  typeEmoji: {
    fontSize: 16,
  },
  typeLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
  },
  typeLabelActive: {
    color: '#4F46E5',
  },
  inputGroup: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: '#0F172A',
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    paddingHorizontal: 14,
    height: 48,
    fontSize: 15,
    fontWeight: '600',
    color: '#0F172A',
  },
  hintText: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#94A3B8',
    marginTop: 6,
  },
  continueBtn: {
    height: 50,
    borderRadius: 14,
    backgroundColor: '#4F46E5',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
    marginBottom: 16,
  },
  continueBtnDisabled: {
    backgroundColor: '#CBD5E1',
    shadowOpacity: 0,
    elevation: 0,
  },
  continueBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  privacyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  privacyIcon: {
    fontSize: 12,
  },
  privacyText: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#64748B',
    textAlign: 'center',
  },
});
