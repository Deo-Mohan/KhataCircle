/**
 * KhataCircle — Add Group Expense Screen
 * Screens 17 & 18 specification: Add shared expense with Equal, Percentage,
 * and Custom split engines, all members checked by default, real-time split preview.
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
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
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import * as DocumentPicker from 'expo-document-picker';
import { runWithoutAutoLock } from '../utils/appLockGuard';
import { pickCompressedReceiptImage, formatReceiptFileName } from '../utils/imagePicker';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { PastelBackdrop } from '../components/PastelBackdrop';
import { GroupMember, SplitType } from '../types/index';
import { ExpenseSplitEngine, SplitCalculationResult } from '../services/ExpenseSplitEngine';
import { formatCurrency } from '../utils/money';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { CalendarPicker } from '../components/CalendarPicker';
import { TimePickerModal } from '../components/TimePickerModal';
import { AttachmentPreviewModal, PreviewableAttachment } from '../components/AttachmentPreviewModal';
import { dataEventHub } from '../core/DataEventHub';
import { FrequentNoteSuggestions } from '../components/FrequentNoteSuggestions';
import { FrequentAmountSuggestions } from '../components/FrequentAmountSuggestions';
import { FrequentNoteSuggestion, FrequentAmountSuggestion } from '../services/NoteSuggestionService';
import {
  PaymentAppSelector,
  PaymentAppId,
  extractTransactionMetaFromNote,
  applyTransactionMetaToNote,
} from '../components/PaymentAppSelector';
import { isWithinDuplicateWindow, confirmDuplicateEntry } from '../utils/duplicateGuard';

type RouteProps = RouteProp<RootStackParamList, 'AddGroupExpense'>;

interface PendingAttachment {
  id?: string;
  localUri: string;
  mimeType: string;
  fileName: string;
  fileSize?: number;
}

export const GroupExpenseScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation();
  const { groupId, cycleId, editExpenseId } = route.params;
  const isEditMode = Boolean(editExpenseId);
  const { app, profile, colors, isDarkMode, themeMode } = useApp();

  const [members, setMembers] = useState<GroupMember[]>([]);
  const [totalAmountStr, setTotalAmountStr] = useState('');
  const [description, setDescription] = useState('');
  const [expenseDate, setExpenseDate] = useState<Date>(new Date());
  const [payerId, setPayerId] = useState<string>('');
  const [shopName, setShopName] = useState('');
  const [locationAddress, setLocationAddress] = useState('');
  const [category, setCategory] = useState<string>('Other');
  const [paymentApp, setPaymentApp] = useState<PaymentAppId | null>(null);
  const [splitType, setSplitType] = useState<SplitType>('equal');

  // Participants selection (all selected by default)
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<string>>(new Set());

  // Split-specific custom inputs
  const [percentageMap, setPercentageMap] = useState<Map<string, string>>(new Map());
  const [customAmountMap, setCustomAmountMap] = useState<Map<string, string>>(new Map());
  const [extraSplitMode, setExtraSplitMode] = useState<'none' | 'shares' | 'adjustment'>('none');
  const [sharesMap, setSharesMap] = useState<Map<string, string>>(new Map());
  const [adjustmentMap, setAdjustmentMap] = useState<Map<string, string>>(new Map());

  // Itemized bill split mode (saved as 'custom' splitType with pro-rated tax/delivery)
  const [isItemizedMode, setIsItemizedMode] = useState(false);
  const [billItems, setBillItems] = useState<
    Array<{ id: string; name: string; amount: string; assignedMemberIds: string[] }>
  >([]);
  const [extraChargesStr, setExtraChargesStr] = useState('');
  const [discountStr, setDiscountStr] = useState('');

  // Date picker toggle & attachments
  const [showCalendar, setShowCalendar] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [deletedAttachmentIds, setDeletedAttachmentIds] = useState<string[]>([]);
  const [hadInitialAttachments, setHadInitialAttachments] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<PreviewableAttachment | null>(null);

  // Mandatory note/description highlight & direct scroll refs
  const [descriptionError, setDescriptionError] = useState(false);
  const scrollViewRef = useRef<any>(null);
  const descriptionInputRef = useRef<any>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [noteSuggestions, setNoteSuggestions] = useState<FrequentNoteSuggestion[]>([]);
  const [amountSuggestions, setAmountSuggestions] = useState<FrequentAmountSuggestion[]>([]);

  const imageCount = attachments.filter((a) => a.mimeType.startsWith('image/')).length;
  const pdfCount = attachments.filter((a) => a.mimeType === 'application/pdf').length;

  const handlePickImage = async () => {
    if (imageCount >= 2) {
      Alert.alert('Limit Reached', 'You can attach up to 2 images per transaction.');
      return;
    }
    try {
      const receiptName = formatReceiptFileName(description, expenseDate, imageCount + 1);
      const picked = await pickCompressedReceiptImage(receiptName);
      if (picked) {
        setAttachments((prev) => [
          ...prev,
          {
            localUri: picked.localUri,
            mimeType: picked.mimeType,
            fileName: picked.fileName,
            fileSize: picked.fileSize,
          },
        ]);
      }
    } catch (err) {
      console.warn('Image picker error:', err);
    }
  };

  const handlePickPdf = async () => {
    if (pdfCount >= 1) {
      Alert.alert('Limit Reached', 'You can attach up to 1 PDF document per transaction.');
      return;
    }
    try {
      const res = await runWithoutAutoLock(() =>
        DocumentPicker.getDocumentAsync({
          type: 'application/pdf',
          copyToCacheDirectory: true,
        })
      );
      if (!res.canceled && res.assets && res.assets[0]) {
        const asset = res.assets[0];
        setAttachments((prev) => [
          ...prev,
          {
            localUri: asset.uri,
            mimeType: 'application/pdf',
            fileName: asset.name || 'Invoice Document.pdf',
            fileSize: asset.size,
          },
        ]);
      }
    } catch (err) {
      console.warn('PDF picker error:', err);
    }
  };

  const handleRemoveAttachment = (index: number) => {
    const item = attachments[index];
    if (item && item.id) {
      setDeletedAttachmentIds((prev) => [...prev, item.id!]);
    }
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  useEffect(() => {
    async function loadInitialData() {
      if (!app) return;
      try {
        const [groupMembers, frequentNotes, frequentAmounts] = await Promise.all([
          app.groupRepo.getMembers(groupId, 'accepted'),
          app.noteSuggestionService.getGroupNoteSuggestions(3),
          app.noteSuggestionService.getGroupAmountSuggestions(3),
        ]);
        setMembers(groupMembers);
        setNoteSuggestions(frequentNotes);
        setAmountSuggestions(frequentAmounts);

        if (editExpenseId) {
          // Pre-load existing expense to edit
          const existingData = await app.expenseRepo.getExpenseById(editExpenseId);
          if (existingData) {
            setTotalAmountStr(existingData.expense.totalAmount.toString());
            const parsedDesc = extractTransactionMetaFromNote(existingData.expense.description);
            setPaymentApp(parsedDesc.paymentApp);
            setDescription(parsedDesc.cleanText);
            setExpenseDate(new Date(existingData.expense.expenseDate));
            setPayerId(existingData.expense.payerProfileId);
            setShopName(existingData.expense.shopBusinessName || '');
            setLocationAddress(existingData.expense.locationAddress || '');
            setCategory(existingData.expense.category || 'Other');
            setSplitType(existingData.expense.splitType);

            const partIds = new Set(existingData.participants.map((p) => p.profileId));
            setSelectedMemberIds(partIds);

            // Load existing receipts
            const atts = await app.attachmentRepo.getAttachmentsForEntity(editExpenseId);
            if (atts && atts.length > 0) {
              setHadInitialAttachments(true);
              setAttachments(
                atts.map((a) => ({
                  id: a.id,
                  localUri: a.localUri,
                  mimeType: a.mimeType,
                  fileName: a.mimeType === 'application/pdf' ? 'Invoice Document.pdf' : 'Receipt Image.jpg',
                  fileSize: a.fileSize,
                }))
              );
            }
          }
        } else {
          // Default split method from user profile preference
          if (profile?.defaultSplitMethod) {
            const pref = profile.defaultSplitMethod;
            if (pref === 'itemized') {
              setSplitType('custom');
              setIsItemizedMode(true);
              setExtraSplitMode('none');
            } else if (pref === 'shares') {
              setSplitType('custom');
              setExtraSplitMode('shares');
              setIsItemizedMode(false);
            } else if (pref === 'adjustment') {
              setSplitType('custom');
              setExtraSplitMode('adjustment');
              setIsItemizedMode(false);
            } else {
              setSplitType(pref);
              setIsItemizedMode(false);
              setExtraSplitMode('none');
            }
          }

          // Default selection for new expense: Select all members
          const allIds = new Set(groupMembers.map((m) => m.userId || m.profileId || m.userEmail));
          setSelectedMemberIds(allIds);

          // Default payer to current user if a member, otherwise first member
          if (profile) {
            const isUserMember = groupMembers.some(
              (m) => m.userId === profile.id || m.profileId === profile.id
            );
            if (isUserMember) {
              setPayerId(profile.id);
            } else if (groupMembers[0]) {
              setPayerId(groupMembers[0].userId || groupMembers[0].profileId || '');
            }
          }
        }
      } catch (err) {
        console.warn('Failed to load group expense data:', err);
      } finally {
        setIsLoading(false);
      }
    }
    void loadInitialData();
  }, [app, groupId, profile, editExpenseId]);

  const toggleParticipant = (memberId: string) => {
    const updated = new Set(selectedMemberIds);
    if (updated.has(memberId)) {
      if (updated.size <= 1) {
        Alert.alert('Notice', 'At least one participant must be included in the expense.');
        return;
      }
      updated.delete(memberId);
    } else {
      updated.add(memberId);
    }
    setSelectedMemberIds(updated);
  };

  const parsedAmount = parseFloat(totalAmountStr || '0') || 0;

  // Real-time custom split calculations & allocation trackers
  const customAllocatedSum = useMemo(() => {
    let sum = 0;
    for (const [id, valStr] of customAmountMap.entries()) {
      if (selectedMemberIds.has(id)) {
        sum += parseFloat(valStr || '0') || 0;
      }
    }
    return Math.round(sum * 100) / 100;
  }, [customAmountMap, selectedMemberIds]);

  const customRemaining = Math.max(0, Math.round((parsedAmount - customAllocatedSum) * 100) / 100);

  const percentageAllocatedSum = useMemo(() => {
    let sum = 0;
    for (const [id, valStr] of percentageMap.entries()) {
      if (selectedMemberIds.has(id)) {
        const val = parseFloat(valStr);
        if (!isNaN(val) && val > 0) sum += val;
      }
    }
    return Math.round(sum * 100) / 100;
  }, [percentageMap, selectedMemberIds]);

  const percentageRemaining = Math.round((100 - percentageAllocatedSum) * 100) / 100;

  /**
   * Enforces that in custom split method, a user cannot enter more than the total expense amount set.
   * Clamps individual inputs so they cannot exceed the total amount or remaining unallocated balance.
   */
  const handleCustomAmountChange = (mId: string, val: string) => {
    if (parsedAmount <= 0) {
      Alert.alert(
        'Expense Amount Required',
        'Please enter the total expense amount first before setting custom participant amounts.'
      );
      return;
    }

    // Sanitize to numbers and single decimal point
    const cleaned = val.replace(/[^0-9.]/g, '');
    const parts = cleaned.split('.');
    const sanitized = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : cleaned;

    if (sanitized === '') {
      const next = new Map(customAmountMap);
      next.set(mId, '');
      setCustomAmountMap(next);
      return;
    }

    const numVal = parseFloat(sanitized);
    if (!isNaN(numVal)) {
      // Calculate amount already allocated to OTHER checked members
      let otherSum = 0;
      for (const [id, valStr] of customAmountMap.entries()) {
        if (id !== mId && selectedMemberIds.has(id)) {
          otherSum += parseFloat(valStr || '0') || 0;
        }
      }

      // Max allowed for this participant so sum never exceeds total amount set
      const maxAllowed = Math.max(0, Math.round((parsedAmount - otherSum) * 100) / 100);

      // Strictly clamp: cannot add more than the total amount set
      if (numVal > maxAllowed) {
        const next = new Map(customAmountMap);
        next.set(mId, maxAllowed > 0 ? maxAllowed.toString() : '0');
        setCustomAmountMap(next);
        return;
      }
    }

    const next = new Map(customAmountMap);
    next.set(mId, sanitized);
    setCustomAmountMap(next);
  };

  // Calculate split preview dynamically
  const splitResult: { result: SplitCalculationResult | null; error: string | null } = useMemo(() => {
    if (isItemizedMode) {
      if (billItems.length === 0) {
        return { result: null, error: null };
      }
      const hasAnyPositive = billItems.some((item) => (parseFloat(item.amount) || 0) > 0);
      if (!hasAnyPositive) {
        return { result: null, error: null };
      }
      try {
        const res = ExpenseSplitEngine.calculateItemizedSplit({
          items: billItems.map((item) => ({
            name: item.name.trim() || 'Item',
            amountRupees: parseFloat(item.amount) || 0,
            assignedProfileIds: item.assignedMemberIds,
          })),
          extraChargesRupees: parseFloat(extraChargesStr) || 0,
          discountRupees: parseFloat(discountStr) || 0,
          payerProfileId: payerId,
        });
        return { result: res, error: null };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Invalid itemized split';
        return { result: null, error: msg };
      }
    }

    if (parsedAmount <= 0 || selectedMemberIds.size === 0) {
      return { result: null, error: null };
    }

    const participantIds = Array.from(selectedMemberIds);

    try {
      if (extraSplitMode === 'shares') {
        const participantsWithShares = participantIds.map((pId) => ({
          profileId: pId,
          shares: Math.max(0, parseFloat(sharesMap.get(pId) ?? '1') || 0),
        }));
        const res = ExpenseSplitEngine.calculateSharesSplit({
          totalAmountRupees: parsedAmount,
          participantsWithShares,
          payerProfileId: payerId,
        });
        return { result: res, error: null };
      }

      if (extraSplitMode === 'adjustment') {
        const participantsWithAdjustments = participantIds.map((pId) => ({
          profileId: pId,
          adjustmentRupees: parseFloat(adjustmentMap.get(pId) || '0') || 0,
        }));
        const res = ExpenseSplitEngine.calculateAdjustmentSplit({
          totalAmountRupees: parsedAmount,
          participantsWithAdjustments,
          payerProfileId: payerId,
        });
        return { result: res, error: null };
      }

      if (splitType === 'equal') {
        const res = ExpenseSplitEngine.calculateEqualSplit({
          totalAmountRupees: parsedAmount,
          participantProfileIds: participantIds,
          payerProfileId: payerId,
        });
        return { result: res, error: null };
      }

      if (splitType === 'percentage') {
        const participantsWithPercentages = participantIds.map((pId) => ({
          profileId: pId,
          percentage: parseFloat(percentageMap.get(pId) || '0') || 0,
        }));
        const res = ExpenseSplitEngine.calculatePercentageSplit({
          totalAmountRupees: parsedAmount,
          participantsWithPercentages,
          payerProfileId: payerId,
        });
        return { result: res, error: null };
      }

      if (splitType === 'custom') {
        const participantsWithAmounts = participantIds.map((pId) => ({
          profileId: pId,
          amountRupees: parseFloat(customAmountMap.get(pId) || '0') || 0,
        }));
        const res = ExpenseSplitEngine.calculateCustomSplit({
          totalAmountRupees: parsedAmount,
          participantsWithAmounts,
          payerProfileId: payerId,
        });
        return { result: res, error: null };
      }

      return { result: null, error: 'Unknown split type' };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid split calculation';
      return { result: null, error: msg };
    }
  }, [
    isItemizedMode,
    billItems,
    extraChargesStr,
    discountStr,
    parsedAmount,
    selectedMemberIds,
    splitType,
    extraSplitMode,
    payerId,
    percentageMap,
    customAmountMap,
    sharesMap,
    adjustmentMap,
  ]);

  const effectiveTotalAmount = isItemizedMode
    ? splitResult.result?.totalAmountRupees || 0
    : parsedAmount;

  const handleSaveExpense = async () => {
    if (!app || !profile || isSaving) return;
    if (effectiveTotalAmount <= 0 || effectiveTotalAmount > 10_000_000) {
      Alert.alert(
        'Required',
        isItemizedMode
          ? 'Please enter valid itemized bill amounts.'
          : 'Please enter a valid expense amount (up to ₹1,00,00,000).'
      );
      scrollViewRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    if (!description.trim()) {
      setDescriptionError(true);
      descriptionInputRef.current?.focus();
      scrollViewRef.current?.scrollTo({ y: 60, animated: true });
      return;
    }
    if (!payerId) {
      Alert.alert('Required', 'Please select who paid for this expense.');
      return;
    }
    if (!splitResult.result) {
      Alert.alert('Split Error', splitResult.error || 'Please correct the split values.');
      return;
    }

    if (!isEditMode) {
      try {
        const lastExp = await app.db.get<{ total_amount: number; description: string; created_at: string }>(
          `SELECT total_amount, description, created_at
           FROM expenses
           WHERE cycle_id = ? AND (is_deleted IS NULL OR is_deleted = 0)
           ORDER BY created_at DESC
           LIMIT 1`,
          [cycleId]
        );
        if (
          lastExp &&
          Math.abs(Number(lastExp.total_amount) - effectiveTotalAmount) < 0.01 &&
          isWithinDuplicateWindow(lastExp.created_at)
        ) {
          const cleanPrevDesc = extractTransactionMetaFromNote(lastExp.description).cleanText || lastExp.description;
          const proceed = await confirmDuplicateEntry(
            'Possible Duplicate Expense',
            `An expense of ₹${effectiveTotalAmount.toLocaleString('en-IN')} ("${cleanPrevDesc}") was already added to this circle just now. Save anyway?`
          );
          if (!proceed) return;
        }
      } catch {
        // Proceed if check fails
      }
    }

    setIsSaving(true);
    try {
      const participantShares = splitResult.result.participants.map((p) => ({
        profileId: p.profileId,
        allocatedShare: p.shareRupees,
        isManualOverride: splitType !== 'equal',
      }));

      const finalDescription = applyTransactionMetaToNote(description, paymentApp, null);

      if (isEditMode && editExpenseId) {
        // Did user delete any attached bill or receipt?
        const billsDeleted = hadInitialAttachments && (deletedAttachmentIds.length > 0 || attachments.length === 0);

        await app.expenseRepo.updateExpense(editExpenseId, {
          totalAmount: effectiveTotalAmount,
          description: finalDescription,
          expenseDate: expenseDate.toISOString(),
          payerProfileId: payerId,
          shopBusinessName: shopName.trim() || undefined,
          category,
          participantProfileIds: splitResult.result.participants.map((p) => p.profileId),
          participantsWithShares: participantShares,
          billsDeleted,
        });

        // Delete removed attachments
        for (const delId of deletedAttachmentIds) {
          try {
            await app.attachmentRepo.deleteAttachment(delId);
          } catch (e) {
            console.warn('Failed to delete attachment:', e);
          }
        }

        // Add any newly added attachments
        for (const att of attachments) {
          if (!att.id) {
            await app.attachmentRepo.saveAttachment({
              parentEntityType: 'group_expense',
              parentEntityId: editExpenseId,
              localUri: att.localUri,
              mimeType: att.mimeType,
              fileSize: att.fileSize || 0,
            });
          }
        }
      } else {
        const { expense: newExpense } = await app.expenseRepo.createExpense({
          cycleId,
          payerProfileId: payerId,
          totalAmount: effectiveTotalAmount,
          description: finalDescription,
          expenseDate: expenseDate.toISOString(),
          shopBusinessName: shopName.trim() || undefined,
          locationAddress: locationAddress.trim() || undefined,
          category,
          splitType,
          participantsWithShares: participantShares,
        });

        // Save any attachments linked to this group expense
        for (const att of attachments) {
          await app.attachmentRepo.saveAttachment({
            parentEntityType: 'group_expense',
            parentEntityId: newExpense.id,
            localUri: att.localUri,
            mimeType: att.mimeType,
            fileSize: att.fileSize || 0,
          });
        }
      }

      dataEventHub.emit('transaction:added_toast', {
        name: isEditMode ? 'Expense Updated' : 'Expense Logged',
        description: `₹${parsedAmount.toLocaleString('en-IN')} · ${description.trim()}`,
        icon: '🧾',
        color: '#1E86FF',
        time: 'Just now',
      });

      navigation.goBack();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to save expense';
      Alert.alert('Error', message);
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.canvas, paddingTop: 12 }]}>
        <LoadingSkeleton count={4} isDarkMode={isDarkMode} themeMode={themeMode} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <PastelBackdrop />
      <ScrollView
        ref={scrollViewRef}
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <OfflineBanner />

      <Text style={[styles.screenTitle, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
        {isEditMode ? 'Edit Group Expense' : 'Add Group Expense'}
      </Text>

      {/* Amount Input */}
      <View style={styles.inputGroup}>
        <Text style={[styles.label, { color: colors.inkSecondary }]}>Amount (₹) *</Text>
        <TextInput
          style={[
            styles.amountInput,
            {
              backgroundColor: colors.surface1,
              borderColor: colors.borderSubtle,
              color: colors.inkPrimary,
              fontFamily: theme.typography.fonts.headingBold,
            },
          ]}
          placeholder="0.00"
          placeholderTextColor={colors.inkTertiary}
          keyboardType="numeric"
          value={totalAmountStr}
          onChangeText={setTotalAmountStr}
        />
        <FrequentAmountSuggestions
          suggestions={amountSuggestions}
          currentAmountStr={totalAmountStr}
          onSelect={(amt) => setTotalAmountStr(String(amt))}
        />
      </View>

      {/* Description / Note (Mandatory with focus & visual highlight) */}
      <View style={styles.inputGroup}>
        <View style={styles.labelRow}>
          <Text style={[styles.label, { color: colors.inkSecondary }, descriptionError && styles.labelMandatoryError]}>
            Description / Note *
          </Text>
          {descriptionError && (
            <View style={styles.mandatoryBadge}>
              <Text style={styles.mandatoryBadgeText}>Mandatory Field</Text>
            </View>
          )}
        </View>
        <TextInput
          ref={descriptionInputRef}
          style={[
            styles.input,
            { backgroundColor: colors.surface1, borderColor: colors.borderSubtle, color: colors.inkPrimary },
            descriptionError && styles.inputMandatoryError,
          ]}
          placeholder="e.g. Groceries at Nature's Basket, Dinner"
          placeholderTextColor={descriptionError ? '#EF4444' : colors.inkTertiary}
          value={description}
          onChangeText={(val) => {
            setDescription(val);
            if (descriptionError && val.trim().length > 0) {
              setDescriptionError(false);
            }
          }}
        />
        <FrequentNoteSuggestions
          suggestions={noteSuggestions}
          currentValue={description}
          onSelect={(suggested) => {
            setDescription(suggested);
            if (descriptionError) {
              setDescriptionError(false);
            }
          }}
        />
        {descriptionError && (
          <Text style={styles.mandatoryHintText}>
            ⚠️ Description / Note is mandatory. Please enter a note to save this expense.
          </Text>
        )}
      </View>

      {/* Expense Category Selector */}
      <View style={styles.inputGroup}>
        <Text style={[styles.label, { color: colors.inkSecondary }]}>Category</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
          {[
            { key: 'Food', icon: '🍔' },
            { key: 'Travel', icon: '🚕' },
            { key: 'Stay', icon: '🏨' },
            { key: 'Shopping', icon: '🛍️' },
            { key: 'Utilities', icon: '💡' },
            { key: 'Entertainment', icon: '🎬' },
            { key: 'Other', icon: '✨' },
          ].map((cat) => {
            const active = category === cat.key;
            return (
              <TouchableOpacity
                key={cat.key}
                onPress={() => setCategory(cat.key)}
                activeOpacity={0.75}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 20,
                  borderWidth: 1,
                  backgroundColor: active ? colors.brandTint : colors.surface1,
                  borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                }}
              >
                <Text style={{ fontSize: 13 }}>{cat.icon}</Text>
                <Text
                  style={{
                    fontSize: 12.5,
                    fontWeight: active ? '700' : '600',
                    color: active ? colors.brandPrimary : colors.inkSecondary,
                  }}
                >
                  {cat.key}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Expense Date Selector (Collapsible Calendar) */}
      <View style={styles.inputGroup}>
        <View style={styles.cardHeaderRow}>
          <Text style={[styles.label, { color: colors.inkSecondary }]}>Expense Date</Text>
          <TouchableOpacity
            onPress={() => setShowCalendar((prev) => !prev)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={[styles.toggleCalendarLink, { color: colors.brandPrimary }]}>
              {showCalendar ? 'Close Calendar ▴' : 'Change Date ▾'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Compact Date & Time Row */}
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 10 }}>
          <TouchableOpacity
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: colors.surface1,
              borderColor: colors.borderSubtle,
              borderWidth: 1,
              borderRadius: 12,
              paddingHorizontal: 12,
              paddingVertical: 10,
            }}
            onPress={() => setShowCalendar((prev) => !prev)}
            activeOpacity={0.7}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <Text style={{ fontSize: 15 }}>📅</Text>
              <Text style={[styles.dateBarValueText, { color: colors.inkPrimary }]} numberOfLines={1}>
                {expenseDate.toLocaleDateString('en-IN', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </Text>
            </View>
            <Text style={[styles.dateBarChevron, { color: colors.inkTertiary }]}>{showCalendar ? '▴' : '▾'}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              backgroundColor: colors.surface1,
              borderColor: colors.borderSubtle,
              borderWidth: 1,
              borderRadius: 12,
              paddingHorizontal: 12,
              paddingVertical: 10,
            }}
            onPress={() => setShowTimePicker(true)}
            activeOpacity={0.7}
          >
            <Text style={{ fontSize: 14 }}>🕒</Text>
            <Text style={{ fontSize: 13, fontWeight: '700', color: colors.inkPrimary }}>
              {expenseDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
            </Text>
          </TouchableOpacity>
        </View>

        <TimePickerModal
          visible={showTimePicker}
          value={expenseDate}
          onConfirm={setExpenseDate}
          onClose={() => setShowTimePicker(false)}
        />

        {/* Quick Preset Chips */}
        <View style={styles.dateChipsRow}>
          <TouchableOpacity
            style={[
              styles.quickDateChip,
              { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
              expenseDate.toDateString() === new Date().toDateString() && {
                backgroundColor: colors.brandTint,
                borderColor: colors.brandPrimary,
              },
            ]}
            onPress={() => {
              setExpenseDate(new Date());
              setShowCalendar(false);
            }}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.quickDateChipText,
                { color: colors.inkSecondary },
                expenseDate.toDateString() === new Date().toDateString() && {
                  color: colors.brandPrimary,
                  fontWeight: '700',
                },
              ]}
            >
              Today
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.quickDateChip,
              { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
              (() => {
                const y = new Date();
                y.setDate(y.getDate() - 1);
                return expenseDate.toDateString() === y.toDateString();
              })() && { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary },
            ]}
            onPress={() => {
              const y = new Date();
              y.setDate(y.getDate() - 1);
              setExpenseDate(y);
              setShowCalendar(false);
            }}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.quickDateChipText,
                { color: colors.inkSecondary },
                (() => {
                  const y = new Date();
                  y.setDate(y.getDate() - 1);
                  return expenseDate.toDateString() === y.toDateString();
                })() && { color: colors.brandPrimary, fontWeight: '700' },
              ]}
            >
              Yesterday
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.quickDateChip,
              { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
              showCalendar && { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary },
            ]}
            onPress={() => setShowCalendar((prev) => !prev)}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.quickDateChipText,
                { color: colors.inkSecondary },
                showCalendar && { color: colors.brandPrimary, fontWeight: '700' },
              ]}
            >
              {showCalendar ? 'Close ▴' : 'Custom ▾'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Render CalendarPicker ONLY when opened */}
        {showCalendar && (
          <View style={styles.collapsibleCalendarBox}>
            <CalendarPicker
              selectedDate={expenseDate}
              onSelectDate={(d) => {
                setExpenseDate(d);
                setShowCalendar(false);
              }}
              onClose={() => setShowCalendar(false)}
            />
          </View>
        )}
      </View>

      {/* Payer Selector */}
      <View style={styles.inputGroup}>
        <Text style={[styles.label, { color: colors.inkSecondary }]}>Paid by *</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.horizontalScroll}>
          {members.map((m, mIdx) => {
            const mId = m.userId || m.profileId || m.userEmail;
            const isSelected = payerId === mId;
            return (
              <TouchableOpacity
                key={m.id ? `payer_${m.id}` : `payer_idx_${mIdx}_${m.userEmail}`}
                style={[
                  styles.payerChip,
                  { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
                  isSelected && { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
                ]}
                onPress={() => setPayerId(mId)}
              >
                <Text
                  style={[
                    styles.payerChipText,
                    { color: colors.inkPrimary },
                    isSelected && styles.payerChipTextSelected,
                  ]}
                >
                  {m.displayName || m.userEmail} {m.userId === profile?.id ? '(You)' : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Payment App / Method Selector */}
      <PaymentAppSelector
        selectedApp={paymentApp}
        onSelect={setPaymentApp}
        label="Paid Via App"
      />

      {/* Shop & Location */}
      <View style={styles.rowTwoCols}>
        <View style={[styles.inputGroup, { flex: 1 }]}>
          <Text style={[styles.label, { color: colors.inkSecondary }]}>Shop / Store</Text>
          <TextInput
            style={[
              styles.input,
              { backgroundColor: colors.surface1, borderColor: colors.borderSubtle, color: colors.inkPrimary },
            ]}
            placeholder="Store name"
            placeholderTextColor={colors.inkTertiary}
            value={shopName}
            onChangeText={setShopName}
          />
        </View>
        <View style={[styles.inputGroup, { flex: 1 }]}>
          <Text style={[styles.label, { color: colors.inkSecondary }]}>Location</Text>
          <TextInput
            style={[
              styles.input,
              { backgroundColor: colors.surface1, borderColor: colors.borderSubtle, color: colors.inkPrimary },
            ]}
            placeholder="e.g. Indiranagar"
            placeholderTextColor={colors.inkTertiary}
            value={locationAddress}
            onChangeText={setLocationAddress}
          />
        </View>
      </View>

      {/* Split Method Tabs */}
      <View style={styles.inputGroup}>
        <Text style={[styles.label, { color: colors.inkPrimary }]}>Split Method</Text>
        <View
          style={[
            styles.splitTypeRow,
            { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
          ]}
        >
          <TouchableOpacity
            style={[
              styles.splitTab,
              !isItemizedMode && extraSplitMode === 'none' && splitType === 'equal' && [styles.splitTabActive, { backgroundColor: colors.surface1 }],
            ]}
            onPress={() => {
              setIsItemizedMode(false);
              setExtraSplitMode('none');
              setSplitType('equal');
            }}
            activeOpacity={0.75}
          >
            <Text
              style={[
                styles.splitTabText,
                { color: colors.inkSecondary },
                !isItemizedMode && extraSplitMode === 'none' && splitType === 'equal' && { color: colors.brandPrimary, fontWeight: '700' },
              ]}
              numberOfLines={1}
            >
              Equal
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.splitTab,
              !isItemizedMode && extraSplitMode === 'none' && splitType === 'percentage' && [styles.splitTabActive, { backgroundColor: colors.surface1 }],
            ]}
            onPress={() => {
              setIsItemizedMode(false);
              setExtraSplitMode('none');
              setSplitType('percentage');
            }}
            activeOpacity={0.75}
          >
            <Text
              style={[
                styles.splitTabText,
                { color: colors.inkSecondary },
                !isItemizedMode && extraSplitMode === 'none' && splitType === 'percentage' && { color: colors.brandPrimary, fontWeight: '700' },
              ]}
              numberOfLines={1}
            >
              % Split
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.splitTab,
              !isItemizedMode && extraSplitMode === 'none' && splitType === 'custom' && [styles.splitTabActive, { backgroundColor: colors.surface1 }],
            ]}
            onPress={() => {
              setIsItemizedMode(false);
              setExtraSplitMode('none');
              setSplitType('custom');
            }}
            activeOpacity={0.75}
          >
            <Text
              style={[
                styles.splitTabText,
                { color: colors.inkSecondary },
                !isItemizedMode && extraSplitMode === 'none' && splitType === 'custom' && { color: colors.brandPrimary, fontWeight: '700' },
              ]}
              numberOfLines={1}
            >
              Custom
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.splitTab,
              isItemizedMode && [styles.splitTabActive, { backgroundColor: colors.surface1 }],
            ]}
            onPress={() => {
              setIsItemizedMode(true);
              setExtraSplitMode('none');
              setSplitType('custom');
              if (billItems.length === 0) {
                setBillItems([
                  {
                    id: `item_${Date.now()}`,
                    name: '',
                    amount: '',
                    assignedMemberIds: Array.from(selectedMemberIds),
                  },
                ]);
              }
            }}
            activeOpacity={0.75}
          >
            <Text
              style={[
                styles.splitTabText,
                { color: colors.inkSecondary },
                isItemizedMode && { color: colors.brandPrimary, fontWeight: '700' },
              ]}
              numberOfLines={1}
            >
              Itemized
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.splitTab,
              !isItemizedMode && extraSplitMode === 'shares' && [styles.splitTabActive, { backgroundColor: colors.surface1 }],
            ]}
            onPress={() => {
              setIsItemizedMode(false);
              setExtraSplitMode('shares');
              setSplitType('custom');
            }}
            activeOpacity={0.75}
          >
            <Text
              style={[
                styles.splitTabText,
                { color: colors.inkSecondary },
                !isItemizedMode && extraSplitMode === 'shares' && { color: colors.brandPrimary, fontWeight: '700' },
              ]}
              numberOfLines={1}
            >
              Shares (1x)
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.splitTab,
              !isItemizedMode && extraSplitMode === 'adjustment' && [styles.splitTabActive, { backgroundColor: colors.surface1 }],
            ]}
            onPress={() => {
              setIsItemizedMode(false);
              setExtraSplitMode('adjustment');
              setSplitType('custom');
            }}
            activeOpacity={0.75}
          >
            <Text
              style={[
                styles.splitTabText,
                { color: colors.inkSecondary },
                !isItemizedMode && extraSplitMode === 'adjustment' && { color: colors.brandPrimary, fontWeight: '700' },
              ]}
              numberOfLines={1}
            >
              Equal ± ₹
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Itemized Bill Builder (Pro-rated GST / Delivery / Discount) */}
      {isItemizedMode ? (
        <View style={styles.inputGroup}>
          <View style={styles.participantsHeader}>
            <Text style={styles.label}>Bill Items & Tax Pro-Rating</Text>
            <TouchableOpacity
              onPress={() =>
                setBillItems((prev) => [
                  ...prev,
                  {
                    id: `item_${Date.now()}_${prev.length}`,
                    name: '',
                    amount: '',
                    assignedMemberIds: members.map((m) => m.userId || m.profileId || m.userEmail),
                  },
                ])
              }
            >
              <Text style={styles.addItemLink}>+ Add Item</Text>
            </TouchableOpacity>
          </View>

          {billItems.map((item, idx) => (
            <View
              key={item.id}
              style={[
                styles.itemizedCard,
                { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
              ]}
            >
              <View style={styles.itemizedTopRow}>
                <TextInput
                  style={[
                    styles.itemizedNameInput,
                    { color: colors.inkPrimary, borderColor: colors.borderSubtle, backgroundColor: colors.canvas },
                  ]}
                  placeholder={`Item #${idx + 1} (e.g. Pasta)`}
                  placeholderTextColor={colors.inkTertiary}
                  value={item.name}
                  onChangeText={(txt) =>
                    setBillItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, name: txt } : it)))
                  }
                />
                <View
                  style={[
                    styles.itemizedAmtWrap,
                    { borderColor: colors.borderSubtle, backgroundColor: colors.canvas },
                  ]}
                >
                  <Text style={{ color: colors.inkSecondary, fontWeight: '700', marginRight: 2 }}>₹</Text>
                  <TextInput
                    style={[styles.itemizedAmtInput, { color: colors.inkPrimary }]}
                    placeholder="0"
                    placeholderTextColor={colors.inkTertiary}
                    keyboardType="numeric"
                    value={item.amount}
                    onChangeText={(val) =>
                      setBillItems((prev) =>
                        prev.map((it) => (it.id === item.id ? { ...it, amount: val.replace(/[^0-9.]/g, '') } : it))
                      )
                    }
                  />
                </View>
                {billItems.length > 1 && (
                  <TouchableOpacity
                    style={styles.removeItemBtn}
                    onPress={() => setBillItems((prev) => prev.filter((it) => it.id !== item.id))}
                  >
                    <Text style={{ color: colors.liabilityPrimary, fontWeight: '700', fontSize: 15 }}>✕</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.itemizedMemberChips}>
                {members.map((m) => {
                  const mId = m.userId || m.profileId || m.userEmail;
                  const isAssigned = item.assignedMemberIds.includes(mId);
                  const shortName =
                    m.userId === profile?.id
                      ? 'You'
                      : (m.displayName || m.userEmail).split(' ')[0];
                  return (
                    <TouchableOpacity
                      key={mId}
                      style={[
                        styles.itemMemberChip,
                        {
                          backgroundColor: isAssigned ? colors.brandPrimary : colors.surface2,
                          borderColor: isAssigned ? colors.brandPrimary : colors.borderSubtle,
                        },
                      ]}
                      onPress={() =>
                        setBillItems((prev) =>
                          prev.map((it) => {
                            if (it.id !== item.id) return it;
                            const exists = it.assignedMemberIds.includes(mId);
                            return {
                              ...it,
                              assignedMemberIds: exists
                                ? it.assignedMemberIds.filter((id) => id !== mId)
                                : [...it.assignedMemberIds, mId],
                            };
                          })
                        )
                      }
                    >
                      <Text
                        style={[
                          styles.itemMemberChipText,
                          { color: isAssigned ? '#FFFFFF' : colors.inkSecondary },
                        ]}
                      >
                        {isAssigned ? `✓ ${shortName}` : shortName}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ))}

          <View style={styles.itemizedExtrasRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.extraLabel, { color: colors.inkSecondary }]}>GST / Delivery / Tip (₹)</Text>
              <TextInput
                style={[
                  styles.extraInput,
                  { color: colors.inkPrimary, borderColor: colors.borderSubtle, backgroundColor: colors.surface1 },
                ]}
                placeholder="0"
                placeholderTextColor={colors.inkTertiary}
                keyboardType="numeric"
                value={extraChargesStr}
                onChangeText={(v) => setExtraChargesStr(v.replace(/[^0-9.]/g, ''))}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.extraLabel, { color: colors.inkSecondary }]}>Discount (₹)</Text>
              <TextInput
                style={[
                  styles.extraInput,
                  { color: colors.inkPrimary, borderColor: colors.borderSubtle, backgroundColor: colors.surface1 },
                ]}
                placeholder="0"
                placeholderTextColor={colors.inkTertiary}
                keyboardType="numeric"
                value={discountStr}
                onChangeText={(v) => setDiscountStr(v.replace(/[^0-9.]/g, ''))}
              />
            </View>
          </View>

          {splitResult.result && (
            <View
              style={[
                styles.itemizedSummaryBox,
                { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
              ]}
            >
              <View style={styles.itemizedSummaryHeader}>
                <Text style={[styles.itemizedSummaryTitle, { color: colors.inkPrimary }]}>
                  Pro-Rated Grand Total
                </Text>
                <Text style={[styles.itemizedSummaryTotal, { color: colors.brandPrimary }]}>
                  {formatCurrency(splitResult.result.totalAmountRupees)}
                </Text>
              </View>
              {splitResult.result.participants.map((p) => {
                const m = members.find((mem) => (mem.userId || mem.profileId || mem.userEmail) === p.profileId);
                const label =
                  p.profileId === profile?.id ? 'You' : m?.displayName || m?.userEmail || p.profileId;
                return (
                  <View key={p.profileId} style={styles.itemizedShareRow}>
                    <Text style={{ color: colors.inkSecondary, fontSize: 13 }}>{label}</Text>
                    <Text style={{ color: colors.inkPrimary, fontSize: 13, fontWeight: '700' }}>
                      {formatCurrency(p.shareRupees)}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      ) : (
      /* Participants Selection & Custom Split Inputs */
      <View style={styles.inputGroup}>
        <View style={styles.participantsHeader}>
          <Text style={[styles.label, { color: colors.inkSecondary }]}>
            Participants ({selectedMemberIds.size} of {members.length} selected)
          </Text>
        </View>

        {/* Live Split Validation Bar (Custom ₹ & Percentage %) */}
        {!isItemizedMode && splitType === 'custom' && parsedAmount > 0 && (
          <View
            style={[
              styles.splitValidationCard,
              {
                backgroundColor: customRemaining === 0 ? colors.assetBg : colors.surface1,
                borderColor: customRemaining === 0 ? colors.assetPrimary : colors.borderSubtle,
              },
            ]}
          >
            <View style={styles.customSummaryBannerRow}>
              <View style={styles.customSummaryTextCol}>
                <Text
                  style={[
                    styles.customSummaryTitle,
                    { color: customRemaining === 0 ? colors.assetPrimary : colors.inkPrimary },
                  ]}
                >
                  {formatCurrency(customAllocatedSum)} / {formatCurrency(parsedAmount)} assigned
                </Text>
                <Text style={[styles.customSummarySub, { color: colors.inkSecondary }]}>
                  {customRemaining > 0
                    ? `Remaining to assign: ${formatCurrency(customRemaining)}`
                    : 'All ₹ allocated evenly & balanced'}
                </Text>
              </View>
              <View
                style={[
                  styles.customStatusPill,
                  {
                    backgroundColor: customRemaining === 0 ? colors.assetBg : colors.brandTint,
                    borderColor: customRemaining === 0 ? colors.assetPrimary : colors.brandPrimary,
                    borderWidth: 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusPillText,
                    { color: customRemaining === 0 ? colors.assetPrimary : colors.brandPrimary },
                  ]}
                >
                  {customRemaining === 0 ? '✓ Balanced' : `₹${customRemaining.toFixed(0)} Left`}
                </Text>
              </View>
            </View>
            <View style={[styles.splitProgressTrack, { backgroundColor: colors.surface2 }]}>
              <View
                style={[
                  styles.splitProgressFill,
                  {
                    width: `${Math.min(100, Math.max(0, (customAllocatedSum / parsedAmount) * 100))}%`,
                    backgroundColor: customRemaining === 0 ? colors.assetPrimary : colors.brandPrimary,
                  },
                ]}
              />
            </View>
          </View>
        )}

        {!isItemizedMode && splitType === 'percentage' && (
          <View
            style={[
              styles.splitValidationCard,
              {
                backgroundColor:
                  Math.abs(percentageRemaining) < 0.01
                    ? colors.assetBg
                    : percentageRemaining < 0
                      ? colors.liabilityBg
                      : colors.surface1,
                borderColor:
                  Math.abs(percentageRemaining) < 0.01
                    ? colors.assetPrimary
                    : percentageRemaining < 0
                      ? colors.liabilityPrimary
                      : colors.borderSubtle,
              },
            ]}
          >
            <View style={styles.customSummaryBannerRow}>
              <View style={styles.customSummaryTextCol}>
                <Text
                  style={[
                    styles.customSummaryTitle,
                    {
                      color:
                        Math.abs(percentageRemaining) < 0.01
                          ? colors.assetPrimary
                          : percentageRemaining < 0
                            ? colors.liabilityPrimary
                            : colors.inkPrimary,
                    },
                  ]}
                >
                  {percentageAllocatedSum}% / 100% assigned
                </Text>
                <Text style={[styles.customSummarySub, { color: colors.inkSecondary }]}>
                  {Math.abs(percentageRemaining) < 0.01
                    ? '100% split balanced'
                    : percentageRemaining > 0
                      ? `${percentageRemaining}% remaining to assign`
                      : `Over by ${Math.abs(percentageRemaining)}%`}
                </Text>
              </View>
              <View
                style={[
                  styles.customStatusPill,
                  {
                    backgroundColor:
                      Math.abs(percentageRemaining) < 0.01
                        ? colors.assetBg
                        : percentageRemaining < 0
                          ? colors.liabilityBg
                          : colors.brandTint,
                    borderColor:
                      Math.abs(percentageRemaining) < 0.01
                        ? colors.assetPrimary
                        : percentageRemaining < 0
                          ? colors.liabilityPrimary
                          : colors.brandPrimary,
                    borderWidth: 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusPillText,
                    {
                      color:
                        Math.abs(percentageRemaining) < 0.01
                          ? colors.assetPrimary
                          : percentageRemaining < 0
                            ? colors.liabilityPrimary
                            : colors.brandPrimary,
                    },
                  ]}
                >
                  {Math.abs(percentageRemaining) < 0.01
                    ? '✓ 100%'
                    : percentageRemaining > 0
                      ? `${percentageRemaining}% Left`
                      : `+${Math.abs(percentageRemaining)}% Over`}
                </Text>
              </View>
            </View>
            <View style={[styles.splitProgressTrack, { backgroundColor: colors.surface2 }]}>
              <View
                style={[
                  styles.splitProgressFill,
                  {
                    width: `${Math.min(100, Math.max(0, percentageAllocatedSum))}%`,
                    backgroundColor:
                      Math.abs(percentageRemaining) < 0.01
                        ? colors.assetPrimary
                        : percentageRemaining < 0
                          ? colors.liabilityPrimary
                          : colors.brandPrimary,
                  },
                ]}
              />
            </View>
          </View>
        )}

        <View style={[styles.participantList, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
          {members.map((m, mIdx) => {
            const mId = m.userId || m.profileId || m.userEmail;
            const isChecked = selectedMemberIds.has(mId);

            // Find preview share for this participant
            const pShare = splitResult.result?.participants.find((p) => p.profileId === mId);

            return (
              <View
                key={m.id ? `part_${m.id}` : `part_idx_${mIdx}_${m.userEmail}`}
                style={[styles.participantRow, { borderBottomColor: colors.borderSubtle }]}
              >
                <TouchableOpacity
                  style={styles.checkArea}
                  onPress={() => toggleParticipant(mId)}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.checkbox,
                      { borderColor: colors.borderSubtle, backgroundColor: colors.surface2 },
                      isChecked && { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
                    ]}
                  >
                    <Text style={styles.checkMark}>{isChecked ? '✓' : ''}</Text>
                  </View>
                  <View style={styles.participantInfo}>
                    <Text style={[styles.participantName, { color: colors.inkPrimary }]}>
                      {m.displayName || m.userEmail} {m.userId === profile?.id ? '(You)' : ''}
                    </Text>
                    {isChecked && pShare && (
                      <Text style={[styles.participantShare, { color: colors.inkSecondary }]}>
                        Share: {formatCurrency(pShare.shareRupees)}
                      </Text>
                    )}
                  </View>
                </TouchableOpacity>

                {/* Percentage Input */}
                {isChecked && extraSplitMode === 'none' && splitType === 'percentage' && (
                  <View style={styles.customInputContainer}>
                    <TextInput
                      style={styles.smallInput}
                      placeholder="0"
                      keyboardType="numeric"
                      value={percentageMap.get(mId) || ''}
                      onChangeText={(val) => {
                        const next = new Map(percentageMap);
                        next.set(mId, val);
                        setPercentageMap(next);
                      }}
                    />
                    <Text style={styles.inputSuffix}>%</Text>
                  </View>
                )}

                {/* Custom Amount Input (Capped to never exceed total amount set) */}
                {isChecked && extraSplitMode === 'none' && splitType === 'custom' && (
                  <View style={styles.customInputContainer}>
                    <Text style={styles.inputPrefix}>₹</Text>
                    <TextInput
                      style={styles.smallInput}
                      placeholder="0"
                      keyboardType="numeric"
                      value={customAmountMap.get(mId) || ''}
                      onChangeText={(val) => handleCustomAmountChange(mId, val)}
                    />
                  </View>
                )}

                {/* Shares / Multiplier Input (1x, 2x, 3x) */}
                {isChecked && extraSplitMode === 'shares' && (
                  <View style={styles.customInputContainer}>
                    <TextInput
                      style={styles.smallInput}
                      placeholder="1"
                      keyboardType="numeric"
                      value={sharesMap.get(mId) ?? '1'}
                      onChangeText={(val) => {
                        const next = new Map(sharesMap);
                        next.set(mId, val.replace(/[^0-9.]/g, ''));
                        setSharesMap(next);
                      }}
                    />
                    <Text style={styles.inputSuffix}>x</Text>
                  </View>
                )}

                {/* Equal + Adjustment Input (Equal ± ₹) */}
                {isChecked && extraSplitMode === 'adjustment' && (
                  <View style={styles.customInputContainer}>
                    <Text style={styles.inputPrefix}>±₹</Text>
                    <TextInput
                      style={styles.smallInput}
                      placeholder="0"
                      keyboardType="numbers-and-punctuation"
                      value={adjustmentMap.get(mId) || ''}
                      onChangeText={(val) => {
                        const next = new Map(adjustmentMap);
                        next.set(mId, val.replace(/[^0-9.-]/g, ''));
                        setAdjustmentMap(next);
                      }}
                    />
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </View>
      )}

      {/* Split Calculation Status & Preview */}
      {splitResult.error ? (
        <View style={styles.splitErrorBox}>
          <Text style={styles.splitErrorText}>⚠️ {splitResult.error}</Text>
        </View>
      ) : splitResult.result && (
        <View style={[styles.splitPreviewBox, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.previewTitle, { color: colors.inkPrimary }]}>Split Summary</Text>
          <Text style={[styles.previewSub, { color: colors.inkSecondary }]}>
            Total: {formatCurrency(splitResult.result.totalAmountRupees)} •{' '}
            {splitResult.result.participants.length} participants
          </Text>
        </View>
      )}

      {/* Receipts & Attachments Section (Max 2 images, 1 PDF) */}
      <View style={styles.inputGroup}>
        <View style={styles.cardHeaderRow}>
          <Text style={[styles.label, { color: colors.inkSecondary }]}>Receipts & Invoices</Text>
          <Text style={[styles.attachmentLimitsText, { color: colors.inkTertiary }]}>
            Images: {imageCount}/2 • PDF: {pdfCount}/1
          </Text>
        </View>

        {/* Action buttons to attach image / PDF */}
        <View style={styles.attachBtnRow}>
          <TouchableOpacity
            style={[
              styles.attachBtn,
              { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
              imageCount >= 2 && styles.attachBtnDisabled,
            ]}
            onPress={handlePickImage}
            disabled={imageCount >= 2}
            activeOpacity={0.7}
          >
            <Text style={styles.attachBtnIcon}>📷</Text>
            <Text
              style={[
                styles.attachBtnText,
                { color: colors.inkPrimary },
                imageCount >= 2 && styles.attachBtnTextDisabled,
              ]}
            >
              Add Photo ({imageCount}/2)
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.attachBtn,
              { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
              pdfCount >= 1 && styles.attachBtnDisabled,
            ]}
            onPress={handlePickPdf}
            disabled={pdfCount >= 1}
            activeOpacity={0.7}
          >
            <Text style={styles.attachBtnIcon}>📄</Text>
            <Text
              style={[
                styles.attachBtnText,
                { color: colors.inkPrimary },
                pdfCount >= 1 && styles.attachBtnTextDisabled,
              ]}
            >
              Add PDF ({pdfCount}/1)
            </Text>
          </TouchableOpacity>
        </View>

        {/* Attached Files List */}
        {attachments.length > 0 && (
          <View style={styles.attachmentsList}>
            {attachments.map((att, idx) => {
              const isPdf = att.mimeType === 'application/pdf';
              return (
                <TouchableOpacity
                  key={`${att.localUri}_${idx}`}
                  style={styles.attachmentPill}
                  onPress={() =>
                    setPreviewAttachment({
                      uri: att.localUri,
                      mimeType: att.mimeType,
                      fileName: att.fileName,
                      fileSize: att.fileSize,
                    })
                  }
                  activeOpacity={0.7}
                >
                  <Text style={styles.attachmentPillIcon}>{isPdf ? '📄' : '🖼️'}</Text>
                  <View style={styles.attachmentPillTextCol}>
                    <Text style={styles.attachmentPillName} numberOfLines={1}>
                      {att.fileName}
                    </Text>
                    <Text style={styles.attachmentPillSize}>
                      Tap to preview • {att.fileSize ? (att.fileSize / 1024).toFixed(0) : 0} KB
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.attachmentRemoveBtn}
                    onPress={() => handleRemoveAttachment(idx)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text style={styles.attachmentRemoveText}>✕</Text>
                  </TouchableOpacity>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>

      {/* Save Button */}
      <TouchableOpacity
        style={[
          styles.saveButton,
          isSaving && styles.saveButtonDisabled,
        ]}
        disabled={isSaving}
        onPress={handleSaveExpense}
        activeOpacity={0.8}
      >
        {isSaving ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.saveButtonText}>
            {isEditMode ? `Update Expense (${formatCurrency(parsedAmount)})` : `Save Expense (${formatCurrency(parsedAmount)})`}
          </Text>
        )}
      </TouchableOpacity>

      {/* Attachment Preview Modal */}
      <AttachmentPreviewModal
        visible={!!previewAttachment}
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />
    </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.light.canvas,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: theme.colors.light.inkPrimary,
    marginBottom: 16,
  },
  inputGroup: {
    marginBottom: 16,
  },
  rowTwoCols: {
    flexDirection: 'row',
    gap: 12,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.light.inkPrimary,
    marginBottom: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  labelMandatoryError: {
    color: '#DC2626',
    fontWeight: '700',
  },
  mandatoryBadge: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  mandatoryBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#DC2626',
  },
  inputMandatoryError: {
    borderColor: '#DC2626',
    borderWidth: 2,
    backgroundColor: '#FEF2F2',
  },
  mandatoryHintText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#DC2626',
    marginTop: 4,
  },
  boldText: {
    fontWeight: '800',
  },
  splitValidationCard: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
    gap: 8,
  },
  customSummaryBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  splitProgressTrack: {
    height: 5,
    borderRadius: 999,
    width: '100%',
    overflow: 'hidden',
  },
  splitProgressFill: {
    height: '100%',
    borderRadius: 999,
  },
  customSummaryBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  customSummaryTextCol: {
    flex: 1,
  },
  customSummaryTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#166534',
  },
  customSummarySub: {
    fontSize: 11.5,
    color: '#15803D',
    marginTop: 2,
  },
  customStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusPillSuccess: {
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  statusPillPending: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  statusPillText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  statusPillTextSuccess: {
    color: '#15803D',
  },
  statusPillTextPending: {
    color: '#B45309',
  },
  amountInput: {
    backgroundColor: theme.colors.light.surface1,
    borderWidth: 2,
    borderColor: theme.colors.light.brandPrimary,
    borderRadius: theme.radius.md,
    paddingHorizontal: 16,
    height: 56,
    fontSize: 24,
    fontWeight: '700',
    color: theme.colors.light.inkPrimary,
  },
  input: {
    backgroundColor: theme.colors.light.surface1,
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
    borderRadius: theme.radius.md,
    paddingHorizontal: 14,
    height: 46,
    fontSize: 15,
    color: theme.colors.light.inkPrimary,
  },
  horizontalScroll: {
    flexDirection: 'row',
  },
  dateChipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dateChip: {
    backgroundColor: theme.colors.light.surface1,
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: theme.radius.full,
  },
  dateChipSelected: {
    backgroundColor: '#EFF6FF',
    borderColor: '#3B82F6',
  },
  dateChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#64748B',
  },
  dateChipTextSelected: {
    color: '#1D4ED8',
  },
  payerChip: {
    backgroundColor: theme.colors.light.surface1,
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: theme.radius.full,
    marginRight: 8,
  },
  payerChipSelected: {
    backgroundColor: theme.colors.light.brandPrimary,
    borderColor: theme.colors.light.brandPrimary,
  },
  payerChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.light.inkSecondary,
  },
  payerChipTextSelected: {
    color: '#FFFFFF',
  },
  splitTypeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: theme.colors.light.surface2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
    padding: 4,
    gap: 4,
  },
  splitTab: {
    minWidth: '31%',
    flexGrow: 1,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderRadius: 9,
  },
  splitTabActive: {
    backgroundColor: theme.colors.light.surface1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
    elevation: 1,
  },
  splitTabText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: theme.colors.light.inkSecondary,
  },
  splitTabTextActive: {
    color: theme.colors.light.brandPrimary,
  },
  participantsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  instructionText: {
    fontSize: 12,
    color: theme.colors.light.inkTertiary,
  },
  participantList: {
    backgroundColor: theme.colors.light.surface1,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
    overflow: 'hidden',
  },
  participantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.light.surface2,
  },
  checkArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: theme.colors.light.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  checkboxChecked: {
    borderColor: theme.colors.light.brandPrimary,
    backgroundColor: theme.colors.light.brandPrimary,
  },
  checkMark: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: 'bold',
  },
  participantInfo: {
    flex: 1,
  },
  participantName: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.light.inkPrimary,
  },
  participantShare: {
    fontSize: 12,
    color: theme.colors.light.assetPrimary,
    fontWeight: '600',
    marginTop: 2,
  },
  customInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.light.surface2,
    borderRadius: 6,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
    width: 80,
    height: 36,
  },
  smallInput: {
    flex: 1,
    fontSize: 13,
    color: theme.colors.light.inkPrimary,
    textAlign: 'right',
    padding: 0,
  },
  inputSuffix: {
    fontSize: 12,
    color: theme.colors.light.inkSecondary,
    marginLeft: 4,
  },
  inputPrefix: {
    fontSize: 12,
    color: theme.colors.light.inkSecondary,
    marginRight: 4,
  },
  splitErrorBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#F87171',
    borderRadius: theme.radius.md,
    padding: 12,
    marginBottom: 16,
  },
  splitErrorText: {
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '600',
  },
  splitPreviewBox: {
    backgroundColor: theme.colors.light.assetBg,
    borderRadius: theme.radius.md,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: theme.colors.light.assetSurface,
  },
  previewTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.light.assetPrimary,
  },
  previewSub: {
    fontSize: 12,
    color: theme.colors.light.inkSecondary,
    marginTop: 2,
  },
  saveButton: {
    height: theme.spacing.ctaHeight,
    backgroundColor: theme.colors.light.brandPrimary,
    borderRadius: theme.radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonDisabled: {
    backgroundColor: theme.colors.light.borderStrong,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },

  // Collapsible Calendar & Attachments
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  toggleCalendarLink: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.light.brandPrimary,
  },
  dateBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
  },
  dateBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dateBarCalendarIcon: {
    fontSize: 22,
  },
  dateBarValueText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  dateBarHintText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  dateBarChevron: {
    fontSize: 16,
    color: '#64748B',
    fontWeight: '800',
  },
  quickDateChip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  quickDateChipActive: {
    backgroundColor: '#EEF2FF',
    borderColor: '#4F46E5',
  },
  quickDateChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  quickDateChipTextActive: {
    color: '#4F46E5',
    fontWeight: '800',
  },
  collapsibleCalendarBox: {
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
  },
  attachmentLimitsText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  attachBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 8,
  },
  attachBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderStyle: 'dashed',
    paddingVertical: 10,
    gap: 6,
  },
  attachBtnDisabled: {
    opacity: 0.5,
  },
  attachBtnIcon: {
    fontSize: 16,
  },
  attachBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  attachBtnTextDisabled: {
    color: '#94A3B8',
  },
  attachmentsList: {
    gap: 8,
    marginTop: 4,
  },
  attachmentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  attachmentPillIcon: {
    fontSize: 18,
    marginRight: 8,
  },
  attachmentPillTextCol: {
    flex: 1,
  },
  attachmentPillName: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  attachmentPillSize: {
    fontSize: 11,
    color: '#64748B',
  },
  attachmentRemoveBtn: {
    padding: 6,
  },
  attachmentRemoveText: {
    fontSize: 14,
    color: '#EF4444',
    fontWeight: '700',
  },
  addItemLink: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.light.brandPrimary,
  },
  itemizedCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 10,
    overflow: 'hidden',
  },
  itemizedTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
    width: '100%',
  },
  itemizedNameInput: {
    flex: 1,
    minWidth: 0,
    height: 40,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 14,
  },
  itemizedAmtWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 92,
    flexShrink: 0,
    height: 40,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
  },
  itemizedAmtInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    fontWeight: '700',
  },
  removeItemBtn: {
    padding: 6,
  },
  itemizedMemberChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  itemMemberChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
  },
  itemMemberChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  itemizedExtrasRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
    marginBottom: 12,
  },
  extraLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  extraInput: {
    height: 40,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 14,
    fontWeight: '600',
  },
  itemizedSummaryBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  itemizedSummaryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  itemizedSummaryTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  itemizedSummaryTotal: {
    fontSize: 16,
    fontWeight: '800',
  },
  itemizedShareRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
