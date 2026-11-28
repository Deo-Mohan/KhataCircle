import { useState, useCallback, useEffect, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { AppNotification } from '../types/index';
import { dataEventHub } from '../core/DataEventHub';

export function useNotificationsList() {
  const { app, profile } = useApp();
  const userId = profile?.id || 'offline_user';

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadData = useCallback(async (isRefresh = false) => {
    if (!app) return;
    if (isRefresh) {
      setIsRefreshing(true);
    }
    try {
      const list = await app.notificationService.getNotifications(userId);
      if (isMountedRef.current) {
        setNotifications(list);
      }
    } catch (err) {
      console.warn('[useNotificationsList] Load error:', err);
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [app, userId]);

  useEffect(() => {
    const unsub = dataEventHub.on('notifications:changed', () => {
      void loadData();
    });
    return unsub;
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  return {
    notifications,
    isLoading,
    isRefreshing,
    reload: () => loadData(true)
  };
}
