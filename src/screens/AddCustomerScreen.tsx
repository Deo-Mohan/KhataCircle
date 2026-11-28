/**
 * KhataCircle — Add Customer Screen
 * Screen 7 specification: Customer name, phone, shop/business name,
 * and optional initial balance setting.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';
import { validateIndianPhoneNumber } from '../utils/phone';

export const AddCustomerScreen: React.FC = () => {
  const navigation = useNavigation();
  const { app, profile } = useApp();

  const [name, setName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [defaultShopName, setDefaultShopName] = useState('');
  const [initialBalanceType, setInitialBalanceType] = useState<'nil' | 'they_owe' | 'you_owe'>('nil');
  const [initialAmountStr, setInitialAmountStr] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSave = async () => {
    if (!app || !profile) return;
    if (!name.trim()) {
      Alert.alert('Required', 'Please enter customer or store name.');
      return;
    }

    const cleanPhone = phoneNumber.trim();
    let validatedPhone: string | undefined = undefined;
    if (cleanPhone) {
      const phoneRes = validateIndianPhoneNumber(cleanPhone);
      if (!phoneRes.isValid) {
        Alert.alert('Invalid Mobile Number', phoneRes.error || 'Please enter a valid 10-digit mobile number.');
        return;
      }
      validatedPhone = phoneRes.sanitizedPhone;
    }

    let initialBalance = 0;
    const parsed = parseFloat(initialAmountStr || '0') || 0;
    if (initialBalanceType !== 'nil') {
      if (parsed <= 0) {
        Alert.alert('Invalid Amount', 'Please enter an opening balance amount greater than zero.');
        return;
      }
      if (parsed > 10000000) {
        Alert.alert('Limit Exceeded', 'Opening balance cannot exceed ₹1,00,00,000.');
        return;
      }
      const rounded = Math.round(parsed * 100) / 100;
      initialBalance = initialBalanceType === 'they_owe' ? rounded : -rounded;
    }

    setIsLoading(true);
    try {
      await app.customerRepo.createCustomer({
        ownerProfileId: profile.id,
        name: name.trim(),
        phoneNumber: validatedPhone,
        defaultShopName: defaultShopName.trim() || undefined,
        initialBalance,
      });

      navigation.goBack();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create customer';
      Alert.alert('Error', msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <OfflineBanner />

      <Text style={styles.title}>Add Customer / Vendor</Text>
      <Text style={styles.subtitle}>
        Create a dedicated digital ledger to track money given and received.
      </Text>

      {/* Name */}
      <View style={styles.inputGroup}>
        <Text style={styles.label}>Name *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Ramesh Kumar, Gupta General Store"
          placeholderTextColor={theme.colors.light.inkTertiary}
          value={name}
          onChangeText={setName}
        />
      </View>

      {/* Phone Number */}
      <View style={styles.inputGroup}>
        <Text style={styles.label}>Phone Number (Optional)</Text>
        <TextInput
          style={styles.input}
          placeholder="+91 98765 43210"
          placeholderTextColor={theme.colors.light.inkTertiary}
          keyboardType="phone-pad"
          value={phoneNumber}
          onChangeText={setPhoneNumber}
        />
      </View>

      {/* Shop Name */}
      <View style={styles.inputGroup}>
        <Text style={styles.label}>Shop / Business Name (Optional)</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Daily Kirana & Spices"
          placeholderTextColor={theme.colors.light.inkTertiary}
          value={defaultShopName}
          onChangeText={setDefaultShopName}
        />
      </View>

      {/* Initial Balance */}
      <View style={styles.inputGroup}>
        <Text style={styles.label}>Opening Balance</Text>
        <View style={styles.radioRow}>
          <TouchableOpacity
            style={[styles.radioBtn, initialBalanceType === 'nil' && styles.radioBtnActive]}
            onPress={() => setInitialBalanceType('nil')}
          >
            <Text
              style={[
                styles.radioBtnText,
                initialBalanceType === 'nil' && styles.radioBtnTextActive,
              ]}
            >
              Nil (₹0)
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.radioBtn, initialBalanceType === 'they_owe' && styles.radioBtnActive]}
            onPress={() => setInitialBalanceType('they_owe')}
          >
            <Text
              style={[
                styles.radioBtnText,
                initialBalanceType === 'they_owe' && styles.radioBtnTextActive,
              ]}
            >
              They Owe You
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.radioBtn, initialBalanceType === 'you_owe' && styles.radioBtnActive]}
            onPress={() => setInitialBalanceType('you_owe')}
          >
            <Text
              style={[
                styles.radioBtnText,
                initialBalanceType === 'you_owe' && styles.radioBtnTextActive,
              ]}
            >
              You Owe Them
            </Text>
          </TouchableOpacity>
        </View>

        {initialBalanceType !== 'nil' && (
          <View style={styles.amountInputContainer}>
            <Text style={styles.currencyPrefix}>₹</Text>
            <TextInput
              style={styles.initialAmountInput}
              placeholder="0.00"
              placeholderTextColor={theme.colors.light.inkTertiary}
              keyboardType="numeric"
              value={initialAmountStr}
              onChangeText={setInitialAmountStr}
            />
          </View>
        )}
      </View>

      {/* Submit Button */}
      <TouchableOpacity
        style={[styles.saveBtn, (!name.trim() || isLoading) && styles.saveBtnDisabled]}
        disabled={!name.trim() || isLoading}
        onPress={handleSave}
        activeOpacity={0.8}
      >
        {isLoading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.saveBtnText}>Save Customer</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.light.canvas,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: theme.colors.light.inkPrimary,
  },
  subtitle: {
    fontSize: 13,
    color: theme.colors.light.inkSecondary,
    marginTop: 4,
    marginBottom: 20,
    lineHeight: 18,
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.light.inkPrimary,
    marginBottom: 6,
  },
  input: {
    backgroundColor: theme.colors.light.surface1,
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
    borderRadius: theme.radius.md,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 15,
    color: theme.colors.light.inkPrimary,
  },
  radioRow: {
    flexDirection: 'row',
    gap: 8,
  },
  radioBtn: {
    flex: 1,
    paddingVertical: 10,
    backgroundColor: theme.colors.light.surface1,
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
    borderRadius: theme.radius.md,
    alignItems: 'center',
  },
  radioBtnActive: {
    backgroundColor: theme.colors.light.brandTint,
    borderColor: theme.colors.light.brandPrimary,
  },
  radioBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.light.inkSecondary,
  },
  radioBtnTextActive: {
    color: theme.colors.light.brandPrimary,
  },
  amountInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.light.surface1,
    borderWidth: 1,
    borderColor: theme.colors.light.brandPrimary,
    borderRadius: theme.radius.md,
    paddingHorizontal: 14,
    height: 48,
    marginTop: 10,
  },
  currencyPrefix: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.colors.light.inkPrimary,
    marginRight: 6,
  },
  initialAmountInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.light.inkPrimary,
  },
  saveBtn: {
    height: theme.spacing.ctaHeight,
    backgroundColor: theme.colors.light.brandPrimary,
    borderRadius: theme.radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  saveBtnDisabled: {
    backgroundColor: theme.colors.light.borderStrong,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});

