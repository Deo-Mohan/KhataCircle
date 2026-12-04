/**
 * KhataCircle / KhataCircle — Attachment Preview Modal
 * Allows previewing attached receipts (Photos) and Invoice documents (PDF).
 */

import React from 'react';
import {
  View,
  Text,
  Modal,
  Image,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import * as Sharing from 'expo-sharing';
import { runWithoutAutoLock } from '../utils/appLockGuard';
import { BlurredModalBackdrop } from './BlurredModalBackdrop';

export interface PreviewableAttachment {
  uri: string;
  mimeType: string;
  fileName?: string;
  fileSize?: number;
}

interface AttachmentPreviewModalProps {
  visible: boolean;
  attachment: PreviewableAttachment | null;
  onClose: () => void;
}

export const AttachmentPreviewModal: React.FC<AttachmentPreviewModalProps> = ({
  visible,
  attachment,
  onClose,
}) => {
  if (!attachment) return null;

  const isImage = attachment.mimeType.startsWith('image/');
  const isPdf = attachment.mimeType === 'application/pdf';

  const handleShareOrOpen = async () => {
    try {
      const isAvailable = await Sharing.isAvailableAsync();
      if (!isAvailable) {
        Alert.alert('Notice', 'File sharing is not available on this platform/simulator.');
        return;
      }
      await runWithoutAutoLock(() =>
        Sharing.shareAsync(attachment.uri, {
          mimeType: attachment.mimeType,
          dialogTitle: attachment.fileName || 'Open Document',
        })
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to open document';
      Alert.alert('Error', msg);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={[styles.overlay, { backgroundColor: 'transparent' }]}>
        <BlurredModalBackdrop />
        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.title} numberOfLines={1}>
                {attachment.fileName || (isImage ? 'Receipt Photo' : 'Invoice PDF')}
              </Text>
              <Text style={styles.metaSubtext}>
                {isImage ? '📷 Image File' : '📄 PDF Document'}
                {attachment.fileSize ? ` • ${(attachment.fileSize / 1024).toFixed(0)} KB` : ''}
              </Text>
            </View>

            <TouchableOpacity style={styles.closeIconBtn} onPress={onClose}>
              <Text style={styles.closeIconText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Body Preview */}
          <View style={styles.body}>
            {isImage ? (
              <View style={styles.imageContainer}>
                <Image
                  source={{ uri: attachment.uri }}
                  style={styles.imagePreview}
                  resizeMode="contain"
                />
              </View>
            ) : isPdf ? (
              <View style={styles.pdfContainer}>
                <Text style={styles.pdfIcon}>📄</Text>
                <Text style={styles.pdfTitle}>{attachment.fileName || 'Invoice Document.pdf'}</Text>
                <Text style={styles.pdfSubtext}>
                  Portable Document Format (PDF)
                </Text>
                <TouchableOpacity style={styles.openPdfBtn} onPress={handleShareOrOpen}>
                  <Text style={styles.openPdfBtnText}>Open / Share PDF</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.pdfContainer}>
                <Text style={styles.pdfIcon}>📎</Text>
                <Text style={styles.pdfTitle}>Attachment</Text>
              </View>
            )}
          </View>

          {/* Footer Actions */}
          <View style={styles.footer}>
            <TouchableOpacity style={styles.actionCloseBtn} onPress={onClose}>
              <Text style={styles.actionCloseBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalContent: {
    width: '100%',
    maxHeight: '85%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  metaSubtext: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  closeIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeIconText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#475569',
  },
  body: {
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 260,
  },
  imageContainer: {
    width: '100%',
    height: 320,
    borderRadius: 12,
    backgroundColor: '#0F172A',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imagePreview: {
    width: '100%',
    height: '100%',
  },
  pdfContainer: {
    width: '100%',
    padding: 24,
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  pdfIcon: {
    fontSize: 52,
    marginBottom: 10,
  },
  pdfTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 4,
  },
  pdfSubtext: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 16,
    textAlign: 'center',
  },
  openPdfBtn: {
    backgroundColor: '#3B82F6',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  openPdfBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  footer: {
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  actionCloseBtn: {
    backgroundColor: '#F1F5F9',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  actionCloseBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#334155',
  },
});
