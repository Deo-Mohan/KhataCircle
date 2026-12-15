/**
 * KhataCircle — Application Context & State Provider
 * Provides unified access to the KhataCircleApp DI container, active profile,
 * network connectivity status, and background synchronization state.
 */

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, ReactNode } from 'react';
import { KhataCircleApp, getKhataCircleApp } from '../core/KhataCircleApp';
import { LocalProfile } from '../types/index';
import { ThemeMode, ThemePalette, getThemePalette } from '../utils/theme';
import {
  CurrencyCode,
  CurrencyConfig,
  SUPPORTED_CURRENCIES,
  isSupportedCurrency,
  setActiveCurrencyCode,
} from '../utils/money';
import { setActiveSummaryLanguage } from '../utils/whatsappSummary';
import {
  AppLanguage,
  DownloadableLanguage,
  TranslationKey,
  isBuiltinLanguage,
  isSupportedLanguage,
  translate,
} from '../i18n/translations';
import {
  loadCachedLanguagePacks,
  fetchAndSaveLanguagePack,
  deleteCachedLanguagePack,
} from '../services/LanguagePackService';

export interface AppContextType {
  app: KhataCircleApp | null;
  isReady: boolean;
  profile: LocalProfile | null;
  isOnline: boolean;
  unreadCount: number;
  isDarkMode: boolean;
  isWalnutMode: boolean;
  themeMode: ThemeMode;
  currencyCode: CurrencyCode;
  currency: CurrencyConfig;
  language: AppLanguage;
  downloadedLanguages: DownloadableLanguage[];
  colors: ThemePalette;
  privacyMode: boolean;
  hapticsEnabled: boolean;
  toggleTheme: () => void;
  setThemeMode: (mode: ThemeMode) => void;
  setCurrencyCode: (code: CurrencyCode) => void;
  setLanguage: (lang: AppLanguage) => Promise<void>;
  downloadLanguagePack: (code: DownloadableLanguage) => Promise<void>;
  removeLanguagePack: (code: DownloadableLanguage) => Promise<void>;
  t: (key: TranslationKey) => string;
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
  const [downloadedPacks, setDownloadedPacks] = useState<Record<string, Record<string, string>>>({});
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    let initial: AppLanguage = 'hinglish';
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem('khatacircle_language');
      if (saved && isSupportedLanguage(saved)) initial = saved;
    }
    setActiveSummaryLanguage(initial);
    return initial;
  });
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem('khatacircle_theme');
      if (saved === 'dark' || saved === 'light' || saved === 'walnut' || saved === 'dim' || saved === 'pastel') return saved;
    }
    return 'light';
  });
  const [currencyCode, setCurrencyCodeState] = useState<CurrencyCode>(() => {
    let initial: CurrencyCode = 'INR';
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem('khatacircle_currency');
      if (saved && isSupportedCurrency(saved)) initial = saved;
    }
    setActiveCurrencyCode(initial);
    return initial;
  });

  const setCurrencyCode = useCallback((code: CurrencyCode) => {
    setActiveCurrencyCode(code);
    setCurrencyCodeState(code);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem('khatacircle_currency', code);
      } catch {}
    }
    if (app) {
      void app.secureStorage.set('kc_pref_currency_code', code).catch((err) => {
        console.warn('Failed to persist currency code:', err);
      });
    }
  }, [app]);

  const currency =
    SUPPORTED_CURRENCIES.find((c) => c.code === currencyCode) || SUPPORTED_CURRENCIES[0]!;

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

  const isDarkMode = themeMode === 'dark' || themeMode === 'dim';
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

  const setLanguage = useCallback(async (lang: AppLanguage) => {
    setActiveSummaryLanguage(lang);
    setLanguageState(lang);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem('khatacircle_language', lang);
      } catch {}
    }
    if (app) {
      try {
        await app.secureStorage.set('kc_pref_language', lang);
      } catch (err) {
        console.warn('Failed to persist language preference:', err);
      }
    }
  }, [app]);

  const downloadLanguagePack = useCallback(async (code: DownloadableLanguage) => {
    const pack = await fetchAndSaveLanguagePack(code, app?.secureStorage);
    setDownloadedPacks((prev) => ({ ...prev, [code]: pack }));
    await setLanguage(code);
  }, [app, setLanguage]);

  const removeLanguagePack = useCallback(async (code: DownloadableLanguage) => {
    await deleteCachedLanguagePack(code, app?.secureStorage);
    setDownloadedPacks((prev) => {
      const next = { ...prev };
      delete next[code];
      return next;
    });
    if (language === code) {
      await setLanguage('hinglish');
    }
  }, [app, language, setLanguage]);

  const downloadedLanguages = useMemo(
    () => Object.keys(downloadedPacks) as DownloadableLanguage[],
    [downloadedPacks]
  );

  const t = useCallback(
    (key: TranslationKey) => translate(language, key, downloadedPacks[language]),
    [language, downloadedPacks]
  );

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

        const [initialProfile, savedPrivacy, savedHaptics, savedTheme, savedCurrency, savedLang, cachedPacks] = await Promise.all([
          appInstance.profileRepo.getProfile(),
          appInstance.secureStorage.get('kc_pref_privacy_hide_balances'),
          appInstance.secureStorage.get('kc_pref_haptic_feedback'),
          appInstance.secureStorage.get('kc_pref_theme_mode'),
          appInstance.secureStorage.get('kc_pref_currency_code'),
          appInstance.secureStorage.get('kc_pref_language'),
          loadCachedLanguagePacks(appInstance.secureStorage),
        ]);
        if (isMounted) {
          setDownloadedPacks(cachedPacks);
          if (savedCurrency && isSupportedCurrency(savedCurrency)) {
            setActiveCurrencyCode(savedCurrency);
            setCurrencyCodeState(savedCurrency);
          }
          if (savedTheme === 'dark' || savedTheme === 'light' || savedTheme === 'walnut' || savedTheme === 'dim' || savedTheme === 'pastel') {
            setThemeModeState(savedTheme);
          }
          if (savedLang && isSupportedLanguage(savedLang)) {
            if (isBuiltinLanguage(savedLang) || cachedPacks[savedLang]) {
              setActiveSummaryLanguage(savedLang);
              setLanguageState(savedLang);
            } else {
              setActiveSummaryLanguage('hinglish');
              setLanguageState('hinglish');
            }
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
        currencyCode,
        currency,
        language,
        downloadedLanguages,
        colors,
        privacyMode,
        hapticsEnabled,
        toggleTheme,
        setThemeMode,
        setCurrencyCode,
        setLanguage,
        downloadLanguagePack,
        removeLanguagePack,
        t,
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
