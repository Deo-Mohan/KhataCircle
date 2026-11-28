import { useState, useCallback, useEffect, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { Group } from '../types/index';
import { dataEventHub } from '../core/DataEventHub';

export function useGroupsList(userProfileId?: string) {
  const { app, profile } = useApp();
  const profileId = userProfileId || profile?.id || 'offline_primary';

  const [groups, setGroups] = useState<Group[]>([]);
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
      const list = await app.groupRepo.getGroups(profileId);
      if (isMountedRef.current) {
        setGroups(list);
      }
    } catch (err) {
      console.warn('[useGroupsList] Load error:', err);
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [app, profileId]);

  useEffect(() => {
    const unsubGroup = dataEventHub.on('groups:changed', () => {
      void loadData();
    });
    const unsubCycle = dataEventHub.on('cycles:changed', () => {
      void loadData();
    });

    return () => {
      unsubGroup();
      unsubCycle();
    };
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  return {
    groups,
    isLoading,
    isRefreshing,
    reload: () => loadData(true)
  };
}
