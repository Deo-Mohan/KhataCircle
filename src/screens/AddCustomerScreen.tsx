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
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';
import { AvatarBadge } from '../components/AvatarBadge';
import { pickAvatarImage } from '../utils/imagePicker';
import { ChaiButton, ChaiInput } from '../components/chaiui';
import { CameraIcon } from '../components/svg/LedgerIcons';
import {
  validateRequiredText,
  validateOptionalPhone,
  validateAmountInput,
  findDuplicateCustomerByPhone,
} from '../utils/validators';

export const AddCustomerScreen: React.FC = () => {
  const navigation = useNavigation();
  const { app, profile, isDarkMode, colors } = useApp();

  const [name, setName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [defaultShopName, setDefaultShopName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(undefined);
  const [initialBalanceType, setInitialBalanceType] = useState<'nil' | 'they_owe' | 'you_owe'>('nil');
  const [initialAmountStr, setInitialAmountStr] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handlePickPhoto = async () => {
    const uri = await pickAvatarImage();
    if (uri) {
      setAvatarUrl(uri);
    }
  };

  const handlePhoneChange = async (val: string) => {
    setPhoneNumber(val);
    setPhoneError(null);
    setDuplicateWarning(null);
    if (app && profile && val.replace(/\D/g, '').length >= 10) {
      try {
        const existing = await app.customerRepo.getCustomers(profile.id);
        const dup = findDuplicateCustomerByPhone(existing, val);
        if (dup) {
          setDuplicateWarning(`Note: "${dup.name}" already uses this phone number.`);
        }
      } catch {
        // Ignore lookup error
      }
    }
  };

  const handleSave = async () => {
    if (!app || !profile || isLoading) return;

    const nameCheck = validateRequiredText(name, 'Customer name', 1, 100);
    if (!nameCheck.isValid) {
      setNameError(nameCheck.error || 'Customer name is required.');
      return;
    }
    setNameError(null);

    const phoneRes = validateOptionalPhone(phoneNumber);
    if (!phoneRes.isValid) {
      setPhoneError(phoneRes.error || 'Please enter a valid 10-digit mobile number.');
      return;
    }
    setPhoneError(null);
    const validatedPhone = phoneRes.sanitizedPhone;

    let initialBalance = 0;
    if (initialBalanceType !== 'nil') {
      const amountCheck = validateAmountInput(initialAmountStr, { label: 'Opening balance' });
      if (!amountCheck.isValid || amountCheck.numericValue === undefined) {
        setAmountError(amountCheck.error || 'Please enter a valid opening balance.');
        return;
      }
      setAmountError(null);
      const rounded = amountCheck.numericValue;
      initialBalance = initialBalanceType === 'they_owe' ? rounded : -rounded;
    } else {
      setAmountError(null);
    }

    setIsLoading(true);
    try {
      await app.customerRepo.createCustomer({
        ownerProfileId: profile.id,
        name: name.trim(),
        phoneNumber: validatedPhone,
        defaultShopName: defaultShopName.trim() || undefined,
        avatarUrl,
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
    <ScrollView
      style={[styles.container, { backgroundColor: colors.canvas }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <OfflineBanner />

      <Text style={[styles.title, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
        Add Customer / Vendor
      </Text>
      <Text style={[styles.subtitle, { color: colors.inkSecondary }]}>
        Create a dedicated digital ledger to track money given and received.
      </Text>

      {/* Customer Photo Picker */}
      <View style={styles.photoPickerRow}>
        <TouchableOpacity onPress={handlePickPhoto} activeOpacity={0.8} style={styles.photoTouchable}>
          <AvatarBadge
            name={name || 'C'}
            imageUrl={avatarUrl}
            size={64}
            borderRadius={32}
            isDarkMode={isDarkMode}
          />
          <View style={[styles.cameraPill, { backgroundColor: colors.brandPrimary }]}>
            <CameraIcon size={12} color="#FFFFFF" />
          </View>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <TouchableOpacity onPress={handlePickPhoto} activeOpacity={0.7}>
            <Text style={[styles.photoActionText, { color: colors.brandPrimary }]}>
              {avatarUrl ? 'Change Customer Photo' : 'Add Customer Photo (Optional)'}
            </Text>
          </TouchableOpacity>
          {avatarUrl ? (
            <TouchableOpacity onPress={() => setAvatarUrl(undefined)} activeOpacity={0.7}>
              <Text style={styles.removePhotoText}>Remove Photo</Text>
            </TouchableOpacity>
          ) : (
            <Text style={[styles.photoHintText, { color: colors.inkTertiary }]}>
              Tap to choose a photo from gallery
            </Text>
          )}
        </View>
      </View>

      {/* Name */}
      <ChaiInput
        label="Name *"
        placeholder="e.g. Ramesh Kumar, Gupta General Store"
        value={name}
        onChangeText={(t) => {
          setName(t);
          if (nameError) setNameError(null);
        }}
        error={nameError}
      />

      {/* Phone Number */}
      <ChaiInput
        label="Phone Number (Optional)"
        placeholder="+91 98765 43210"
        keyboardType="phone-pad"
        value={phoneNumber}
        onChangeText={handlePhoneChange}
        error={phoneError}
      />
      {!phoneError && duplicateWarning ? (
        <Text style={[styles.inlineWarningText, { marginTop: -8, marginBottom: 12 }]}>
          {duplicateWarning}
        </Text>
      ) : null}

      {/* Shop Name */}
      <ChaiInput
        label="Shop / Business Name (Optional)"
        placeholder="e.g. Daily Kirana & Spices"
        value={defaultShopName}
        onChangeText={setDefaultShopName}
      />

      {/* Initial Balance */}
      <View style={styles.inputGroup}>
        <Text style={[styles.label, { color: colors.inkSecondary }]}>Opening Balance</Text>
        <View style={styles.radioRow}>
          <TouchableOpacity
            style={[
              styles.radioBtn,
              { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
              initialBalanceType === 'nil' && {
                backgroundColor: colors.brandTint,
                borderColor: colors.brandPrimary,
              },
            ]}
            onPress={() => setInitialBalanceType('nil')}
          >
            <Text
              style={[
                styles.radioBtnText,
                { color: initialBalanceType === 'nil' ? colors.brandPrimary : colors.inkSecondary },
              ]}
            >
              Nil (₹0)
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.radioBtn,
              { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
              initialBalanceType === 'they_owe' && {
                backgroundColor: colors.brandTint,
                borderColor: colors.brandPrimary,
              },
            ]}
            onPress={() => setInitialBalanceType('they_owe')}
          >
            <Text
              style={[
                styles.radioBtnText,
                { color: initialBalanceType === 'they_owe' ? colors.brandPrimary : colors.inkSecondary },
              ]}
            >
              They Owe You
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.radioBtn,
              { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
              initialBalanceType === 'you_owe' && {
                backgroundColor: colors.brandTint,
                borderColor: colors.brandPrimary,
              },
            ]}
            onPress={() => setInitialBalanceType('you_owe')}
          >
            <Text
              style={[
                styles.radioBtnText,
                { color: initialBalanceType === 'you_owe' ? colors.brandPrimary : colors.inkSecondary },
              ]}
            >
              You Owe Them
            </Text>
          </TouchableOpacity>
        </View>

        {initialBalanceType !== 'nil' && (
          <>
            <View
              style={[
                styles.amountInputContainer,
                { backgroundColor: colors.surface1, borderColor: amountError ? '#EF4444' : colors.brandPrimary },
              ]}
            >
              <Text style={[styles.currencyPrefix, { color: colors.inkPrimary }]}>₹</Text>
              <TextInput
                style={[styles.initialAmountInput, { color: colors.inkPrimary }]}
                placeholder="0.00"
                placeholderTextColor={colors.inkTertiary}
                keyboardType="numeric"
                value={initialAmountStr}
                onChangeText={(t) => {
                  setInitialAmountStr(t);
                  if (amountError) setAmountError(null);
                }}
              />
            </View>
            {amountError ? <Text style={styles.inlineErrorText}>{amountError}</Text> : null}
          </>
        )}
      </View>

      {/* Submit Button */}
      <ChaiButton
        title="Save Customer"
        size="lg"
        onPress={handleSave}
        disabled={!name.trim()}
        isLoading={isLoading}
        style={{ marginTop: 12 }}
      />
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
  photoPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 20,
  },
  photoTouchable: {
    position: 'relative',
  },
  cameraPill: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  cameraPillText: {
    fontSize: 11,
  },
  photoActionText: {
    fontSize: 14,
    fontWeight: '700',
  },
  removePhotoText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#EF4444',
    marginTop: 4,
  },
  photoHintText: {
    fontSize: 12,
    marginTop: 2,
  },
  inputError: {
    borderColor: '#EF4444',
  },
  inlineErrorText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 5,
  },
  inlineWarningText: {
    color: '#D97706',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 5,
  },
});

