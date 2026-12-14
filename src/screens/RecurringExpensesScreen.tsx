/**
 * KhataCircle — Recurring Fixed Expenses Screen
 * Auto-logs recurring circle expenses (House Rent, Wi-Fi, Maid salary, Newspaper) on due date
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  Switch,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { useRoute, RouteProp } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { PastelBackdrop } from '../components/PastelBackdrop';
import { RecurringExpense, GroupMember } from '../types/index';
import { formatCurrency } from '../utils/money';
import { DecorativeCorner } from '../components/svg/DecorativeCorner';
import { OfflineBanner } from '../components/OfflineBanner';
import { BlurredModalBackdrop } from '../components/BlurredModalBackdrop';

type RouteProps = RouteProp<RootStackParamList, 'RecurringExpenses'>;

interface PresetItem {
  title: string;
  category: string;
  defaultAmount: number;
  day: number;
  icon: string;
}

const PRESETS: PresetItem[] = [
  { title: 'House Rent', category: 'Rent', defaultAmount: 15000, day: 1, icon: '🏠' },
  { title: 'Wi-Fi Fiber', category: 'Wi-Fi', defaultAmount: 800, day: 5, icon: '📶' },
  { title: 'Maid / Cook Salary', category: 'Maid / Help', defaultAmount: 3000, day: 1, icon: '🧹' },
  { title: 'Newspaper & Doodh', category: 'Newspaper', defaultAmount: 600, day: 1, icon: '📰' },
  { title: 'Electricity Bill', category: 'Electricity', defaultAmount: 2500, day: 10, icon: '⚡' },
];

export const RecurringExpensesScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const { groupId } = route.params;
  const { app, profile, colors } = useApp();

  const [bills, setBills] = useState<RecurringExpense[]>([]);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);

  // Add / Edit Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingBill, setEditingBill] = useState<RecurringExpense | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formDay, setFormDay] = useState(1);
  const [formCategory, setFormCategory] = useState('Rent');
  const [formPayerId, setFormPayerId] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!app) return;
    try {
      setIsLoading(true);
      const [billList, memberList] = await Promise.all([
        app.recurringExpenseRepo.getRecurringExpenses(groupId),
        app.groupRepo.getMembers(groupId),
      ]);
      setBills(billList);
      setMembers(memberList);
    } catch (err) {
      console.warn('Failed to load recurring expenses:', err);
    } finally {
      setIsLoading(false);
    }
  }, [app, groupId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalMonthly = bills
    .filter((b) => b.isActive)
    .reduce((sum, b) => sum + b.amount, 0);

  const handleOpenAddModal = (preset?: PresetItem) => {
    setEditingBill(null);
    setFormTitle(preset ? preset.title : '');
    setFormAmount(preset ? String(preset.defaultAmount) : '');
    setFormDay(preset ? preset.day : 1);
    setFormCategory(preset ? preset.category : 'Rent');
    setFormPayerId(profile?.id || (members[0]?.profileId ?? ''));
    setFormNotes('');
    setShowModal(true);
  };

  const handleOpenEditModal = (bill: RecurringExpense) => {
    setEditingBill(bill);
    setFormTitle(bill.title);
    setFormAmount(String(bill.amount));
    setFormDay(bill.dayOfMonth);
    setFormCategory(bill.category);
    setFormPayerId(bill.payerProfileId);
    setFormNotes(bill.notes || '');
    setShowModal(true);
  };

  const handleSaveBill = async () => {
    if (!app) return;
    const trimmedTitle = formTitle.trim();
    if (!trimmedTitle) {
      Alert.alert('Required', 'Please enter a bill title (e.g. House Rent).');
      return;
    }
    const numAmount = parseFloat(formAmount);
    if (isNaN(numAmount) || numAmount <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid amount greater than ₹0.');
      return;
    }
    if (!formPayerId) {
      Alert.alert('Required', 'Please select who pays this bill.');
      return;
    }

    setIsSaving(true);
    try {
      if (editingBill) {
        await app.recurringExpenseRepo.updateRecurringExpense(editingBill.id, {
          title: trimmedTitle,
          amount: numAmount,
          payerProfileId: formPayerId,
          category: formCategory,
          dayOfMonth: formDay,
          notes: formNotes.trim(),
        });
      } else {
        await app.recurringExpenseRepo.createRecurringExpense({
          groupId,
          title: trimmedTitle,
          amount: numAmount,
          payerProfileId: formPayerId,
          category: formCategory,
          dayOfMonth: formDay,
          notes: formNotes.trim(),
        });
      }
      setShowModal(false);
      await loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save recurring bill';
      Alert.alert('Error', msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (bill: RecurringExpense, nextVal: boolean) => {
    if (!app) return;
    try {
      await app.recurringExpenseRepo.toggleActive(bill.id, nextVal);
      setBills((prev) =>
        prev.map((b) => (b.id === bill.id ? { ...b, isActive: nextVal } : b))
      );
    } catch (err) {
      console.warn('Failed to toggle recurring bill:', err);
    }
  };

  const handleDelete = (bill: RecurringExpense) => {
    Alert.alert(
      'Delete Recurring Bill',
      `Are you sure you want to delete "${bill.title}"? Historical logged expenses will not be affected.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            if (!app) return;
            try {
              await app.recurringExpenseRepo.deleteRecurringExpense(bill.id);
              await loadData();
            } catch (err) {
              Alert.alert('Error', 'Failed to delete recurring expense');
            }
          },
        },
      ]
    );
  };

  const handleManualProcessNow = async (bill?: RecurringExpense) => {
    if (!app) return;
    setIsProcessing(true);
    try {
      if (bill) {
        await app.recurringExpenseEngine.triggerManualLog(bill.id);
        Alert.alert(
          'Expense Logged! 🎉',
          `Successfully logged ₹${bill.amount.toLocaleString('en-IN')} for "${bill.title}" into the active cycle.`
        );
      } else {
        const logged = await app.recurringExpenseEngine.checkAndProcessRecurringExpenses(groupId);
        if (logged.length > 0) {
          Alert.alert(
            'Bills Processed! ⚡',
            `Auto-logged ${logged.length} due recurring bill(s) into the active cycle.`
          );
        } else {
          Alert.alert('Up to Date', 'All active recurring bills for this month have already been processed.');
        }
      }
      await loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to process recurring bills';
      Alert.alert('Process Error', msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const getPayerName = (pId: string) => {
    if (profile && pId === profile.id) return 'You';
    const found = members.find((m) => m.profileId === pId || m.userId === pId);
    return found?.displayName || 'Member';
  };

  const getCategoryIcon = (cat: string) => {
    switch (cat.toLowerCase()) {
      case 'rent':
        return '🏠';
      case 'wi-fi':
      case 'wifi':
      case 'internet':
        return '📶';
      case 'maid / help':
      case 'maid':
      case 'cook':
        return '🧹';
      case 'newspaper':
        return '📰';
      case 'electricity':
        return '⚡';
      default:
        return '📋';
    }
  };

  const currentMonthStr = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <PastelBackdrop />
      <OfflineBanner />

      <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
        {/* Hero Summary Card */}
        <View style={[styles.heroCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
          <DecorativeCorner variant="brand" size={90} opacity={0.25} position="top-right" />
          <Text style={[styles.heroSub, { color: colors.inkTertiary }]}>MONTHLY FIXED COMMITMENTS</Text>
          <Text style={[styles.heroAmount, { color: colors.inkPrimary }]}>{formatCurrency(totalMonthly)}</Text>
          <View style={styles.heroMetaRow}>
            <View style={[styles.heroCountBadge, { backgroundColor: colors.brandTint }]}>
              <Text style={[styles.heroCountText, { color: colors.brandPrimary }]}>
                {bills.filter((b) => b.isActive).length} active bills
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.processDueBtn, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}
              onPress={() => handleManualProcessNow()}
              disabled={isProcessing}
              activeOpacity={0.7}
            >
              {isProcessing ? (
                <ActivityIndicator size="small" color={colors.brandPrimary} />
              ) : (
                <Text style={[styles.processDueBtnText, { color: colors.brandPrimary }]}>⚡ Check & Process Due</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Quick Add Presets Section */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>Quick Preset Bills</Text>
          <TouchableOpacity onPress={() => handleOpenAddModal()} activeOpacity={0.7}>
            <Text style={[styles.customAddLink, { color: colors.brandPrimary }]}>+ Custom Bill</Text>
          </TouchableOpacity>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.presetScroll}>
          {PRESETS.map((p) => (
            <TouchableOpacity
              key={p.title}
              style={[styles.presetChip, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}
              onPress={() => handleOpenAddModal(p)}
              activeOpacity={0.75}
            >
              <Text style={styles.presetIcon}>{p.icon}</Text>
              <View>
                <Text style={[styles.presetTitle, { color: colors.inkPrimary }]}>{p.title}</Text>
                <Text style={[styles.presetSub, { color: colors.inkSecondary }]}>
                  Day {p.day} • {formatCurrency(p.defaultAmount)}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Recurring Bills List */}
        <View style={styles.listSectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>
            Scheduled Circle Bills ({bills.length})
          </Text>
        </View>

        {isLoading ? (
          <ActivityIndicator size="large" color={colors.brandPrimary} style={{ marginVertical: 32 }} />
        ) : bills.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
            <Text style={styles.emptyIcon}>📅</Text>
            <Text style={[styles.emptyTitle, { color: colors.inkPrimary }]}>No Recurring Bills Configured</Text>
            <Text style={[styles.emptySub, { color: colors.inkSecondary }]}>
              Set up monthly rent, Wi-Fi, or maid salary once. KhataCircle will auto-log them on the 1st of every month automatically!
            </Text>
            <TouchableOpacity
              style={[styles.emptyAddBtn, { backgroundColor: colors.brandPrimary }]}
              onPress={() => handleOpenAddModal(PRESETS[0])}
              activeOpacity={0.8}
            >
              <Text style={styles.emptyAddBtnText}>+ Add House Rent (1st of Month)</Text>
            </TouchableOpacity>
          </View>
        ) : (
          bills.map((bill) => {
            const isProcessedThisMonth = bill.lastProcessedMonth === currentMonthStr;
            const payer = getPayerName(bill.payerProfileId);

            return (
              <View
                key={bill.id}
                style={[
                  styles.billCard,
                  { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
                  !bill.isActive && styles.billCardInactive,
                ]}
              >
                <View style={styles.billTopRow}>
                  <View style={[styles.billIconWrapper, { backgroundColor: colors.surface2 }]}>
                    <Text style={styles.billIcon}>{getCategoryIcon(bill.category)}</Text>
                  </View>

                  <View style={styles.billMainCol}>
                    <View style={styles.billTitleRow}>
                      <Text style={[styles.billTitle, { color: colors.inkPrimary }]} numberOfLines={1}>
                        {bill.title}
                      </Text>
                      {!bill.isActive && (
                        <View style={[styles.pausedBadge, { backgroundColor: colors.surface2 }]}>
                          <Text style={[styles.pausedBadgeText, { color: colors.inkTertiary }]}>PAUSED</Text>
                        </View>
                      )}
                    </View>
                    <Text style={[styles.billPayerText, { color: colors.inkSecondary }]}>
                      Paid by <Text style={{ fontWeight: '700', color: colors.inkPrimary }}>{payer}</Text> • {bill.category}
                    </Text>
                    <Text style={[styles.billScheduleText, { color: colors.inkTertiary }]}>
                      📅 Due on the <Text style={{ fontWeight: '700', color: colors.inkSecondary }}>{bill.dayOfMonth}{getOrdinalSuffix(bill.dayOfMonth)}</Text> of every month
                    </Text>
                  </View>

                  <View style={styles.billAmountCol}>
                    <Text style={[styles.billAmount, { color: colors.inkPrimary }]}>{formatCurrency(bill.amount)}</Text>
                    <Switch
                      value={bill.isActive}
                      onValueChange={(val) => handleToggleActive(bill, val)}
                      trackColor={{ false: colors.borderSubtle, true: colors.brandPrimary }}
                      thumbColor={bill.isActive ? '#FFFFFF' : colors.surface2}
                    />
                  </View>
                </View>

                {/* Status Bar & Actions */}
                <View style={[styles.billBottomRow, { borderTopColor: colors.borderSubtle }]}>
                  <View
                    style={[
                      styles.statusPill,
                      isProcessedThisMonth
                        ? { backgroundColor: colors.assetBg }
                        : { backgroundColor: colors.brandTint },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusPillText,
                        isProcessedThisMonth
                          ? { color: colors.assetPrimary }
                          : { color: colors.brandPrimary },
                      ]}
                    >
                      {isProcessedThisMonth ? '✓ Logged for this Month' : '⏳ Pending for this Month'}
                    </Text>
                  </View>

                  <View style={styles.billActionRow}>
                    <TouchableOpacity
                      style={[styles.logNowBtn, { backgroundColor: colors.brandTint, borderColor: colors.borderSubtle }]}
                      onPress={() => handleManualProcessNow(bill)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.logNowBtnText, { color: colors.brandPrimary }]}>⚡ Log Now</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.iconBtn, { backgroundColor: colors.surface2 }]}
                      onPress={() => handleOpenEditModal(bill)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.iconBtnText}>✏️</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.iconBtn, { backgroundColor: colors.surface2 }]}
                      onPress={() => handleDelete(bill)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.iconBtnText}>🗑️</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Add / Edit Bill Modal */}
      <Modal
        visible={showModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowModal(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: 'transparent' }]}>
          <BlurredModalBackdrop />
          <View style={[styles.modalContent, { backgroundColor: colors.surface1 }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.inkPrimary }]}>
                {editingBill ? 'Edit Recurring Bill' : 'New Recurring Bill'}
              </Text>
              <TouchableOpacity onPress={() => setShowModal(false)}>
                <Text style={[styles.modalCloseText, { color: colors.inkSecondary }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>BILL TITLE</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, color: colors.inkPrimary }]}
                placeholder="e.g. House Rent, Wi-Fi Fiber, Cook"
                placeholderTextColor={colors.inkTertiary}
                value={formTitle}
                onChangeText={setFormTitle}
              />

              <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>AMOUNT (₹)</Text>
              <TextInput
                style={[styles.input, styles.amountInput, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, color: colors.inkPrimary }]}
                placeholder="0.00"
                placeholderTextColor={colors.inkTertiary}
                keyboardType="numeric"
                value={formAmount}
                onChangeText={setFormAmount}
              />

              <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>DUE DAY OF MONTH</Text>
              <View style={styles.dayPillsRow}>
                {[1, 5, 10, 15, 25].map((d) => (
                  <TouchableOpacity
                    key={d}
                    style={[
                      styles.dayPill,
                      { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                      formDay === d && { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
                    ]}
                    onPress={() => setFormDay(d)}
                  >
                    <Text
                      style={[
                        styles.dayPillText,
                        { color: colors.inkSecondary },
                        formDay === d && { color: '#FFFFFF', fontWeight: '700' },
                      ]}
                    >
                      {d}{getOrdinalSuffix(d)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>WHO PAYS THIS BILL?</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
                {members.map((m, idx) => {
                  const pid = m.profileId || m.userId || m.id || `member-${idx}`;
                  const isSelected = formPayerId === pid;
                  const name = profile && pid === profile.id ? 'You' : m.displayName || 'Member';
                  return (
                    <TouchableOpacity
                      key={pid}
                      style={[
                        styles.payerChip,
                        { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                        isSelected && { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
                      ]}
                      onPress={() => setFormPayerId(pid)}
                    >
                      <Text
                        style={[
                          styles.payerChipText,
                          { color: colors.inkSecondary },
                          isSelected && { color: '#FFFFFF', fontWeight: '700' },
                        ]}
                      >
                        {name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>CATEGORY</Text>
              <View style={styles.categoryPillsRow}>
                {['Rent', 'Wi-Fi', 'Maid / Help', 'Newspaper', 'Electricity', 'Other'].map((cat) => (
                  <TouchableOpacity
                    key={cat}
                    style={[
                      styles.catPill,
                      { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                      formCategory === cat && { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
                    ]}
                    onPress={() => setFormCategory(cat)}
                  >
                    <Text
                      style={[
                        styles.catPillText,
                        { color: colors.inkSecondary },
                        formCategory === cat && { color: '#FFFFFF', fontWeight: '700' },
                      ]}
                    >
                      {cat}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>NOTES</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, color: colors.inkPrimary }]}
                placeholder="Account number, vendor contact, etc."
                placeholderTextColor={colors.inkTertiary}
                value={formNotes}
                onChangeText={setFormNotes}
              />

              <View style={styles.modalBtnRow}>
                <TouchableOpacity
                  style={[styles.cancelBtn, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, borderWidth: 1 }]}
                  onPress={() => setShowModal(false)}
                >
                  <Text style={[styles.cancelBtnText, { color: colors.inkSecondary }]}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.saveBtn, { backgroundColor: colors.brandPrimary }]}
                  onPress={handleSaveBill}
                  disabled={isSaving}
                >
                  {isSaving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.saveBtnText}>
                      {editingBill ? 'Save Changes' : 'Schedule Bill'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

function getOrdinalSuffix(n: number): string {
  if (n >= 11 && n <= 13) return 'th';
  switch (n % 10) {
    case 1:
      return 'st';
    case 2:
      return 'nd';
    case 3:
      return 'rd';
    default:
      return 'th';
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  heroSub: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.8,
  },
  heroAmount: {
    fontSize: 32,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 6,
    letterSpacing: -0.5,
  },
  heroMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
  },
  heroCountBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  heroCountText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  processDueBtn: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  processDueBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#4F46E5',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  listSectionHeader: {
    marginTop: 16,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  customAddLink: {
    fontSize: 13,
    fontWeight: '800',
    color: '#4F46E5',
  },
  presetScroll: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 10,
  },
  presetIcon: {
    fontSize: 20,
  },
  presetTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  presetSub: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  billCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  billCardInactive: {
    opacity: 0.65,
    backgroundColor: '#F8FAFC',
  },
  billTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  billIconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  billIcon: {
    fontSize: 20,
  },
  billMainCol: {
    flex: 1,
    marginRight: 8,
  },
  billTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  billTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  pausedBadge: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  pausedBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#DC2626',
  },
  billPayerText: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  billScheduleText: {
    fontSize: 11.5,
    color: '#475569',
    marginTop: 3,
  },
  billAmountCol: {
    alignItems: 'flex-end',
    gap: 6,
  },
  billAmount: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0F172A',
  },
  billBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusPillLogged: {
    backgroundColor: '#ECFDF5',
  },
  statusPillPending: {
    backgroundColor: '#FEF3C7',
  },
  statusPillText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  statusTextLogged: {
    color: '#059669',
  },
  statusTextPending: {
    color: '#D97706',
  },
  billActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logNowBtn: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  logNowBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#2563EB',
  },
  iconBtn: {
    padding: 4,
  },
  iconBtnText: {
    fontSize: 14,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyIcon: {
    fontSize: 40,
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  emptySub: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 6,
    marginBottom: 16,
  },
  emptyAddBtn: {
    backgroundColor: '#4F46E5',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  emptyAddBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalCloseText: {
    fontSize: 18,
    color: '#64748B',
    fontWeight: '700',
    padding: 4,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    marginBottom: 6,
    marginTop: 4,
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: '#0F172A',
    marginBottom: 12,
  },
  amountInput: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  dayPillsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  dayPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  dayPillActive: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  dayPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  dayPillTextActive: {
    color: '#FFFFFF',
  },
  payerChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    marginRight: 8,
    backgroundColor: '#F8FAFC',
  },
  payerChipActive: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  payerChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  payerChipTextActive: {
    color: '#FFFFFF',
  },
  categoryPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 14,
  },
  catPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  catPillActive: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  catPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  catPillTextActive: {
    color: '#FFFFFF',
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
    marginBottom: 20,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  saveBtn: {
    flex: 2,
    backgroundColor: '#4F46E5',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
