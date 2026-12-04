/**
 * KhataCircle — Blurred Modal Backdrop
 * Renders a Web CSS backdropFilter inside modals, and on iOS/Android
 * activates a root-level BlurView host in the main Activity window so
 * native <Modal> dialogs blur the underlying screen cleanly.
 */

import React, { useEffect, useState, type ComponentRef, type RefObject } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useApp } from '../context/AppContext';

let activeBlurCount = 0;
const listeners = new Set<(active: boolean) => void>();

function notifyBlurListeners() {
  const isActive = activeBlurCount > 0;
  listeners.forEach((cb) => cb(isActive));
}

function registerBlurBackdrop() {
  activeBlurCount += 1;
  notifyBlurListeners();
  return () => {
    activeBlurCount = Math.max(0, activeBlurCount - 1);
    notifyBlurListeners();
  };
}

interface ModalBlurOverlayHostProps {
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
}

export const ModalBlurOverlayHost: React.FC<ModalBlurOverlayHostProps> = ({ blurTarget }) => {
  const { isDarkMode } = useApp();
  const [visible, setVisible] = useState(activeBlurCount > 0);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const listener = (active: boolean) => setVisible(active);
    listeners.add(listener);
    setVisible(activeBlurCount > 0);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  if (Platform.OS === 'web' || !visible) {
    return null;
  }

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <BlurView
        intensity={45}
        tint={isDarkMode ? 'dark' : 'light'}
        blurMethod="dimezisBlurView"
        blurTarget={blurTarget}
        style={StyleSheet.absoluteFill}
      />
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: isDarkMode ? 'rgba(9, 13, 22, 0.35)' : 'rgba(15, 23, 42, 0.22)' },
        ]}
      />
    </View>
  );
};

export const BlurredModalBackdrop: React.FC = () => {
  const { isDarkMode } = useApp();

  useEffect(() => {
    if (Platform.OS === 'web') return;
    return registerBlurBackdrop();
  }, []);

  if (Platform.OS === 'web') {
    return (
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: isDarkMode ? 'rgba(9, 13, 22, 0.55)' : 'rgba(15, 23, 42, 0.4)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
          } as any,
        ]}
      />
    );
  }

  // Native blur is rendered by ModalBlurOverlayHost in the main Activity window.
  return null;
};
