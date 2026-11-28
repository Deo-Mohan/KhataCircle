/**
 * KhataCircle — Main Home Dashboard Screen
 * High-contrast overview across Personal Khata and Circles,
 * tactile tab switch, unread notification counter, and quick navigation.
 * Properly padded below the smartphone system status bar (time, battery, network).
 */

import React, { useState, useCallback } from 'react';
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

type RouteProps = RouteProp<RootStackParamList, 'MainTabs'>;
type NavProp = NativeStackNavigationProp<RootStackParamList, 'MainTabs'>;

export const HomeDashboardScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProp>();
  const { profile, unreadCount, isDarkMode } = useApp();
  const insets = useSafeAreaInsets();

  const initialTab = route.params?.screen?.toLowerCase() === 'circles' ? 'circles' : 'personal';
  const [activeTab, setActiveTab] = useState<'personal' | 'circles'>(initialTab);

  // Consume route.params.screen ONCE and clear it immediately
  // so that back-navigation from child screens (e.g. AddCustomer) never re-triggers a tab switch
  useFocusEffect(
    useCallback(() => {
      const target = route.params?.screen?.toLowerCase();
      if (target === 'circles') {
        setActiveTab('circles');
        navigation.setParams({ screen: undefined } as any);
      } else if (target === 'personal') {
        setActiveTab('personal');
        navigation.setParams({ screen: undefined } as any);
      }
    }, [route.params?.screen, navigation])
  );

  // Ensure top bar never overlaps Android / iOS status bar (time, Wi-Fi, battery %)
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight || 24) : 0
  );

  return (
    <View style={[styles.container, isDarkMode && styles.containerDark]}>
      {/* Top App Bar with System Status Bar Padding */}
      <View style={[styles.topBar, { paddingTop: topInset + 8 }, isDarkMode && styles.topBarDark]}>
        <TouchableOpacity
          style={styles.profileSection}
          onPress={() => navigation.navigate('Settings')}
          activeOpacity={0.8}
        >
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(profile?.displayName || 'E').charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={{ justifyContent: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={[styles.workspaceGreeting, isDarkMode && styles.textDark]}>
                {profile?.displayName ? `${profile.displayName} • ` : ''}
              </Text>
              <KhataCircleWordmark textSize={15} />
            </View>
          </View>
        </TouchableOpacity>

        {/* Notifications Icon with Badge */}
        <TouchableOpacity
          style={[styles.bellBtn, isDarkMode && styles.bellBtnDark]}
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

      <OfflineBanner />

      {/* Primary Tab Switcher */}
      <View style={[styles.tabSwitcherContainer, isDarkMode && styles.tabSwitcherContainerDark]}>
        <View style={[styles.tabSwitcher, isDarkMode && styles.tabSwitcherDark]}>
          <TouchableOpacity
            style={[styles.switchTab, activeTab === 'personal' && styles.switchTabActive]}
            onPress={() => {
              setActiveTab('personal');
              navigation.setParams({ screen: undefined } as any);
            }}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.switchTabText,
                isDarkMode && styles.switchTabTextDark,
                activeTab === 'personal' && styles.switchTabTextActive,
              ]}
            >
              📖 PERSONAL KHATA
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.switchTab, activeTab === 'circles' && styles.switchTabActive]}
            onPress={() => {
              setActiveTab('circles');
              navigation.setParams({ screen: undefined } as any);
            }}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.switchTabText,
                isDarkMode && styles.switchTabTextDark,
                activeTab === 'circles' && styles.switchTabTextActive,
              ]}
            >
              👥 GROUPS
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Tab Content Feed */}
      <View style={styles.feedContainer}>
        {activeTab === 'personal' ? <CustomerListScreen /> : <GroupListScreen />}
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
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: theme.colors.light.accentYellow,
    ...theme.brutal.borderSm,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '900',
    color: theme.colors.light.inkPrimary,
  },
  workspaceGreeting: {
    fontSize: 15,
    fontWeight: '900',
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
});
