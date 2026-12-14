/**
 * KhataCircle — Attachment Preview Modal
 * Supports pinch-to-zoom, pan, double-tap zoom, on-device Download/Save, and Share
 * for receipt photos and PDF documents.
 */

import React, { useRef, useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Platform,
  Animated,
  PanResponder,
  ActivityIndicator,
} from 'react-native';
import * as Sharing from 'expo-sharing';
import { runWithoutAutoLock } from '../utils/appLockGuard';
import { BlurredModalBackdrop } from './BlurredModalBackdrop';
import { PastelBackdrop } from './PastelBackdrop';
import { ShareNetworkIcon, DownloadTrayIcon } from './svg/LedgerIcons';
import { useApp } from '../context/AppContext';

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
  const { colors, isDarkMode, themeMode } = useApp();
  const [zoomDisplay, setZoomDisplay] = useState(1);
  const [isBusy, setIsBusy] = useState(false);

  const scaleAnim = useRef(new Animated.Value(1)).current;
  const panAnim = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;

  const currentScaleRef = useRef(1);
  const currentPanRef = useRef({ x: 0, y: 0 });
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef(1);
  const panStartRef = useRef({ x: 0, y: 0 });
  const panOriginGestureRef = useRef<{ dx: number; dy: number } | null>(null);
  const wasPinchingRef = useRef(false);
  const lastTapRef = useRef(0);

  const applyZoom = (nextScale: number) => {
    const clamped = Math.max(1, Math.min(4, Number(nextScale.toFixed(2))));
    currentScaleRef.current = clamped;
    setZoomDisplay(clamped);
    Animated.spring(scaleAnim, {
      toValue: clamped,
      useNativeDriver: Platform.OS !== 'web',
      friction: 7,
      tension: 80,
    }).start();

    if (clamped === 1) {
      currentPanRef.current = { x: 0, y: 0 };
      Animated.spring(panAnim, {
        toValue: { x: 0, y: 0 },
        useNativeDriver: Platform.OS !== 'web',
        friction: 7,
        tension: 80,
      }).start();
    }
  };

  useEffect(() => {
    if (visible) {
      currentScaleRef.current = 1;
      currentPanRef.current = { x: 0, y: 0 };
      scaleAnim.setValue(1);
      panAnim.setValue({ x: 0, y: 0 });
      setZoomDisplay(1);
      pinchStartDistRef.current = null;
      panOriginGestureRef.current = null;
      wasPinchingRef.current = false;
    }
  }, [visible, attachment?.uri, scaleAnim, panAnim]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        const touches = evt.nativeEvent.touches;
        const t0 = touches[0];
        const t1 = touches[1];
        if (touches.length >= 2 && t0 && t1) {
          const dx = t0.pageX - t1.pageX;
          const dy = t0.pageY - t1.pageY;
          pinchStartDistRef.current = Math.hypot(dx, dy);
          pinchStartScaleRef.current = currentScaleRef.current;
          wasPinchingRef.current = true;
        } else {
          pinchStartDistRef.current = null;
          wasPinchingRef.current = false;
          panStartRef.current = { ...currentPanRef.current };
          panOriginGestureRef.current = { dx: 0, dy: 0 };
        }
      },
      onPanResponderMove: (evt, gestureState) => {
        const touches = evt.nativeEvent.touches;
        const t0 = touches[0];
        const t1 = touches[1];
        if (touches.length >= 2 && t0 && t1) {
          const dx = t0.pageX - t1.pageX;
          const dy = t0.pageY - t1.pageY;
          const dist = Math.hypot(dx, dy);
          if (!pinchStartDistRef.current || pinchStartDistRef.current < 10) {
            pinchStartDistRef.current = dist;
            pinchStartScaleRef.current = currentScaleRef.current;
            wasPinchingRef.current = true;
            return;
          }
          const nextScale = Math.max(
            1,
            Math.min(4, pinchStartScaleRef.current * (dist / pinchStartDistRef.current))
          );
          currentScaleRef.current = nextScale;
          scaleAnim.setValue(nextScale);
          wasPinchingRef.current = true;
        } else if (currentScaleRef.current > 1) {
          // If transitioning from 2-finger pinch to 1-finger pan, anchor origin to avoid jump
          if (wasPinchingRef.current || !panOriginGestureRef.current) {
            wasPinchingRef.current = false;
            panStartRef.current = { ...currentPanRef.current };
            panOriginGestureRef.current = { dx: gestureState.dx, dy: gestureState.dy };
            return;
          }
          const deltaX = gestureState.dx - panOriginGestureRef.current.dx;
          const deltaY = gestureState.dy - panOriginGestureRef.current.dy;
          const maxOffset = (currentScaleRef.current - 1) * 160;
          const nextX = Math.max(-maxOffset, Math.min(maxOffset, panStartRef.current.x + deltaX));
          const nextY = Math.max(-maxOffset, Math.min(maxOffset, panStartRef.current.y + deltaY));
          currentPanRef.current = { x: nextX, y: nextY };
          panAnim.setValue({ x: nextX, y: nextY });
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        const didPinch = wasPinchingRef.current;
        pinchStartDistRef.current = null;
        panOriginGestureRef.current = null;
        wasPinchingRef.current = false;

        if (currentScaleRef.current <= 1.05) {
          applyZoom(1);
        } else {
          setZoomDisplay(Number(currentScaleRef.current.toFixed(1)));
        }

        // Detect double-tap (only when not finishing a pinch)
        if (!didPinch && Math.abs(gestureState.dx) < 6 && Math.abs(gestureState.dy) < 6) {
          const now = Date.now();
          if (now - lastTapRef.current < 280) {
            applyZoom(currentScaleRef.current > 1.2 ? 1 : 2.5);
            lastTapRef.current = 0;
          } else {
            lastTapRef.current = now;
          }
        }
      },
      onPanResponderTerminate: () => {
        pinchStartDistRef.current = null;
        panOriginGestureRef.current = null;
        wasPinchingRef.current = false;
        setZoomDisplay(Number(currentScaleRef.current.toFixed(1)));
      },
    })
  ).current;

  if (!attachment) return null;

  const isImage = attachment.mimeType.startsWith('image/');
  const isPdf = attachment.mimeType === 'application/pdf';
  const defaultFileName =
    attachment.fileName || (isImage ? `KhataCircle_Receipt_${Date.now()}.jpg` : 'Invoice_Document.pdf');

  const ensureLocalFileUri = async (): Promise<string> => {
    if (!/^https?:\/\//i.test(attachment.uri)) {
      return attachment.uri;
    }
    const { File, Paths } = await import('expo-file-system');
    const dest = new File(Paths.cache, defaultFileName);
    const downloaded = await File.downloadFileAsync(attachment.uri, dest, { idempotent: true });
    return downloaded.uri;
  };

  const handleShare = async () => {
    setIsBusy(true);
    try {
      if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          try {
            const resp = await fetch(attachment.uri);
            const blob = await resp.blob();
            const file = new File([blob], defaultFileName, { type: attachment.mimeType });
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
              await navigator.share({ files: [file], title: defaultFileName });
              return;
            }
          } catch {
            // fallback to download on web
          }
        }
        await handleDownload();
        return;
      }

      const isAvailable = await Sharing.isAvailableAsync();
      if (!isAvailable) {
        Alert.alert('Notice', 'File sharing is not available on this device.');
        return;
      }

      const localUri = await ensureLocalFileUri();
      await runWithoutAutoLock(() =>
        Sharing.shareAsync(localUri, {
          mimeType: attachment.mimeType,
          dialogTitle: defaultFileName,
        })
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to share attachment';
      Alert.alert('Share Error', msg);
    } finally {
      setIsBusy(false);
    }
  };

  const handleDownload = async () => {
    setIsBusy(true);
    try {
      if (Platform.OS === 'web') {
        if (typeof document !== 'undefined') {
          let href = attachment.uri;
          let revokeUrl: string | null = null;
          if (/^https?:\/\//i.test(attachment.uri)) {
            const resp = await fetch(attachment.uri);
            const blob = await resp.blob();
            href = URL.createObjectURL(blob);
            revokeUrl = href;
          }
          const a = document.createElement('a');
          a.href = href;
          a.download = defaultFileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          if (revokeUrl) {
            setTimeout(() => URL.revokeObjectURL(revokeUrl!), 2000);
          }
        }
        return;
      }

      const localUri = await ensureLocalFileUri();

      if (Platform.OS === 'android') {
        const legacyFs = await import('expo-file-system/legacy');
        const permissions = await runWithoutAutoLock(() =>
          legacyFs.StorageAccessFramework.requestDirectoryPermissionsAsync()
        );
        if (!permissions.granted) return;

        const base64 = await legacyFs.readAsStringAsync(localUri, {
          encoding: legacyFs.EncodingType.Base64,
        });
        const destUri = await legacyFs.StorageAccessFramework.createFileAsync(
          permissions.directoryUri,
          defaultFileName,
          attachment.mimeType
        );
        await legacyFs.writeAsStringAsync(destUri, base64, {
          encoding: legacyFs.EncodingType.Base64,
        });
        Alert.alert('Saved', `"${defaultFileName}" has been downloaded.`);
        return;
      }

      // iOS: open system Save/Share sheet ("Save Image" / "Save to Files")
      await runWithoutAutoLock(() =>
        Sharing.shareAsync(localUri, {
          mimeType: attachment.mimeType,
          dialogTitle: `Save ${defaultFileName}`,
        })
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to download attachment';
      Alert.alert('Download Error', msg);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.overlay, { backgroundColor: 'transparent' }]}>
        <BlurredModalBackdrop />
        <View
          style={[
            styles.modalContent,
            {
              backgroundColor: colors.surface1,
              borderColor: themeMode === 'pastel' ? '#A5B4FC' : colors.borderSubtle,
            },
          ]}
        >
          <PastelBackdrop />
          {/* Header */}
          <View
            style={[
              styles.header,
              {
                backgroundColor: isDarkMode ? '#1F2937' : colors.surface2,
                borderBottomColor: colors.borderSubtle,
              },
            ]}
          >
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={[styles.title, { color: colors.inkPrimary }]} numberOfLines={1}>
                {attachment.fileName || (isImage ? 'Receipt Photo' : 'Invoice PDF')}
              </Text>
              <Text style={[styles.metaSubtext, { color: colors.inkSecondary }]}>
                {isImage ? '📷 Pinch or double-tap to zoom' : '📄 PDF Document'}
                {attachment.fileSize ? ` • ${(attachment.fileSize / 1024).toFixed(0)} KB` : ''}
              </Text>
            </View>

            <TouchableOpacity
              style={[
                styles.closeIconBtn,
                { backgroundColor: isDarkMode ? '#374151' : '#E2E8F0' },
              ]}
              onPress={onClose}
            >
              <Text style={[styles.closeIconText, { color: colors.inkPrimary }]}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Body Preview */}
          <View style={styles.body}>
            {isImage ? (
              <View style={styles.imageContainer} {...panResponder.panHandlers}>
                <Animated.Image
                  source={{ uri: attachment.uri }}
                  style={[
                    styles.imagePreview,
                    {
                      transform: [
                        { translateX: panAnim.x },
                        { translateY: panAnim.y },
                        { scale: scaleAnim },
                      ],
                    },
                  ]}
                  resizeMode="contain"
                />
                {/* Zoom Controls Overlay */}
                <View style={styles.zoomBar}>
                  <TouchableOpacity
                    style={styles.zoomBtn}
                    onPress={() => applyZoom(currentScaleRef.current - 0.5)}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.zoomBtnText}>−</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.zoomLabelBtn}
                    onPress={() => applyZoom(1)}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.zoomLabelText}>{zoomDisplay.toFixed(1)}x</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.zoomBtn}
                    onPress={() => applyZoom(currentScaleRef.current + 0.5)}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.zoomBtnText}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : isPdf ? (
              <View
                style={[
                  styles.pdfContainer,
                  {
                    backgroundColor: isDarkMode ? '#1F2937' : colors.surface2,
                    borderColor: colors.borderSubtle,
                  },
                ]}
              >
                <Text style={styles.pdfIcon}>📄</Text>
                <Text style={[styles.pdfTitle, { color: colors.inkPrimary }]}>
                  {attachment.fileName || 'Invoice Document.pdf'}
                </Text>
                <Text style={[styles.pdfSubtext, { color: colors.inkSecondary }]}>
                  Portable Document Format (PDF)
                </Text>
              </View>
            ) : (
              <View
                style={[
                  styles.pdfContainer,
                  {
                    backgroundColor: isDarkMode ? '#1F2937' : colors.surface2,
                    borderColor: colors.borderSubtle,
                  },
                ]}
              >
                <Text style={styles.pdfIcon}>📎</Text>
                <Text style={[styles.pdfTitle, { color: colors.inkPrimary }]}>Attachment</Text>
              </View>
            )}
          </View>

          {/* Footer Actions: Download, Share, Close */}
          <View
            style={[
              styles.footer,
              { backgroundColor: colors.surface1, borderTopColor: colors.borderSubtle },
            ]}
          >
            {isBusy ? (
              <ActivityIndicator size="small" color={colors.brandPrimary} style={{ marginVertical: 10 }} />
            ) : (
              <View style={styles.footerRow}>
                <TouchableOpacity
                  style={[
                    styles.footerBtn,
                    {
                      backgroundColor: isDarkMode ? '#1F2937' : colors.surface2,
                      marginRight: 8,
                    },
                  ]}
                  onPress={() => void handleDownload()}
                  activeOpacity={0.8}
                >
                  <View style={styles.footerBtnInner}>
                    <DownloadTrayIcon size={16} color={colors.inkPrimary} style={{ marginRight: 6 }} />
                    <Text style={[styles.footerBtnText, { color: colors.inkPrimary }]}>
                      Save
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.footerBtn,
                    {
                      backgroundColor: colors.brandPrimary,
                      marginRight: 8,
                    },
                  ]}
                  onPress={() => void handleShare()}
                  activeOpacity={0.85}
                >
                  <View style={styles.footerBtnInner}>
                    <ShareNetworkIcon
                      size={16}
                      color={themeMode === 'walnut' ? colors.canvas : '#FFFFFF'}
                      style={{ marginRight: 6 }}
                    />
                    <Text
                      style={[
                        styles.footerBtnText,
                        { color: themeMode === 'walnut' ? colors.canvas : '#FFFFFF' },
                      ]}
                    >
                      Share
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.footerCloseBtn,
                    { backgroundColor: isDarkMode ? '#374151' : colors.surface2 },
                  ]}
                  onPress={onClose}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.footerBtnText, { color: colors.inkSecondary }]}>
                    Close
                  </Text>
                </TouchableOpacity>
              </View>
            )}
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
    maxWidth: 500,
    maxHeight: '88%',
    borderRadius: 20,
    borderWidth: 1,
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
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
  },
  metaSubtext: {
    fontSize: 12,
    marginTop: 2,
  },
  closeIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeIconText: {
    fontSize: 14,
    fontWeight: '800',
  },
  body: {
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 260,
  },
  imageContainer: {
    width: '100%',
    height: 360,
    borderRadius: 14,
    backgroundColor: '#0F172A',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imagePreview: {
    width: '100%',
    height: '100%',
  },
  zoomBar: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    borderRadius: 999,
    paddingHorizontal: 4,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  zoomBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  zoomLabelBtn: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  zoomLabelText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  pdfContainer: {
    width: '100%',
    padding: 24,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
  },
  pdfIcon: {
    fontSize: 52,
    marginBottom: 10,
  },
  pdfTitle: {
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 4,
  },
  pdfSubtext: {
    fontSize: 12,
    textAlign: 'center',
  },
  footer: {
    padding: 14,
    borderTopWidth: 1,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  footerBtn: {
    flex: 1,
    paddingVertical: 12,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 14,
    alignItems: 'center',
  },
  footerCloseBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 14,
    alignItems: 'center',
  },
  footerBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
