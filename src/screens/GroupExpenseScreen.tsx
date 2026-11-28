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
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { GroupMember, SplitType } from '../types/index';
import { ExpenseSplitEngine, SplitCalculationResult } from '../services/ExpenseSplitEngine';
import { formatCurrency } from '../utils/money';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';
import { CalendarPicker } from '../components/CalendarPicker';
import { AttachmentPreviewModal, PreviewableAttachment } from '../components/AttachmentPreviewModal';
import { dataEventHub } from '../core/DataEventHub';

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
  const { app, profile } = useApp();

  const [members, setMembers] = useState<GroupMember[]>([]);
  const [totalAmountStr, setTotalAmountStr] = useState('');
  const [description, setDescription] = useState('');
  const [expenseDate, setExpenseDate] = useState<Date>(new Date());
  const [payerId, setPayerId] = useState<string>('');
  const [shopName, setShopName] = useState('');
  const [locationAddress, setLocationAddress] = useState('');
  const [splitType, setSplitType] = useState<SplitType>('equal');

  // Participants selection (all selected by default)
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<string>>(new Set());

  // Split-specific custom inputs
  const [percentageMap, setPercentageMap] = useState<Map<string, string>>(new Map());
  const [customAmountMap, setCustomAmountMap] = useState<Map<string, string>>(new Map());

  // Date picker toggle & attachments
  const [showCalendar, setShowCalendar] = useState(false);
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

  const imageCount = attachments.filter((a) => a.mimeType.startsWith('image/')).length;
  const pdfCount = attachments.filter((a) => a.mimeType === 'application/pdf').length;

  const handlePickImage = async () => {
    if (imageCount >= 2) {
      Alert.alert('Limit Reached', 'You can attach up to 2 images per transaction.');
      return;
    }
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.8,
      });
      if (!res.canceled && res.assets && res.assets[0]) {
        const asset = res.assets[0];
        setAttachments((prev) => [
          ...prev,
          {
            localUri: asset.uri,
            mimeType: asset.mimeType || 'image/jpeg',
            fileName: asset.fileName || `Receipt Photo ${imageCount + 1}.jpg`,
            fileSize: asset.fileSize,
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
      const res = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });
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
        const groupMembers = await app.groupRepo.getMembers(groupId, 'accepted');
        setMembers(groupMembers);

        if (editExpenseId) {
          // Pre-load existing expense to edit
          const existingData = await app.expenseRepo.getExpenseById(editExpenseId);
          if (existingData) {
            setTotalAmountStr(existingData.expense.totalAmount.toString());
            setDescription(existingData.expense.description);
            setExpenseDate(new Date(existingData.expense.expenseDate));
            setPayerId(existingData.expense.payerProfileId);
            setShopName(existingData.expense.shopBusinessName || '');
            setLocationAddress(existingData.expense.locationAddress || '');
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
    if (parsedAmount <= 0 || selectedMemberIds.size === 0) {
      return { result: null, error: null };
    }

    const participantIds = Array.from(selectedMemberIds);

    try {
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
  }, [parsedAmount, selectedMemberIds, splitType, payerId, percentageMap, customAmountMap]);

  const handleSaveExpense = async () => {
    if (!app || !profile) return;
    if (parsedAmount <= 0) {
      Alert.alert('Required', 'Please enter a valid expense amount.');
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

    setIsSaving(true);
    try {
      const participantShares = splitResult.result.participants.map((p) => ({
        profileId: p.profileId,
        allocatedShare: p.shareRupees,
        isManualOverride: splitType !== 'equal',
      }));

      if (isEditMode && editExpenseId) {
        // Did user delete any attached bill or receipt?
        const billsDeleted = hadInitialAttachments && (deletedAttachmentIds.length > 0 || attachments.length === 0);

        await app.expenseRepo.updateExpense(editExpenseId, {
          totalAmount: parsedAmount,
          description: description.trim(),
          expenseDate: expenseDate.toISOString(),
          payerProfileId: payerId,
          shopBusinessName: shopName.trim() || undefined,
          participantProfileIds: Array.from(selectedMemberIds),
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
          totalAmount: parsedAmount,
          description: description.trim(),
          expenseDate: expenseDate.toISOString(),
          shopBusinessName: shopName.trim() || undefined,
          locationAddress: locationAddress.trim() || undefined,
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
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.colors.light.brandPrimary} />
      </View>
    );
  }

  return (
    <ScrollView
      ref={scrollViewRef}
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <OfflineBanner />

      <Text style={styles.screenTitle}>{isEditMode ? 'Edit Group Expense' : 'Add Group Expense'}</Text>

      {/* Amount Input */}
      <View style={styles.inputGroup}>
        <Text style={styles.label}>Amount (₹) *</Text>
        <TextInput
          style={styles.amountInput}
          placeholder="0.00"
          placeholderTextColor={theme.colors.light.inkTertiary}
          keyboardType="numeric"
          value={totalAmountStr}
          onChangeText={setTotalAmountStr}
        />
      </View>

      {/* Description / Note (Mandatory with focus & visual highlight) */}
      <View style={styles.inputGroup}>
        <View style={styles.labelRow}>
          <Text style={[styles.label, descriptionError && styles.labelMandatoryError]}>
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
          style={[styles.input, descriptionError && styles.inputMandatoryError]}
          placeholder="e.g. Groceries at Nature's Basket, Dinner"
          placeholderTextColor={descriptionError ? '#EF4444' : theme.colors.light.inkTertiary}
          value={description}
          onChangeText={(val) => {
            setDescription(val);
            if (descriptionError && val.trim().length > 0) {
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

      {/* Expense Date Selector (Collapsible Calendar) */}
      <View style={styles.inputGroup}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.label}>Expense Date</Text>
          <TouchableOpacity
            onPress={() => setShowCalendar((prev) => !prev)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.toggleCalendarLink}>
              {showCalendar ? 'Close Calendar ▴' : 'Change Date ▾'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Compact Clickable Date Bar */}
        <TouchableOpacity
          style={styles.dateBarRow}
          onPress={() => setShowCalendar((prev) => !prev)}
          activeOpacity={0.7}
        >
          <View style={styles.dateBarLeft}>
            <Text style={styles.dateBarCalendarIcon}>📅</Text>
            <View>
              <Text style={styles.dateBarValueText}>
                {expenseDate.toLocaleDateString('en-IN', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </Text>
              <Text style={styles.dateBarHintText}>
                {expenseDate.toDateString() === new Date().toDateString()
                  ? 'Today'
                  : (() => {
                      const y = new Date();
                      y.setDate(y.getDate() - 1);
                      return expenseDate.toDateString() === y.toDateString()
                        ? 'Yesterday'
                        : 'Custom Date';
                    })()} • Tap to {showCalendar ? 'hide' : 'open calendar'}
              </Text>
            </View>
          </View>
          <Text style={styles.dateBarChevron}>{showCalendar ? '▴' : '▾'}</Text>
        </TouchableOpacity>

        {/* Quick Preset Chips */}
        <View style={styles.dateChipsRow}>
          <TouchableOpacity
            style={[
              styles.quickDateChip,
              expenseDate.toDateString() === new Date().toDateString() && styles.quickDateChipActive,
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
                expenseDate.toDateString() === new Date().toDateString() && styles.quickDateChipTextActive,
              ]}
            >
              Today
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.quickDateChip,
              (() => {
                const y = new Date();
                y.setDate(y.getDate() - 1);
                return expenseDate.toDateString() === y.toDateString();
              })() && styles.quickDateChipActive,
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
                (() => {
                  const y = new Date();
                  y.setDate(y.getDate() - 1);
                  return expenseDate.toDateString() === y.toDateString();
                })() && styles.quickDateChipTextActive,
              ]}
            >
              Yesterday
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.quickDateChip,
              showCalendar && styles.quickDateChipActive,
            ]}
            onPress={() => setShowCalendar((prev) => !prev)}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.quickDateChipText,
                showCalendar && styles.quickDateChipTextActive,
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
        <Text style={styles.label}>Paid by *</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.horizontalScroll}>
          {members.map((m, mIdx) => {
            const mId = m.userId || m.profileId || m.userEmail;
            const isSelected = payerId === mId;
            return (
              <TouchableOpacity
                key={m.id ? `payer_${m.id}` : `payer_idx_${mIdx}_${m.userEmail}`}
                style={[styles.payerChip, isSelected && styles.payerChipSelected]}
                onPress={() => setPayerId(mId)}
              >
                <Text style={[styles.payerChipText, isSelected && styles.payerChipTextSelected]}>
                  {m.displayName || m.userEmail} {m.userId === profile?.id ? '(You)' : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Shop & Location */}
      <View style={styles.rowTwoCols}>
        <View style={[styles.inputGroup, { flex: 1 }]}>
          <Text style={styles.label}>Shop / Store</Text>
          <TextInput
            style={styles.input}
            placeholder="Store name"
            placeholderTextColor={theme.colors.light.inkTertiary}
            value={shopName}
            onChangeText={setShopName}
          />
        </View>
        <View style={[styles.inputGroup, { flex: 1 }]}>
          <Text style={styles.label}>Location</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Indiranagar"
            placeholderTextColor={theme.colors.light.inkTertiary}
            value={locationAddress}
            onChangeText={setLocationAddress}
          />
        </View>
      </View>

      {/* Split Method Tabs */}
      <View style={styles.inputGroup}>
        <Text style={styles.label}>Split Method</Text>
        <View style={styles.splitTypeRow}>
          <TouchableOpacity
            style={[styles.splitTab, splitType === 'equal' && styles.splitTabActive]}
            onPress={() => setSplitType('equal')}
          >
            <Text style={[styles.splitTabText, splitType === 'equal' && styles.splitTabTextActive]}>
              Equal (=)
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.splitTab, splitType === 'percentage' && styles.splitTabActive]}
            onPress={() => setSplitType('percentage')}
          >
            <Text
              style={[
                styles.splitTabText,
                splitType === 'percentage' && styles.splitTabTextActive,
              ]}
            >
              Percentage (%)
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.splitTab, splitType === 'custom' && styles.splitTabActive]}
            onPress={() => setSplitType('custom')}
          >
            <Text style={[styles.splitTabText, splitType === 'custom' && styles.splitTabTextActive]}>
              Custom (₹)
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Participants Selection & Custom Split Inputs */}
      <View style={styles.inputGroup}>
        <View style={styles.participantsHeader}>
          <Text style={styles.label}>
            Participants ({selectedMemberIds.size} of {members.length} selected)
          </Text>
      
        </View>

        {/* Live Custom Split Allocation Tracker (Enforces never exceeding total amount set) */}
        {splitType === 'custom' && parsedAmount > 0 && (
          <View style={styles.customSummaryBanner}>
            <View style={styles.customSummaryTextCol}>
              <Text style={styles.customSummaryTitle}>
                Total Set: {formatCurrency(parsedAmount)}
              </Text>
              <Text style={styles.customSummarySub}>
                Allocated: <Text style={styles.boldText}>{formatCurrency(customAllocatedSum)}</Text>
                {customRemaining > 0 ? ` • Left: ₹${customRemaining.toFixed(2)}` : ' • Fully balanced'}
              </Text>
            </View>
            <View
              style={[
                styles.customStatusPill,
                customRemaining === 0 ? styles.statusPillSuccess : styles.statusPillPending,
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  customRemaining === 0 ? styles.statusPillTextSuccess : styles.statusPillTextPending,
                ]}
              >
                {customRemaining === 0 ? '✓ Balanced' : `₹${customRemaining.toFixed(0)} Left`}
              </Text>
            </View>
          </View>
        )}

        <View style={styles.participantList}>
          {members.map((m, mIdx) => {
            const mId = m.userId || m.profileId || m.userEmail;
            const isChecked = selectedMemberIds.has(mId);

            // Find preview share for this participant
            const pShare = splitResult.result?.participants.find((p) => p.profileId === mId);

            return (
              <View key={m.id ? `part_${m.id}` : `part_idx_${mIdx}_${m.userEmail}`} style={styles.participantRow}>
                <TouchableOpacity
                  style={styles.checkArea}
                  onPress={() => toggleParticipant(mId)}
                  activeOpacity={0.7}
                >
                  <View style={[styles.checkbox, isChecked && styles.checkboxChecked]}>
                    <Text style={styles.checkMark}>{isChecked ? '✓' : ''}</Text>
                  </View>
                  <View style={styles.participantInfo}>
                    <Text style={styles.participantName}>
                      {m.displayName || m.userEmail} {m.userId === profile?.id ? '(You)' : ''}
                    </Text>
                    {isChecked && pShare && (
                      <Text style={styles.participantShare}>
                        Share: {formatCurrency(pShare.shareRupees)}
                      </Text>
                    )}
                  </View>
                </TouchableOpacity>

                {/* Percentage Input */}
                {isChecked && splitType === 'percentage' && (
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
                {isChecked && splitType === 'custom' && (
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
              </View>
            );
          })}
        </View>
      </View>

      {/* Split Calculation Status & Preview */}
      {splitResult.error ? (
        <View style={styles.splitErrorBox}>
          <Text style={styles.splitErrorText}>⚠️ {splitResult.error}</Text>
        </View>
      ) : splitResult.result && (
        <View style={styles.splitPreviewBox}>
          <Text style={styles.previewTitle}>Split Summary</Text>
          <Text style={styles.previewSub}>
            Total: {formatCurrency(splitResult.result.totalAmountRupees)} •{' '}
            {splitResult.result.participants.length} participants
          </Text>
        </View>
      )}

      {/* Receipts & Attachments Section (Max 2 images, 1 PDF) */}
      <View style={styles.inputGroup}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.label}>Receipts & Invoices (Optional)</Text>
          <Text style={styles.attachmentLimitsText}>
            Images: {imageCount}/2 • PDF: {pdfCount}/1
          </Text>
        </View>

        {/* Action buttons to attach image / PDF */}
        <View style={styles.attachBtnRow}>
          <TouchableOpacity
            style={[styles.attachBtn, imageCount >= 2 && styles.attachBtnDisabled]}
            onPress={handlePickImage}
            disabled={imageCount >= 2}
            activeOpacity={0.7}
          >
            <Text style={styles.attachBtnIcon}>📷</Text>
            <Text style={[styles.attachBtnText, imageCount >= 2 && styles.attachBtnTextDisabled]}>
              Add Photo ({imageCount}/2)
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.attachBtn, pdfCount >= 1 && styles.attachBtnDisabled]}
            onPress={handlePickPdf}
            disabled={pdfCount >= 1}
            activeOpacity={0.7}
          >
            <Text style={styles.attachBtnIcon}>📄</Text>
            <Text style={[styles.attachBtnText, pdfCount >= 1 && styles.attachBtnTextDisabled]}>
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
    backgroundColor: theme.colors.light.surface2,
    borderRadius: theme.radius.md,
    padding: 4,
  },
  splitTab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: theme.radius.sm,
  },
  splitTabActive: {
    backgroundColor: theme.colors.light.surface1,
  },
  splitTabText: {
    fontSize: 13,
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
});
