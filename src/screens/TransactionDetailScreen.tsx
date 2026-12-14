/**
 * KhataCircle — Transaction Detail View
 * Screen 10 specification: Timestamp, counterparty info, notes, shop, attachments,
 * edit history audit (previous 2 edits), edit action, and delete control.
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { PastelBackdrop } from '../components/PastelBackdrop';
import { Attachment, PersonalTransaction, TransactionEdit } from '../types/index';
import { formatCurrency } from '../utils/money';
import { formatReceiptFileName } from '../utils/imagePicker';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { EditPencilIcon } from '../components/svg/LedgerIcons';
import { EditHistoryTable } from '../components/EditHistoryTable';
import { AttachmentPreviewModal, PreviewableAttachment } from '../components/AttachmentPreviewModal';
import { showUndoSnackbar } from '../components/UndoSnackbar';
import {
  PaymentAppIcon,
  PAYMENT_APP_OPTIONS,
  extractTransactionMetaFromNote,
} from '../components/PaymentAppSelector';

type RouteProps = RouteProp<RootStackParamList, 'TransactionDetail'>;
type NavProp = NativeStackNavigationProp<RootStackParamList, 'TransactionDetail'>;

export const TransactionDetailScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProp>();
  const { transactionId } = route.params;
  const { app, isOnline, profile, colors, isDarkMode, themeMode } = useApp();

  const [tx, setTx] = useState<PersonalTransaction | null>(null);
  const [edits, setEdits] = useState<TransactionEdit[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<PreviewableAttachment | null>(null);
  const [isTogglingCalculated, setIsTogglingCalculated] = useState(false);

  const handleToggleCalculated = async () => {
    if (!app || !tx) return;
    setIsTogglingCalculated(true);
    try {
      const updated = await app.transactionRepo.toggleCalculatedCheckpoint(tx.id);
      setTx(updated);
      Alert.alert(
        updated.isCalculated ? 'Marked as Calculated' : 'Mark Removed',
        updated.isCalculated
          ? 'This transaction is now declared as "Calculated till this transaction". You can filter your customer ledger to see entries logged after this point.'
          : 'Calculated milestone removed from this transaction.'
      );
    } catch (err: unknown) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to update transaction');
    } finally {
      setIsTogglingCalculated(false);
    }
  };

  useEffect(() => {
    async function loadData() {
      if (!app) return;
      try {
        const item = await app.transactionRepo.getTransactionById(transactionId);
        setTx(item);

        if (item) {
          // Load previous 2 edits
          const previousEdits = await app.transactionRepo.getTransactionEdits(transactionId, 2);
          setEdits(previousEdits);

          // Load attachments
          const atts = await app.attachmentRepo.getAttachmentsForEntity(transactionId);
          setAttachments(atts);
        }
      } catch (err) {
        console.warn('Failed to load transaction detail:', err);
      } finally {
        setIsLoading(false);
      }
    }
    void loadData();
  }, [app, transactionId]);

  const executeSoftDelete = async () => {
    if (!app) return;
    setIsDeleting(true);
    try {
      await app.transactionRepo.softDeleteTransaction(transactionId, profile?.id);
      navigation.goBack();
      showUndoSnackbar({
        message: 'Transaction moved to Bin',
        onUndo: async () => {
          await app.transactionRepo.restoreTransaction(transactionId);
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

  const handleDelete = () => {
    const confirmMsg =
      'This transaction will be moved to the Recycle Bin and customer balances will update immediately. You can restore it anytime or delete it permanently from the bin.';
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm(`Move to Recycle Bin?\n\n${confirmMsg}`)) {
        void executeSoftDelete();
      }
      return;
    }

    Alert.alert('Move to Recycle Bin', confirmMsg, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Move to Bin',
        style: 'destructive',
        onPress: () => void executeSoftDelete(),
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

  if (!tx) {
    return (
      <View style={[styles.container, { backgroundColor: colors.canvas }]}>
        <Text style={[styles.errorText, { color: colors.inkSecondary }]}>Transaction not found.</Text>
      </View>
    );
  }

  const isGave = tx.type === 'gave';

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <PastelBackdrop />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
    >
      <OfflineBanner />

      {/* Main Amount Card */}
      <View style={[styles.card, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        {tx.isEdited && (
          <View style={styles.editedHeaderBadge}>
            <Text style={[styles.editedHeaderBadgeText, { color: colors.inkTertiary }]}>Edited</Text>
          </View>
        )}

        <Text
          style={[
            styles.amountDisplay,
            { fontFamily: theme.typography.fonts.headingBold },
            isGave ? styles.liabilityText : styles.assetText,
          ]}
        >
          {formatCurrency(tx.amount)}
        </Text>
        <Text style={[styles.typeLabel, { color: colors.inkSecondary }]}>
          {isGave ? 'Maine Diye (You Gave)' : 'Maine Liye (You Got)'}
        </Text>
        <Text style={[styles.dateLabel, { color: colors.inkTertiary }]}>
          {`${new Date(tx.transactionDate).toLocaleDateString('en-IN', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          })} • ${new Date(tx.transactionDate).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          })}`}
        </Text>

        {tx.syncStatus === 'pending' && !isOnline && (
          <View style={styles.syncBadge}>
            <Text style={styles.syncBadgeText}>Waiting to sync</Text>
          </View>
        )}
      </View>

      {/* Details Box */}
      <View style={[styles.detailsCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <Text style={[styles.sectionTitle, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingSemiBold }]}>
          Details
        </Text>
        {(() => {
          const parsedNote = extractTransactionMetaFromNote(tx.note);
          const payOpt = parsedNote.paymentApp
            ? PAYMENT_APP_OPTIONS.find((o) => o.id === parsedNote.paymentApp)
            : null;
          return (
            <>
              {payOpt && (
                <View style={styles.detailItem}>
                  <Text style={[styles.detailKey, { color: colors.inkTertiary }]}>Pay Mode:</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                    <PaymentAppIcon id={payOpt.id} size={18} />
                    <Text style={[styles.detailVal, { color: colors.inkPrimary, flex: 0 }]}>{payOpt.label}</Text>
                  </View>
                </View>
              )}
              {parsedNote.cleanText ? (
                <View style={styles.detailItem}>
                  <Text style={[styles.detailKey, { color: colors.inkTertiary }]}>Note:</Text>
                  <Text style={[styles.detailVal, { color: colors.inkPrimary }]}>{parsedNote.cleanText}</Text>
                </View>
              ) : null}
            </>
          );
        })()}
        {tx.shopBusinessName && (
          <View style={styles.detailItem}>
            <Text style={[styles.detailKey, { color: colors.inkTertiary }]}>Shop:</Text>
            <Text style={[styles.detailVal, { color: colors.inkPrimary }]}>🏪 {tx.shopBusinessName}</Text>
          </View>
        )}
        {tx.locationAddress && (
          <View style={styles.detailItem}>
            <Text style={[styles.detailKey, { color: colors.inkTertiary }]}>Location:</Text>
            <Text style={[styles.detailVal, { color: colors.inkPrimary }]}>📍 {tx.locationAddress}</Text>
          </View>
        )}
      </View>

      {/* Receipts & Attachments Box (Max 2 images, 1 PDF) - Tap to preview */}
      {attachments.length > 0 && (
        <View style={[styles.detailsCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>
            Receipts & Attachments ({attachments.length})
          </Text>
          <View style={styles.attachmentsGrid}>
            {attachments.map((att, idx) => {
              const isPdf = att.mimeType === 'application/pdf';
              const fileUri = att.localUri;
              const displayName = isPdf
                ? 'Invoice Document.pdf'
                : formatReceiptFileName(tx.note, tx.transactionDate, idx + 1);
              return (
                <TouchableOpacity
                  key={att.id}
                  style={[styles.attachmentChip, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}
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
                    <Text style={[styles.attachmentName, { color: colors.inkPrimary }]} numberOfLines={1}>
                      {displayName}
                    </Text>
                    <Text style={[styles.attachmentSize, { color: colors.inkTertiary }]}>
                      {att.fileSize ? `${(att.fileSize / 1024).toFixed(0)} KB • ` : ''}Tap to preview 🔍
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {/* Edit History Audit (Showing previous 2 edits with Now vs Prev table) */}
      {edits.length > 0 && tx && (
        <View style={[styles.detailsCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
          <View style={styles.editSectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>Previous Edits (Last {edits.length})</Text>
            <Text
              style={[
                styles.editAuditBadge,
                {
                  backgroundColor: isDarkMode ? colors.accentYellowBg : '#FEF3C7',
                  color: isDarkMode ? colors.accentYellow : '#B45309',
                },
              ]}
            >
              AUDIT HISTORY
            </Text>
          </View>
          <EditHistoryTable edits={edits} currentTx={tx} />
        </View>
      )}

      {/* Milestone Calculated Notice Banner */}
      {tx?.isCalculated && (
        <View
          style={[
            styles.calculatedNoticeBox,
            {
              backgroundColor: isDarkMode ? colors.accentYellowBg : '#FFFBEB',
              borderColor: isDarkMode ? colors.accentYellow : '#FDE68A',
            },
          ]}
        >
          <Text style={[styles.calculatedNoticeTitle, { color: isDarkMode ? colors.accentYellow : '#92400E' }]}>
            ⚡ Calculated Till Here
          </Text>
          <Text style={[styles.calculatedNoticeDesc, { color: isDarkMode ? colors.inkSecondary : '#B45309' }]}>
            All accounts up to this transaction are marked as finalized and calculated.
          </Text>
        </View>
      )}

      {/* Action Buttons: Calculated Checkpoint, Edit & Delete */}
      <View style={styles.actionsContainer}>
        {tx && (
          <TouchableOpacity
            style={[styles.calculatedBtn, tx.isCalculated && styles.calculatedBtnActive]}
            onPress={handleToggleCalculated}
            disabled={isTogglingCalculated}
            activeOpacity={0.8}
          >
            {isTogglingCalculated ? (
              <ActivityIndicator color={tx.isCalculated ? '#B45309' : '#FFFFFF'} />
            ) : (
              <Text
                style={[styles.calculatedBtnText, tx.isCalculated && styles.calculatedBtnTextActive]}
                numberOfLines={1}
              >
                {tx.isCalculated
                  ? '✓ Calculated Here (Tap to Undo)'
                  : '⚡ Mark Calculated Here'}
              </Text>
            )}
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[
            styles.editBtn,
            {
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              backgroundColor: colors.brandTint,
              borderColor: colors.brandPrimary,
            },
          ]}
          onPress={() =>
            navigation.navigate('AddTransaction', {
              customerId: tx.customerId,
              editTransactionId: tx.id,
            })
          }
          activeOpacity={0.8}
        >
          <EditPencilIcon size={15} color={colors.brandPrimary} />
          <Text style={[styles.editBtnText, { color: colors.brandPrimary }]}>Edit</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.deleteBtn,
            { backgroundColor: colors.liabilityBg, borderColor: colors.liabilityPrimary },
          ]}
          onPress={handleDelete}
          disabled={isDeleting}
          activeOpacity={0.8}
        >
          {isDeleting ? (
            <ActivityIndicator color={colors.liabilityPrimary} />
          ) : (
            <Text style={[styles.deleteBtnText, { color: colors.liabilityPrimary }]}>🗑️ Move to Bin</Text>
          )}
        </TouchableOpacity>
      </View>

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
  errorText: {
    fontSize: 14,
    color: theme.colors.light.inkSecondary,
    textAlign: 'center',
    marginTop: 40,
  },
  card: {
    backgroundColor: theme.colors.light.surface1,
    borderRadius: theme.radius.lg,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
    marginBottom: 16,
  },
  editedHeaderBadge: {
    marginBottom: 4,
  },
  editedHeaderBadgeText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#64748B',
  },
  amountDisplay: {
    fontSize: 34,
    fontWeight: '800',
    marginBottom: 6,
  },
  typeLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.light.inkSecondary,
    marginBottom: 6,
  },
  dateLabel: {
    fontSize: 13,
    color: theme.colors.light.inkTertiary,
  },
  assetText: {
    color: theme.colors.light.assetPrimary,
  },
  liabilityText: {
    color: theme.colors.light.liabilityPrimary,
  },
  syncBadge: {
    marginTop: 10,
    backgroundColor: theme.colors.light.liabilityBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.full,
  },
  syncBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.light.liabilityPrimary,
  },
  detailsCard: {
    backgroundColor: theme.colors.light.surface1,
    borderRadius: theme.radius.md,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.light.inkPrimary,
    marginBottom: 12,
  },
  detailItem: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  detailKey: {
    width: 80,
    fontSize: 13,
    color: theme.colors.light.inkTertiary,
    fontWeight: '600',
  },
  detailVal: {
    flex: 1,
    fontSize: 14,
    color: theme.colors.light.inkPrimary,
    fontWeight: '500',
  },

  // Attachments Grid
  attachmentsGrid: {
    gap: 8,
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

  // Edit History Section
  editSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  editAuditBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: '#D97706',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  editHistoryItem: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  editHistoryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  editHistoryTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#B45309',
  },
  editHistoryDate: {
    fontSize: 10.5,
    color: '#64748B',
  },
  editDetailRow: {
    flexDirection: 'row',
    marginBottom: 3,
  },
  editDetailKey: {
    width: 90,
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  editDetailVal: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
  },

  // Actions Container
  actionsContainer: {
    gap: 10,
    marginTop: 8,
  },
  calculatedNoticeBox: {
    backgroundColor: '#FFFBEB',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1.5,
    borderColor: '#F59E0B',
  },
  calculatedNoticeTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#B45309',
    marginBottom: 2,
  },
  calculatedNoticeDesc: {
    fontSize: 12,
    color: '#78350F',
    lineHeight: 16,
  },
  calculatedBtn: {
    borderRadius: theme.radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: '#D97706',
  },
  calculatedBtnActive: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
  },
  calculatedBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  calculatedBtnTextActive: {
    color: '#B45309',
  },
  editBtn: {
    borderWidth: 1,
    borderColor: '#3B82F6',
    borderRadius: theme.radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
  },
  editBtnText: {
    color: '#2563EB',
    fontSize: 14,
    fontWeight: '700',
  },
  deleteBtn: {
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: theme.radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
  },
  deleteBtnText: {
    color: '#EF4444',
    fontSize: 14,
    fontWeight: '700',
  },
});
