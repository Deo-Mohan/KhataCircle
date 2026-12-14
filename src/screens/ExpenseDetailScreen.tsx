/**
 * KhataCircle — Expense Detail View
 * Complete group expense breakdown:
 * 1. Top Payer Hero: "You paid ₹X" or "{PayerName} paid ₹X"
 * 2. Distribution Detail Table (Member, Share/Split, Paid)
 * 3. Clear Settlement Direction: "Suyash pays ₹20 to you", "You pay ₹20 to Suyash"
 * 4. User Balance Standing Card (+ You receive / - You pay)
 * 5. Receipts & Attachment Previews
 * 6. Soft Delete & Reversal Actions
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Modal,
  Platform,
} from 'react-native';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { PastelBackdrop } from '../components/PastelBackdrop';
import { GroupExpense, ExpenseParticipant, GroupMember, Attachment, ExpenseEdit } from '../types/index';
import { formatCurrency } from '../utils/money';
import { formatReceiptFileName } from '../utils/imagePicker';
import { theme } from '../utils/theme';
import { showUndoSnackbar } from '../components/UndoSnackbar';
import { OfflineBanner } from '../components/OfflineBanner';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { AttachmentPreviewModal, PreviewableAttachment } from '../components/AttachmentPreviewModal';
import { EditHistoryTable } from '../components/EditHistoryTable';
import { BlurredModalBackdrop } from '../components/BlurredModalBackdrop';
import { PaymentAppIcon, extractTransactionMetaFromNote } from '../components/PaymentAppSelector';

type RouteProps = RouteProp<RootStackParamList, 'ExpenseDetail'>;

export const ExpenseDetailScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { expenseId } = route.params;
  const { app, profile, colors, isDarkMode, themeMode } = useApp();

  const [expense, setExpense] = useState<GroupExpense | null>(null);
  const [participants, setParticipants] = useState<ExpenseParticipant[]>([]);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [previewAttachment, setPreviewAttachment] = useState<PreviewableAttachment | null>(null);
  const [expenseEdits, setExpenseEdits] = useState<ExpenseEdit[]>([]);
  const [showEditsModal, setShowEditsModal] = useState(false);
  const [currentGroupId, setCurrentGroupId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);

  const formatDateTime = (isoDate: string) => {
    try {
      const d = new Date(isoDate);
      const day = d.getDate();
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const month = monthNames[d.getMonth()];
      const year = d.getFullYear().toString().slice(-2);

      let hours = d.getHours();
      const minutes = d.getMinutes().toString().padStart(2, '0');
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12;
      hours = hours ? hours : 12;
      const formattedHours = hours.toString().padStart(2, '0');

      return `${day} ${month} ${year} • ${formattedHours}:${minutes} ${ampm}`;
    } catch {
      return isoDate;
    }
  };

  const loadExpenseData = useCallback(async () => {
    if (!app) return;
    try {
      const data = await app.expenseRepo.getExpenseById(expenseId);
      if (data) {
        setExpense(data.expense);
        setParticipants(data.participants);

        // Load group members to display display names instead of raw IDs
        let groupMembers: GroupMember[] = [];
        if (data.expense.cycleId) {
          const cycleRow = await app.db.get<{ group_id: string }>(
            'SELECT group_id FROM expense_cycles WHERE id = ?',
            [data.expense.cycleId]
          );
          if (cycleRow?.group_id) {
            setCurrentGroupId(cycleRow.group_id);
            groupMembers = await app.groupRepo.getMembers(cycleRow.group_id);
          }
        }
        if (groupMembers.length === 0) {
          const allMembers = await app.db.all<any>('SELECT * FROM group_members');
          groupMembers = (allMembers || []).map((r: any) => ({
            id: r.id,
            groupId: r.group_id,
            userId: r.profile_id,
            profileId: r.profile_id,
            userEmail: r.user_email || '',
            displayName: r.display_name || undefined,
            avatarUrl: r.avatar_url || undefined,
            status: r.status,
            role: r.role,
            invitedAt: r.invited_at,
            joinedAt: r.joined_at || undefined,
            leftAt: r.left_at || undefined,
            syncStatus: r.sync_status,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
          }));
        }
        setMembers(groupMembers);

        // Load attachments for this expense
        const atts = await app.attachmentRepo.getAttachmentsForEntity(expenseId);
        setAttachments(atts);

        // Load last 2 edits for comparison table
        const edits = await app.expenseRepo.getExpenseEdits(expenseId, 2);
        setExpenseEdits(edits);
      }
    } catch (err) {
      console.warn('Failed to load expense details:', err);
    } finally {
      setIsLoading(false);
    }
  }, [app, expenseId]);

  useEffect(() => {
    void loadExpenseData();
  }, [loadExpenseData]);

  // Helper to resolve display name
  const getMemberDisplayName = useCallback(
    (idOrEmail: string): string => {
      if (!idOrEmail) return 'Member';
      if (
        profile &&
        (idOrEmail === profile.id ||
          (profile.googleEmail && idOrEmail.toLowerCase() === profile.googleEmail.toLowerCase()))
      ) {
        return 'You';
      }
      const found = members.find(
        (m) =>
          m.userId === idOrEmail ||
          (m as any).profileId === idOrEmail ||
          (m.userEmail && m.userEmail.toLowerCase() === idOrEmail.toLowerCase()) ||
          m.id === idOrEmail ||
          (m.displayName && m.displayName.toLowerCase() === idOrEmail.toLowerCase())
      );
      if (found?.displayName) return found.displayName;
      if (found?.userEmail) {
        const prefix = found.userEmail.split('@')[0] || '';
        const clean = prefix.split('_')[0] || prefix;
        return clean.charAt(0).toUpperCase() + clean.slice(1);
      }
      if (idOrEmail.includes('@')) {
        const prefix = idOrEmail.split('@')[0] || '';
        const clean = prefix.split('_')[0] || prefix;
        return clean.charAt(0).toUpperCase() + clean.slice(1);
      }
      return idOrEmail || 'Member';
    },
    [members, profile]
  );

  const isUserPayer = Boolean(
    profile &&
      expense &&
      (expense.payerProfileId === profile.id ||
        (profile.googleEmail && expense.payerProfileId === profile.googleEmail))
  );

  const payerDisplayName = useMemo(() => {
    if (!expense) return '';
    return isUserPayer ? 'You' : getMemberDisplayName(expense.payerProfileId);
  }, [expense, isUserPayer, getMemberDisplayName]);

  // Settlement impact calculation for this expense:
  // Payer paid totalAmount. Each participant owes allocatedShare.
  // Net settlement statements: e.g. "Suyash pays ₹20 to you", "You pay ₹20 to Suyash"
  const settlementStatements = useMemo(() => {
    if (!expense || participants.length === 0) return [];

    const statements: Array<{
      debtorName: string;
      creditorName: string;
      amount: number;
      isUserDebtor: boolean;
      isUserCreditor: boolean;
      rawText: string;
    }> = [];

    for (const p of participants) {
      // If participant is the payer, they don't pay themselves
      if (
        p.profileId === expense.payerProfileId ||
        (profile && p.profileId === profile.id && isUserPayer)
      ) {
        continue;
      }

      if (p.allocatedShare <= 0) continue;

      const debtorName = getMemberDisplayName(p.profileId);
      const creditorName = payerDisplayName;
      const isUserDebtor = Boolean(profile && p.profileId === profile.id);
      const isUserCreditor = isUserPayer;

      let rawText = '';
      if (isUserCreditor) {
        rawText = `${debtorName} will pay ${formatCurrency(p.allocatedShare)} to you`;
      } else if (isUserDebtor) {
        rawText = `You will pay ${formatCurrency(p.allocatedShare)} to ${creditorName}`;
      } else {
        rawText = `${debtorName} will pay ${formatCurrency(p.allocatedShare)} to ${creditorName}`;
      }

      statements.push({
        debtorName,
        creditorName,
        amount: p.allocatedShare,
        isUserDebtor,
        isUserCreditor,
        rawText,
      });
    }

    return statements;
  }, [expense, participants, isUserPayer, payerDisplayName, profile, getMemberDisplayName]);

  // Calculate user's net impact from this expense
  const userNetImpact = useMemo(() => {
    if (!expense || !profile) return 0;
    const userPart = participants.find(
      (p) => p.profileId === profile.id || (profile.googleEmail && p.profileId === profile.googleEmail)
    );
    const userShare = userPart ? userPart.allocatedShare : 0;
    const userPaid = isUserPayer ? expense.totalAmount : 0;
    return Math.round((userPaid - userShare) * 100) / 100;
  }, [expense, participants, isUserPayer, profile]);

  const executeSoftDeleteExpense = async () => {
    if (!app || !profile) return;
    setIsDeleting(true);
    try {
      await app.expenseRepo.softDeleteExpense(expenseId, profile.id, 'Deleted by user');
      navigation.goBack();
      showUndoSnackbar({
        message: 'Expense moved to Circle Bin',
        onUndo: async () => {
          await app.expenseRepo.restoreExpense(expenseId);
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete';
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.alert(msg);
      } else {
        Alert.alert('Error', msg);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSoftDeleteExpense = () => {
    const confirmMsg =
      'This expense will be moved to the Circle Bin. Cycle spending and member settlements will update immediately.';
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm(`Move to Bin?\n\n${confirmMsg}`)) {
        void executeSoftDeleteExpense();
      }
      return;
    }

    Alert.alert('Move to Bin', confirmMsg, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Move to Bin',
        style: 'destructive',
        onPress: () => void executeSoftDeleteExpense(),
      },
    ]);
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.canvas, paddingTop: 12 }]}>
        <LoadingSkeleton count={3} isDarkMode={isDarkMode} themeMode={themeMode} />
      </View>
    );
  }

  if (!expense) {
    return (
      <View style={[styles.container, { backgroundColor: colors.canvas }]}>
        <Text style={[styles.errorText, { color: colors.inkSecondary }]}>Expense not found.</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <PastelBackdrop />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
    >
      <OfflineBanner />

      {expense.isReversed && (
        <View style={styles.reversedBanner}>
          <Text style={styles.reversedBannerText}>⚠️ This expense was cancelled and reversed.</Text>
        </View>
      )}

      {/* 1. TOP HERO: WHO PAID TOTAL WITH AMOUNT */}
      <View
        style={[
          styles.payerHeroCard,
          { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
          isDarkMode
            ? {
                backgroundColor: isUserPayer ? '#0F241D' : colors.surface1,
                borderColor: isUserPayer ? '#1E4638' : colors.borderSubtle,
              }
            : isUserPayer
            ? styles.payerHeroUser
            : styles.payerHeroOther,
        ]}
      >
        <View style={styles.payerTagRow}>
          <View
            style={[
              styles.payerTagBadge,
              isDarkMode
                ? { backgroundColor: isUserPayer ? colors.assetBg : colors.brandTint }
                : isUserPayer
                ? styles.payerTagBadgeUser
                : styles.payerTagBadgeOther,
            ]}
          >
            <Text
              style={[
                styles.payerTagText,
                isDarkMode
                  ? { color: isUserPayer ? colors.assetPrimary : colors.brandPrimary }
                  : isUserPayer
                  ? styles.payerTagTextUser
                  : styles.payerTagTextOther,
              ]}
            >
              {isUserPayer ? '✨ YOU PAID THIS' : `PAID BY ${payerDisplayName.toUpperCase()}`}
            </Text>
          </View>
          <Text style={[styles.splitTypeTag, { backgroundColor: colors.surface2, color: colors.inkSecondary }]}>
            {expense.splitType.toUpperCase()} SPLIT
          </Text>
        </View>

        <Text style={[styles.payerHeadline, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
          {payerDisplayName} paid {formatCurrency(expense.totalAmount)}
        </Text>

        {(() => {
          const descMeta = extractTransactionMetaFromNote(expense.description);
          return (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {descMeta.paymentApp ? <PaymentAppIcon id={descMeta.paymentApp} size={20} /> : null}
              <Text style={[styles.expenseDescription, { color: colors.inkPrimary, flex: 1 }]}>
                {descMeta.cleanText || expense.description}
              </Text>
            </View>
          );
        })()}

        <View style={styles.dateAndEditedRow}>
          <Text style={[styles.expenseDateText, { color: colors.inkSecondary }]}>
            {formatDateTime(expense.expenseDate)}
          </Text>
          {expense.isEdited && (
            <TouchableOpacity
              style={styles.editedTag}
              onPress={() => setShowEditsModal(true)}
              activeOpacity={0.6}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={[styles.editedTagText, { color: colors.inkTertiary }]}>Edited</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* 2. USER STANDING SUMMARY CARD (Clear insight on what user gets or owes) */}
      <View
        style={[
          styles.standingCard,
          isDarkMode
            ? {
                backgroundColor:
                  userNetImpact > 0
                    ? colors.assetBg
                    : userNetImpact < 0
                    ? colors.liabilityBg
                    : colors.surface1,
                borderColor:
                  userNetImpact > 0
                    ? colors.assetPrimary
                    : userNetImpact < 0
                    ? colors.liabilityPrimary
                    : colors.borderSubtle,
              }
            : userNetImpact > 0
            ? styles.standingCardGet
            : userNetImpact < 0
            ? styles.standingCardPay
            : styles.standingCardNeutral,
        ]}
      >
        <Text style={styles.standingIcon}>
          {userNetImpact > 0 ? '🟢' : userNetImpact < 0 ? '🔴' : '⚪'}
        </Text>
        <View style={{ flex: 1 }}>
          <Text style={[styles.standingTitle, { color: colors.inkPrimary }]}>
            {userNetImpact > 0
              ? 'You will get money back'
              : userNetImpact < 0
              ? 'You owe money for this expense'
              : 'No balance impact on you'}
          </Text>
          <Text
            style={[
              styles.standingAmount,
              userNetImpact > 0
                ? { color: colors.assetPrimary }
                : userNetImpact < 0
                ? { color: colors.liabilityPrimary }
                : { color: colors.inkSecondary },
            ]}
          >
            {userNetImpact > 0
              ? `+ ${formatCurrency(userNetImpact)} (You get back)`
              : userNetImpact < 0
              ? `- ${formatCurrency(Math.abs(userNetImpact))} (You pay)`
              : '₹ 0 (Even)'}
          </Text>
          <Text style={[styles.standingSubtext, { color: colors.inkSecondary }]}>
            {userNetImpact > 0
              ? `Other members will reimburse you for their shares.`
              : userNetImpact < 0
              ? `You need to settle your share with ${payerDisplayName}.`
              : 'Your share is equal to what you paid or you are not in this split.'}
          </Text>
        </View>
      </View>

      {/* 3. DISTRIBUTION DETAIL TABLE */}
      <View style={[styles.sectionCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <View style={styles.tableHeaderRow}>
          <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>Distribution Detail</Text>
          <Text style={[styles.participantCountText, { color: colors.inkSecondary }]}>
            {participants.length} member{participants.length === 1 ? '' : 's'}
          </Text>
        </View>

        {/* 3-Column Table Header */}
        <View style={[styles.tableHead, { backgroundColor: colors.surface2 }]}>
          <View style={styles.colMemberHead}>
            <Text style={[styles.colHeadText, { color: colors.inkTertiary }]}>MEMBER</Text>
          </View>
          <View style={styles.colShareHead}>
            <Text style={[styles.colHeadText, { color: colors.inkTertiary }]}>SHARE / SPLIT</Text>
          </View>
          <View style={styles.colPaidHead}>
            <Text style={[styles.colHeadText, { color: colors.inkTertiary }]}>PAID</Text>
          </View>
        </View>

        {/* Table Rows */}
        {participants.map((p, idx) => {
          const name = getMemberDisplayName(p.profileId);
          const isThisMemberPayer =
            p.profileId === expense.payerProfileId ||
            (profile && p.profileId === profile.id && isUserPayer);
          const paidVal = isThisMemberPayer ? expense.totalAmount : 0;
          const isCurrentLoggedIn =
            profile && (p.profileId === profile.id || p.profileId === profile.googleEmail);

          return (
            <View
              key={p.id ? `part_${p.id}` : `part_profile_${p.profileId}_${idx}`}
              style={[
                styles.tableRow,
                { borderBottomColor: colors.borderSubtle },
                idx === participants.length - 1 && styles.tableRowLast,
              ]}
            >
              {/* Col 1: Member Name & Avatar */}
              <View style={styles.colMember}>
                <View
                  style={[
                    styles.avatarCircle,
                    { backgroundColor: isCurrentLoggedIn ? colors.brandTint : colors.surface2 },
                  ]}
                >
                  <Text
                    style={[
                      styles.avatarText,
                      { color: isCurrentLoggedIn ? colors.brandPrimary : colors.inkPrimary },
                    ]}
                  >
                    {name.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.memberNameText,
                      { color: colors.inkPrimary },
                      isCurrentLoggedIn && styles.memberNameTextBold,
                    ]}
                    numberOfLines={1}
                  >
                    {name}
                  </Text>
                  {isThisMemberPayer && (
                    <Text style={[styles.payerMicroBadge, { color: colors.assetPrimary }]}>Payer</Text>
                  )}
                </View>
              </View>

              {/* Col 2: Share / Split */}
              <View style={styles.colShare}>
                <Text style={[styles.shareText, { color: colors.inkPrimary }]}>
                  {formatCurrency(p.allocatedShare)}
                </Text>
              </View>

              {/* Col 3: Paid */}
              <View style={styles.colPaid}>
                <Text
                  style={[
                    styles.paidText,
                    paidVal > 0
                      ? { color: colors.assetPrimary }
                      : { color: colors.inkTertiary },
                  ]}
                >
                  {paidVal > 0 ? formatCurrency(paidVal) : '₹0'}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      {/* 4. WHO PAYS WHOM (CLEAR SETTLEMENT DETAIL) */}
      <View style={[styles.sectionCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>Who Pays Whom</Text>
          <Text style={[styles.sectionHelpTag, { backgroundColor: colors.brandTint, color: colors.brandPrimary }]}>
            Hisaab Breakdown
          </Text>
        </View>

        {settlementStatements.length === 0 ? (
          <View style={[styles.emptySettlementBox, { backgroundColor: colors.surface2 }]}>
            <Text style={[styles.emptySettlementText, { color: colors.inkSecondary }]}>
              No member debts generated. (Payer and lone participant are identical)
            </Text>
          </View>
        ) : (
          settlementStatements.map((item, idx) => (
            <View
              key={`stmt_${item.debtorName}_${item.creditorName}_${idx}`}
              style={[
                styles.statementRow,
                { backgroundColor: colors.surface2, borderColor: colors.borderSubtle },
                item.isUserCreditor && { backgroundColor: colors.assetBg, borderColor: colors.assetPrimary },
                item.isUserDebtor && { backgroundColor: colors.liabilityBg, borderColor: colors.liabilityPrimary },
              ]}
            >
              <View style={[styles.statementIconCircle, { backgroundColor: colors.surface1 }]}>
                <Text style={styles.statementArrowIcon}>
                  {item.isUserCreditor ? '📥' : item.isUserDebtor ? '📤' : '➡️'}
                </Text>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={[styles.statementMainText, { color: colors.inkPrimary }]}>{item.rawText}</Text>
                <Text style={[styles.statementSubText, { color: colors.inkSecondary }]}>
                  {item.isUserCreditor
                    ? `You will receive ${formatCurrency(item.amount)}`
                    : item.isUserDebtor
                    ? `You owe ${formatCurrency(item.amount)}`
                    : `Direct settlement between members`}
                </Text>
              </View>

              <View
                style={[
                  styles.statementAmountPill,
                  item.isUserCreditor
                    ? { backgroundColor: colors.assetBg }
                    : item.isUserDebtor
                    ? { backgroundColor: colors.liabilityBg }
                    : { backgroundColor: colors.surface1 },
                ]}
              >
                <Text
                  style={[
                    styles.statementAmountText,
                    item.isUserCreditor
                      ? { color: colors.assetPrimary }
                      : item.isUserDebtor
                      ? { color: colors.liabilityPrimary }
                      : { color: colors.inkPrimary },
                  ]}
                >
                  {formatCurrency(item.amount)}
                </Text>
              </View>
            </View>
          ))
        )}
      </View>

      {/* 5. Receipts & Attachments Box (Tap to preview) */}
      {attachments.length > 0 && (
        <View style={[styles.sectionCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>
            Receipts & Attachments ({attachments.length})
          </Text>
          <View style={styles.attachmentsGrid}>
            {attachments.map((att, idx) => {
              const isPdf = att.mimeType === 'application/pdf';
              const fileUri = att.localUri;
              const displayName = isPdf
                ? 'Invoice Document.pdf'
                : formatReceiptFileName(expense.description, expense.expenseDate, idx + 1);

              return (
                <TouchableOpacity
                  key={att.id ? `att_${att.id}` : `att_idx_${idx}`}
                  style={styles.attachmentChip}
                  onPress={() =>
                    setPreviewAttachment({
                      uri: fileUri,
                      mimeType: att.mimeType,
                      fileName: displayName,
                      fileSize: att.fileSize,
                    })
                  }
                  activeOpacity={0.7}
                >
                  <Text style={styles.attachmentIcon}>{isPdf ? '📄' : '🖼️'}</Text>
                  <View style={styles.attachmentMeta}>
                    <Text style={styles.attachmentName} numberOfLines={1}>
                      {displayName}
                    </Text>
                    <Text style={styles.attachmentSize}>
                      {att.fileSize ? `${(att.fileSize / 1024).toFixed(0)} KB • ` : ''}Tap to preview 🔍
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {/* 6. Location & Store Card */}
      {(expense.shopBusinessName || expense.locationAddress) && (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Store & Location</Text>
          {expense.shopBusinessName && (
            <Text style={styles.detailRow}>🏪 {expense.shopBusinessName}</Text>
          )}
          {expense.locationAddress && (
            <Text style={styles.detailRow}>📍 {expense.locationAddress}</Text>
          )}
        </View>
      )}

      {/* 7. Edit & Recycle Bin Actions */}
      {!expense.isReversed && (
        <View style={styles.actionsContainer}>
          <TouchableOpacity
            style={styles.editBtn}
            onPress={() => {
              navigation.navigate('AddGroupExpense', {
                groupId: currentGroupId,
                cycleId: expense.cycleId,
                editExpenseId: expense.id,
              });
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.editBtnText}>✏️ Edit Expense</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.binBtn}
            onPress={handleSoftDeleteExpense}
            disabled={isDeleting}
            activeOpacity={0.8}
          >
            {isDeleting ? (
              <ActivityIndicator color="#64748B" />
            ) : (
              <Text style={styles.binBtnText}>🗑️ Move to Bin</Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* Attachment Preview Modal */}
      <AttachmentPreviewModal
        visible={!!previewAttachment}
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />

      {/* Edit History Comparison Modal */}
      <Modal
        visible={showEditsModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowEditsModal(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: 'transparent' }]}>
          <BlurredModalBackdrop />
          <View style={[styles.modalCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle, borderWidth: 1 }]}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={[styles.modalTitle, { color: colors.inkPrimary }]}>Expense Edit History</Text>
                <Text style={[styles.modalSubtitle, { color: colors.inkSecondary }]}>Showing last 2 edits (NOW vs PREV comparison)</Text>
              </View>
              <TouchableOpacity
                style={[styles.modalCloseBtn, { backgroundColor: colors.surface2 }]}
                onPress={() => setShowEditsModal(false)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={[styles.modalCloseText, { color: colors.inkSecondary }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <EditHistoryTable
                edits={expenseEdits}
                currentTx={{
                  amount: expense.totalAmount,
                  expenseDate: expense.expenseDate,
                  description: expense.description,
                }}
              />
            </ScrollView>

            <TouchableOpacity
              style={[styles.modalDoneBtn, { backgroundColor: colors.brandPrimary }]}
              onPress={() => setShowEditsModal(false)}
              activeOpacity={0.8}
            >
              <Text style={styles.modalDoneText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  errorText: {
    fontSize: 15,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 40,
  },
  reversedBanner: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#F87171',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  reversedBannerText: {
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },

  // 1. Top Payer Hero Card
  payerHeroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  payerHeroUser: {
    borderColor: '#A7F3D0',
    backgroundColor: '#F0FDF4',
  },
  payerHeroOther: {
    borderColor: '#C7D2FE',
    backgroundColor: '#F8FAFC',
  },
  payerTagRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  payerTagBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  payerTagBadgeUser: {
    backgroundColor: '#DCFCE7',
  },
  payerTagBadgeOther: {
    backgroundColor: '#EEF2FF',
  },
  payerTagText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  payerTagTextUser: {
    color: '#15803D',
  },
  payerTagTextOther: {
    color: '#4338CA',
  },
  splitTypeTag: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  payerHeadline: {
    fontSize: 26,
    fontWeight: '900',
    color: '#0F172A',
    marginBottom: 4,
  },
  expenseDescription: {
    fontSize: 16,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 8,
  },
  expenseDateText: {
    fontSize: 12.5,
    color: '#64748B',
    fontWeight: '500',
  },

  // 2. Standing Summary Card
  standingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    gap: 12,
  },
  standingCardGet: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  standingCardPay: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  standingCardNeutral: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  standingIcon: {
    fontSize: 24,
  },
  standingTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 2,
  },
  standingAmount: {
    fontSize: 18,
    fontWeight: '900',
    marginBottom: 2,
  },
  standingAmountGet: {
    color: '#059669',
  },
  standingAmountPay: {
    color: '#DC2626',
  },
  standingAmountNeutral: {
    color: '#64748B',
  },
  standingSubtext: {
    fontSize: 11.5,
    color: '#64748B',
    lineHeight: 15,
  },

  // Section Cards
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  participantCountText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  sectionHelpTag: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4F46E5',
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },

  // 3-Column Table
  tableHead: {
    flexDirection: 'row',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    paddingHorizontal: 10,
    marginBottom: 4,
  },
  colMemberHead: {
    flex: 1.8,
  },
  colShareHead: {
    flex: 1.2,
    alignItems: 'flex-end',
  },
  colPaidHead: {
    flex: 1.2,
    alignItems: 'flex-end',
  },
  colHeadText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  tableRowLast: {
    borderBottomWidth: 0,
  },
  colMember: {
    flex: 1.8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  avatarCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCurrent: {
    backgroundColor: '#EEF2FF',
  },
  avatarText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
  },
  avatarTextCurrent: {
    color: '#4F46E5',
  },
  memberNameText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#1E293B',
  },
  memberNameTextBold: {
    fontWeight: '800',
    color: '#4F46E5',
  },
  payerMicroBadge: {
    fontSize: 9,
    fontWeight: '800',
    color: '#059669',
  },
  colShare: {
    flex: 1.2,
    alignItems: 'flex-end',
  },
  shareText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  colPaid: {
    flex: 1.2,
    alignItems: 'flex-end',
  },
  paidText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  paidTextPositive: {
    color: '#059669',
  },
  paidTextZero: {
    color: '#94A3B8',
  },

  // 4. Who Pays Whom Statements
  emptySettlementBox: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  emptySettlementText: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
  },
  statementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  statementRowCreditor: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  statementRowDebtor: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  statementIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statementArrowIcon: {
    fontSize: 15,
  },
  statementMainText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 2,
  },
  statementSubText: {
    fontSize: 11,
    color: '#64748B',
  },
  statementAmountPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  pillCreditor: {
    backgroundColor: '#DCFCE7',
  },
  pillDebtor: {
    backgroundColor: '#FEE2E2',
  },
  pillNeutral: {
    backgroundColor: '#F1F5F9',
  },
  statementAmountText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  textCreditor: {
    color: '#15803D',
  },
  textDebtor: {
    color: '#B91C1C',
  },
  textNeutral: {
    color: '#475569',
  },

  // Attachments
  attachmentsGrid: {
    gap: 8,
    marginTop: 8,
  },
  attachmentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  attachmentIcon: {
    fontSize: 20,
    marginRight: 10,
  },
  attachmentMeta: {
    flex: 1,
  },
  attachmentName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  attachmentSize: {
    fontSize: 11,
    color: '#64748B',
  },
  detailRow: {
    fontSize: 14,
    color: '#334155',
    marginTop: 6,
  },

  // Actions
  actionsContainer: {
    gap: 10,
    marginTop: 8,
  },
  editBtn: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4F46E5',
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  editBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  binBtn: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  binBtnText: {
    color: '#475569',
    fontSize: 14,
    fontWeight: '700',
  },
  dateAndEditedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  editedTag: {
    paddingHorizontal: 2,
    paddingVertical: 1,
  },
  editedTagText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '500',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '85%',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseText: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '700',
  },
  modalScroll: {
    marginBottom: 16,
  },
  modalDoneBtn: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  modalDoneText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
