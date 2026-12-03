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
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { theme } from '../utils/theme';

type RouteProps = RouteProp<RootStackParamList, 'JoinCircle'>;
type NavProps = NativeStackNavigationProp<RootStackParamList>;

export const JoinCircleScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProps>();
  const { app, isOnline, colors } = useApp();

  const [code, setCode] = useState<string>(route.params?.initialCode || '');
  const [isValidating, setIsValidating] = useState<boolean>(false);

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

  const handleValidate = async () => {
    const raw = code.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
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
          style={[styles.btn, styles.btnPrimary, isValidating && styles.btnDisabled]}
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
      </ScrollView>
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
});
