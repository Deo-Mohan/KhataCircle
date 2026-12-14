/**
 * KhataCircle — In-App Notification Center Screen
 * Screen 29 specification: In-app real-time activity log for connection requests,
 * group invites, and expense updates with direct inline actions (Accept, Decline, Open).
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { PastelBackdrop } from '../components/PastelBackdrop';
import { AppNotification } from '../types/index';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';
import { EmptyStateView } from '../components/EmptyStateView';
import { LoadingSkeleton } from '../components/LoadingSkeleton';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'NotificationCenter'>;

export const NotificationCenterScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { app, profile, refreshNotifications, colors, isDarkMode, themeMode, t } = useApp();

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    if (!app || !profile) return;
    try {
      const userIdent = profile.googleEmail || profile.id;
      const list = await app.notificationService.getNotifications(userIdent, false);
      setNotifications(list);
    } catch (err) {
      console.warn('Failed to load notifications:', err);
    } finally {
      setIsLoading(false);
    }
  }, [app, profile]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleMarkAllRead = async () => {
    if (!app || !profile) return;
    const userIdent = profile.googleEmail || profile.id;
    await app.notificationService.markAllAsRead(userIdent);
    await loadNotifications();
    await refreshNotifications();
  };

  const handleAcceptConnection = async (notif: AppNotification) => {
    if (!app || !profile || !notif.data) return;
    setActionLoadingId(notif.id);
    try {
      const data = JSON.parse(notif.data);
      if (data.connectionId) {
        await app.userConnectionService.acceptConnection(data.connectionId, profile.id);
        await app.notificationService.markAsRead(notif.id);
        await loadNotifications();
        await refreshNotifications();
        Alert.alert('Connected', 'Connection request accepted.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to accept connection';
      Alert.alert('Error', msg);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDeclineConnection = async (notif: AppNotification) => {
    if (!app || !notif.data) return;
    setActionLoadingId(notif.id);
    try {
      const data = JSON.parse(notif.data);
      if (data.connectionId) {
        await app.userConnectionService.rejectConnection(data.connectionId);
        await app.notificationService.markAsRead(notif.id);
        await loadNotifications();
        await refreshNotifications();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to decline';
      Alert.alert('Error', msg);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleAcceptGroupInvite = async (notif: AppNotification) => {
    if (!app || !profile || !notif.data) return;
    setActionLoadingId(notif.id);
    try {
      const data = JSON.parse(notif.data);
      if (data.invitationId) {
        await app.groupRepo.respondToInvitation({
          invitationId: data.invitationId,
          response: 'accept',
          userId: profile.id,
          displayName: profile.displayName,
        });
        await app.notificationService.markAsRead(notif.id);
        await loadNotifications();
        await refreshNotifications();
        Alert.alert('Joined Circle', 'You have joined the Circle.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to accept invitation';
      Alert.alert('Error', msg);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDeclineGroupInvite = async (notif: AppNotification) => {
    if (!app || !notif.data) return;
    setActionLoadingId(notif.id);
    try {
      const data = JSON.parse(notif.data);
      if (data.invitationId) {
        await app.groupRepo.respondToInvitation({
          invitationId: data.invitationId,
          response: 'decline',
        });
        await app.notificationService.markAsRead(notif.id);
        await loadNotifications();
        await refreshNotifications();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to decline invitation';
      Alert.alert('Error', msg);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleOpenTarget = async (notif: AppNotification) => {
    if (!app) return;
    await app.notificationService.markAsRead(notif.id);
    await refreshNotifications();

    if (notif.data) {
      try {
        const data = JSON.parse(notif.data);
        if (data.groupId) {
          navigation.navigate('GroupWorkspace', { groupId: data.groupId });
          return;
        }
        if (data.expenseId) {
          navigation.navigate('ExpenseDetail', { expenseId: data.expenseId });
          return;
        }
      } catch {
        // Fallback
      }
    }

    if (notif.type === 'connection_request' || notif.type === 'connection_accepted') {
      navigation.navigate('Connections');
    }
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <PastelBackdrop />
      <OfflineBanner />

      <View style={[styles.headerRow, { backgroundColor: colors.surface1, borderBottomColor: colors.borderSubtle }]}>
        <View>
          <Text style={[styles.headerTitle, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
            {t('notifications.title')}
          </Text>
          <Text style={[styles.headerSub, { color: colors.inkSecondary }]}>
            {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
          </Text>
        </View>
        {unreadCount > 0 && (
          <TouchableOpacity onPress={handleMarkAllRead}>
            <Text style={[styles.markReadText, { color: colors.brandPrimary }]}>{t('notifications.markAllRead')}</Text>
          </TouchableOpacity>
        )}
      </View>

      {isLoading ? (
        <LoadingSkeleton count={4} isDarkMode={isDarkMode} themeMode={themeMode} />
      ) : notifications.length === 0 ? (
        <EmptyStateView
          icon="🔔"
          title={t('notifications.emptyTitle')}
          description={t('notifications.emptyDesc')}
        />
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const isActing = actionLoadingId === item.id;
            const isConnectionRequest = item.type === 'connection_request';
            const isGroupInvite = item.type === 'group_invitation';

            return (
              <View
                style={[
                  styles.card,
                  { backgroundColor: colors.surface1, borderColor: !item.isRead ? colors.brandPrimary : colors.borderSubtle },
                ]}
              >
                <View style={styles.cardHeader}>
                  {!item.isRead && <View style={[styles.unreadDot, { backgroundColor: colors.brandPrimary }]} />}
                  <Text style={[styles.notifTitle, { color: colors.inkPrimary }]}>{item.title}</Text>
                  <Text style={[styles.timeText, { color: colors.inkTertiary }]}>
                    {new Date(item.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Text>
                </View>

                <Text style={[styles.notifMessage, { color: colors.inkSecondary }]}>{item.message}</Text>

                {/* Direct Action Buttons */}
                <View style={styles.actionRow}>
                  {isActing ? (
                    <ActivityIndicator size="small" color={theme.colors.light.brandPrimary} />
                  ) : isConnectionRequest ? (
                    <>
                      <TouchableOpacity
                        style={[styles.btnAction, styles.btnAccept]}
                        onPress={() => handleAcceptConnection(item)}
                      >
                        <Text style={styles.btnAcceptText}>Accept</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.btnAction, styles.btnDecline]}
                        onPress={() => handleDeclineConnection(item)}
                      >
                        <Text style={styles.btnDeclineText}>Decline</Text>
                      </TouchableOpacity>
                    </>
                  ) : isGroupInvite ? (
                    <>
                      <TouchableOpacity
                        style={[styles.btnAction, styles.btnAccept]}
                        onPress={() => handleAcceptGroupInvite(item)}
                      >
                        <Text style={styles.btnAcceptText}>Accept</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.btnAction, styles.btnDecline]}
                        onPress={() => handleDeclineGroupInvite(item)}
                      >
                        <Text style={styles.btnDeclineText}>Decline</Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <TouchableOpacity
                      style={[styles.btnAction, styles.btnOpen]}
                      onPress={() => handleOpenTarget(item)}
                    >
                      <Text style={styles.btnOpenText}>Open</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.light.canvas,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: theme.colors.light.surface1,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.light.borderSubtle,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: theme.colors.light.inkPrimary,
  },
  headerSub: {
    fontSize: 12,
    color: theme.colors.light.inkTertiary,
    marginTop: 2,
  },
  markReadText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.light.brandPrimary,
  },
  listContent: {
    padding: 16,
    gap: 10,
  },
  card: {
    backgroundColor: theme.colors.light.surface1,
    borderRadius: theme.radius.md,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
  },
  cardUnread: {
    borderColor: theme.colors.light.brandPrimary,
    backgroundColor: theme.colors.light.brandTint,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.colors.light.brandPrimary,
    marginRight: 6,
  },
  notifTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.light.inkPrimary,
  },
  timeText: {
    fontSize: 11,
    color: theme.colors.light.inkTertiary,
  },
  notifMessage: {
    fontSize: 13,
    color: theme.colors.light.inkSecondary,
    lineHeight: 18,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: theme.colors.light.surface2,
  },
  btnAction: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: theme.radius.sm,
  },
  btnAccept: {
    backgroundColor: theme.colors.light.assetPrimary,
  },
  btnAcceptText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 12,
  },
  btnDecline: {
    backgroundColor: theme.colors.light.surface2,
  },
  btnDeclineText: {
    color: '#EF4444',
    fontWeight: '600',
    fontSize: 12,
  },
  btnOpen: {
    backgroundColor: theme.colors.light.brandPrimary,
  },
  btnOpenText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 12,
  },
});

