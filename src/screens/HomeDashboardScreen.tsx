/**
 * KhataCircle — Main Home Dashboard Screen
 * High-contrast overview across Personal Khata and Circles,
 * tactile tab switch, unread notification counter, and quick navigation.
 * Properly padded below the smartphone system status bar (time, battery, network).
 */

import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute, useFocusEffect, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { CustomerListScreen } from './CustomerListScreen';
import { GroupListScreen } from './GroupListScreen';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';
import { KhataCircleWordmark } from '../components/svg/KhataCircleLogo';
import { GroupsUsersIcon, PersonalLedgerIcon } from '../components/svg/LedgerIcons';
import { GlidingTabs } from '../components/GlidingTabs';
import { AvatarBadge } from '../components/AvatarBadge';
import { PastelBackdrop } from '../components/PastelBackdrop';

type RouteProps = RouteProp<RootStackParamList, 'MainTabs'>;
type NavProp = NativeStackNavigationProp<RootStackParamList, 'MainTabs'>;

const TAB_SWITCH_SKELETON_MS = 130;

export const HomeDashboardScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProp>();
  const { profile, unreadCount, isDarkMode, themeMode, colors, t } = useApp();
  const insets = useSafeAreaInsets();

  const initialTab = route.params?.screen?.toLowerCase() === 'circles' ? 'circles' : 'personal';
  const [activeTab, setActiveTab] = useState<'personal' | 'circles'>(initialTab);
  const [hasMountedPersonal, setHasMountedPersonal] = useState(initialTab === 'personal');
  const [hasMountedCircles, setHasMountedCircles] = useState(initialTab === 'circles');
  const [isSwitchingTab, setIsSwitchingTab] = useState(false);
  const [tabTransitionTick, setTabTransitionTick] = useState(0);
  const switchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (switchTimerRef.current) {
        clearTimeout(switchTimerRef.current);
      }
    };
  }, []);

  const handleSwitchTab = useCallback(
    (nextTab: 'personal' | 'circles') => {
      if (nextTab === activeTab) return;
      if (switchTimerRef.current) {
        clearTimeout(switchTimerRef.current);
      }
      if (nextTab === 'personal') setHasMountedPersonal(true);
      if (nextTab === 'circles') setHasMountedCircles(true);
      setActiveTab(nextTab);
      setIsSwitchingTab(true);
      setTabTransitionTick((prev) => prev + 1);
      switchTimerRef.current = setTimeout(() => {
        setIsSwitchingTab(false);
        switchTimerRef.current = null;
      }, TAB_SWITCH_SKELETON_MS);
    },
    [activeTab]
  );

  // Consume route.params.screen ONCE and clear it immediately
  // so that back-navigation from child screens (e.g. AddCustomer) never re-triggers a tab switch
  useFocusEffect(
    useCallback(() => {
      const target = route.params?.screen?.toLowerCase();
      if (target === 'circles') {
        handleSwitchTab('circles');
        navigation.setParams({ screen: undefined } as any);
      } else if (target === 'personal') {
        handleSwitchTab('personal');
        navigation.setParams({ screen: undefined } as any);
      }
    }, [route.params?.screen, navigation, handleSwitchTab])
  );

  // Ensure top bar never overlaps Android / iOS status bar (time, Wi-Fi, battery %)
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight || 24) : 0
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <PastelBackdrop />
      {/* Top App Bar with System Status Bar Padding */}
      <View
        style={[
          styles.topBar,
          {
            paddingTop: topInset + 8,
            backgroundColor: colors.surface1,
            borderBottomColor: isDarkMode ? '#1E293B' : colors.borderBold,
          },
        ]}
      >
        <TouchableOpacity
          style={styles.profileSection}
          onPress={() => navigation.navigate('Settings')}
          activeOpacity={0.8}
        >
          <AvatarBadge
            name={profile?.displayName || 'E'}
            imageUrl={profile?.avatarUrl}
            size={42}
            borderRadius={10}
            isDarkMode={isDarkMode}
            style={{ marginRight: 10 }}
          />
          <View style={styles.profileTextWrap}>
            <KhataCircleWordmark textSize={16} />
            {profile?.displayName ? (
              <Text
                style={[styles.workspaceGreeting, { color: colors.inkSecondary, fontSize: 12, fontWeight: '600', marginTop: 1 }]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {profile.displayName}
              </Text>
            ) : null}
          </View>
        </TouchableOpacity>

        {/* Right Action Icons: Shopping List & Notifications */}
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity
            style={[
              styles.bellBtn,
              {
                marginRight: 8,
                backgroundColor:
                  themeMode === 'pastel'
                    ? '#FEF3C7'
                    : isDarkMode
                    ? '#1F2937'
                    : colors.surface1,
                borderColor:
                  themeMode === 'pastel'
                    ? '#F59E0B'
                    : isDarkMode
                    ? '#374151'
                    : colors.borderBold,
              },
            ]}
            onPress={() => navigation.navigate('ShoppingList')}
            activeOpacity={0.7}
          >
            <Text style={styles.bellIcon}>🛒</Text>
          </TouchableOpacity>

          {/* Notifications Icon with Badge */}
          <TouchableOpacity
            style={[
              styles.bellBtn,
              {
                backgroundColor:
                  themeMode === 'pastel'
                    ? '#E0F2FE'
                    : isDarkMode
                    ? '#1F2937'
                    : colors.surface1,
                borderColor:
                  themeMode === 'pastel'
                    ? '#38BDF8'
                    : isDarkMode
                    ? '#374151'
                    : colors.borderBold,
              },
            ]}
            onPress={() => navigation.navigate('NotificationCenter')}
            activeOpacity={0.7}
          >
            <Text style={styles.bellIcon}>🔔</Text>
            {unreadCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>
                  {unreadCount > 9 ? '9+' : unreadCount}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      <OfflineBanner />

      {/* Primary Gliding Tab Switcher */}
      <View style={[styles.tabSwitcherContainer, { backgroundColor: themeMode === 'pastel' ? 'transparent' : colors.canvas }]}>
        <GlidingTabs
          activeKey={activeTab}
          isDarkMode={isDarkMode}
          themeMode={themeMode}
          onChange={(key) => {
            handleSwitchTab(key === 'circles' ? 'circles' : 'personal');
            navigation.setParams({ screen: undefined } as any);
          }}
          tabs={[
            {
              key: 'personal',
              label: t('tabs.personal'),
              renderIcon: (color) => <PersonalLedgerIcon size={15} color={color} />,
            },
            {
              key: 'circles',
              label: t('tabs.groups'),
              renderIcon: (color) => <GroupsUsersIcon size={15} color={color} />,
            },
          ]}
        />
      </View>

      {/* Tab Content Feed (kept mounted once visited for instant zero-lag switching) */}
      <View style={styles.feedContainer}>
        {hasMountedPersonal && (
          <View style={[styles.tabPane, activeTab !== 'personal' && styles.tabPaneHidden]}>
            <CustomerListScreen
              forceSkeleton={activeTab === 'personal' && isSwitchingTab}
              transitionTick={tabTransitionTick}
            />
          </View>
        )}
        {hasMountedCircles && (
          <View style={[styles.tabPane, activeTab !== 'circles' && styles.tabPaneHidden]}>
            <GroupListScreen
              forceSkeleton={activeTab === 'circles' && isSwitchingTab}
              transitionTick={tabTransitionTick}
            />
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.light.canvas,
  },
  containerDark: {
    backgroundColor: '#090D16',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: theme.colors.light.surface1,
    borderBottomWidth: 2,
    borderBottomColor: theme.colors.light.borderBold,
  },
  topBarDark: {
    backgroundColor: '#111827',
    borderBottomColor: '#1E293B',
  },
  profileSection: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 10,
  },
  profileTextWrap: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  profileTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: theme.colors.light.brandTint,
    ...theme.brutal.borderSm,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  avatarText: {
    fontSize: 18,
    fontFamily: theme.typography.fonts.headingBold,
    fontWeight: '800',
    color: theme.colors.light.inkPrimary,
  },
  workspaceGreeting: {
    flexShrink: 1,
    fontSize: 15,
    fontFamily: theme.typography.fonts.headingBold,
    fontWeight: '700',
    color: theme.colors.light.inkPrimary,
    letterSpacing: -0.2,
  },
  textDark: {
    color: '#F8FAFC',
  },
  bellBtn: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: theme.colors.light.surface1,
    ...theme.brutal.borderSm,
    ...theme.brutal.shadowSm,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bellBtnDark: {
    backgroundColor: '#1F2937',
    borderColor: '#374151',
  },
  bellIcon: {
    fontSize: 18,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: theme.colors.light.liabilityPrimary,
    borderRadius: 8,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: theme.colors.light.borderBold,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
  },
  tabSwitcherContainer: {
    backgroundColor: theme.colors.light.canvas,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  tabSwitcherContainerDark: {
    backgroundColor: '#090D16',
  },
  tabSwitcher: {
    flexDirection: 'row',
    backgroundColor: theme.colors.light.surface1,
    borderRadius: theme.radius.md,
    ...theme.brutal.border,
    padding: 3,
    gap: 6,
  },
  tabSwitcherDark: {
    backgroundColor: '#111827',
    borderColor: '#374151',
  },
  switchTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: theme.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchTabActive: {
    backgroundColor: theme.colors.light.inkPrimary,
  },
  switchTabText: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.4,
    color: theme.colors.light.inkSecondary,
  },
  switchTabTextDark: {
    color: '#94A3B8',
  },
  switchTabTextActive: {
    color: '#FFFFFF',
  },
  feedContainer: {
    flex: 1,
  },
  tabPane: {
    flex: 1,
  },
  tabPaneHidden: {
    display: 'none',
  },
});
