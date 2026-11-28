import { useState, useCallback, useEffect, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { UserConnection } from '../types/index';
import { dataEventHub } from '../core/DataEventHub';

export function useConnectionsList(userProfileId?: string) {
  const { app, profile } = useApp();
  const profileId = userProfileId || profile?.id || 'offline_primary';

  const [connections, setConnections] = useState<UserConnection[]>([]);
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
      const list = await app.connectionRepo.getConnections(profileId);
      if (isMountedRef.current) {
        setConnections(list);
      }
    } catch (err) {
      console.warn('[useConnectionsList] Load error:', err);
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [app, profileId]);

  useEffect(() => {
    const unsub = dataEventHub.on('connections:changed', () => {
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
    connections,
    isLoading,
    isRefreshing,
    reload: () => loadData(true)
  };
}
