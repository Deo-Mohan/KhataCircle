/**
 * KhataCircle — Application Context & State Provider
 * Provides unified access to the KhataCircleApp DI container, active profile,
 * network connectivity status, and background synchronization state.
 */

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, ReactNode } from 'react';
import { KhataCircleApp, getKhataCircleApp } from '../core/KhataCircleApp';
import { LocalProfile } from '../types/index';
import { ThemeMode, ThemePalette, getThemePalette } from '../utils/theme';

export interface AppContextType {
  app: KhataCircleApp | null;
  isReady: boolean;
  profile: LocalProfile | null;
  isOnline: boolean;
  unreadCount: number;
  isDarkMode: boolean;
  isWalnutMode: boolean;
  themeMode: ThemeMode;
  colors: ThemePalette;
  privacyMode: boolean;
  hapticsEnabled: boolean;
  toggleTheme: () => void;
  setThemeMode: (mode: ThemeMode) => void;
  setPrivacyMode: (enabled: boolean) => Promise<void>;
  setHapticsEnabled: (enabled: boolean) => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  syncNow: () => Promise<void>;
  toggleOnlineStatus: () => void;
}

const AppContext = createContext<AppContextType | null>(null);

export const AppProvider: React.FC<{ children: ReactNode; initialApp?: KhataCircleApp }> = ({
  children,
  initialApp
}) => {
  const [app, setApp] = useState<KhataCircleApp | null>(initialApp || null);
  const [isReady, setIsReady] = useState<boolean>(false);
  const [profile, setProfile] = useState<LocalProfile | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [privacyMode, setPrivacyModeState] = useState<boolean>(false);
  const [hapticsEnabled, setHapticsEnabledState] = useState<boolean>(true);
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem('khatacircle_theme');
      if (saved === 'dark' || saved === 'light' || saved === 'walnut') return saved;
    }
    return 'light';
  });

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem('khatacircle_theme', mode);
      } catch {}
    }
    if (app) {
      void app.secureStorage.set('kc_pref_theme_mode', mode).catch((err) => {
        console.warn('Failed to persist theme mode:', err);
      });
    }
  }, [app]);

  const toggleTheme = useCallback(() => {
    setThemeMode(themeMode === 'dark' ? 'light' : 'dark');
  }, [themeMode, setThemeMode]);

  const isDarkMode = themeMode === 'dark';
  const isWalnutMode = themeMode === 'walnut';
  const colors = useMemo(() => getThemePalette(themeMode), [themeMode]);

  const setPrivacyMode = useCallback(async (enabled: boolean) => {
    setPrivacyModeState(enabled);
    if (app) {
      try {
        await app.secureStorage.set('kc_pref_privacy_hide_balances', String(enabled));
      } catch (err) {
        console.warn('Failed to persist privacy mode:', err);
      }
    }
  }, [app]);

  const setHapticsEnabled = useCallback(async (enabled: boolean) => {
    setHapticsEnabledState(enabled);
    if (app) {
      try {
        await app.secureStorage.set('kc_pref_haptic_feedback', String(enabled));
      } catch (err) {
        console.warn('Failed to persist haptic feedback preference:', err);
      }
    }
  }, [app]);

  const refreshProfile = useCallback(async () => {
    if (!app) return;
    try {
      const p = await app.profileRepo.getProfile();
      setProfile(p);
    } catch (err) {
      console.warn('Failed to refresh profile:', err);
    }
  }, [app]);

  const refreshNotifications = useCallback(async () => {
    if (!app || !profile) return;
    try {
      const unread = await app.notificationService.getNotifications(profile.googleEmail || profile.id, true);
      setUnreadCount(unread.length);
    } catch {
      setUnreadCount(0);
    }
  }, [app, profile]);

  const syncNow = useCallback(async () => {
    if (!app) return;
    try {
      await app.syncEngine.syncPending();
      await refreshProfile();
      await refreshNotifications();
    } catch (err) {
      console.warn('Manual sync failed:', err);
    }
  }, [app, refreshProfile, refreshNotifications]);

  const toggleOnlineStatus = useCallback(() => {
    if (!app) return;
    const nextStatus = app.connectivity.isOnline() ? 'offline' : 'online';
    app.connectivity.setStatus(nextStatus);
    setIsOnline(nextStatus === 'online');
  }, [app]);

  // Initial setup
  useEffect(() => {
    let isMounted = true;
    let unsubCallback: (() => void) | null = null;

    async function init() {
      try {
        const appInstance = initialApp || (await getKhataCircleApp());
        if (!isMounted) return;
        setApp(appInstance);
        setIsOnline(appInstance.connectivity.isOnline());

        const [initialProfile, savedPrivacy, savedHaptics, savedTheme] = await Promise.all([
          appInstance.profileRepo.getProfile(),
          appInstance.secureStorage.get('kc_pref_privacy_hide_balances'),
          appInstance.secureStorage.get('kc_pref_haptic_feedback'),
          appInstance.secureStorage.get('kc_pref_theme_mode'),
        ]);
        if (isMounted) {
          if (savedTheme === 'dark' || savedTheme === 'light' || savedTheme === 'walnut') {
            setThemeModeState(savedTheme);
          }
          if (savedPrivacy !== null) {
            setPrivacyModeState(savedPrivacy === 'true');
          }
          if (savedHaptics !== null) {
            setHapticsEnabledState(savedHaptics === 'true');
          }
          setProfile(initialProfile);
          if (initialProfile) {
            const unread = await appInstance.notificationService.getNotifications(
              initialProfile.googleEmail || initialProfile.id,
              true
            );
            setUnreadCount(unread.length);
          }
          setIsReady(true);
        }

        // Subscribe to network connectivity changes
        const unsub = appInstance.connectivity.subscribe((status) => {
          if (isMounted) {
            setIsOnline(status === 'online');
          }
        });
        unsubCallback = unsub;
      } catch (err) {
        console.error('Failed to initialize KhataCircle AppContext:', err);
        if (isMounted) setIsReady(true);
      }
    }

    void init();

    return () => {
      isMounted = false;
      if (unsubCallback) {
        unsubCallback();
      }
    };
  }, [initialApp]);

  return (
    <AppContext.Provider
      value={{
        app,
        isReady,
        profile,
        isOnline,
        unreadCount,
        isDarkMode,
        isWalnutMode,
        themeMode,
        colors,
        privacyMode,
        hapticsEnabled,
        toggleTheme,
        setThemeMode,
        setPrivacyMode,
        setHapticsEnabled,
        refreshProfile,
        refreshNotifications,
        syncNow,
        toggleOnlineStatus
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextType {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return ctx;
}
