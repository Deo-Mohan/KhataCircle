import { useState, useCallback, useEffect, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { Group } from '../types/index';
import { dataEventHub } from '../core/DataEventHub';
import { toPaise, toRupees } from '../utils/money';

export function useGroupsList(userProfileId?: string) {
  const { app, profile } = useApp();
  const profileId = userProfileId || profile?.id || 'offline_primary';

  const [groups, setGroups] = useState<Group[]>([]);
  const [pendingGroupIds, setPendingGroupIds] = useState<Set<string>>(new Set());
  const [groupSpendingMap, setGroupSpendingMap] = useState<Record<string, number>>({});
  const [totalActiveSpending, setTotalActiveSpending] = useState<number>(0);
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
      if (isRefresh) {
        await app.groupRepo.syncMyJoinStatuses(profileId);
      } else {
        // Non-blocking background sync so local Groups render instantly
        void app.groupRepo.syncMyJoinStatuses(profileId).catch(() => {});
      }
      const [list, pendingSet] = await Promise.all([
        app.groupRepo.getGroups(profileId),
        app.groupRepo.getPendingJoinGroupIds(profileId),
      ]);
      const spendingEntries = await Promise.all(
        list.map(async (g) => {
          try {
            const activeCycle = await app.groupRepo.getActiveCycle(g.id);
            if (!activeCycle) return [g.id, 0] as const;
            const cycleExpenses = await app.expenseRepo.getExpensesByCycle(activeCycle.id, false);
            const sumPaise = cycleExpenses.reduce((acc, exp) => acc + toPaise(exp.totalAmount || 0), 0);
            return [g.id, toRupees(sumPaise)] as const;
          } catch {
            return [g.id, 0] as const;
          }
        })
      );

      const nextMap: Record<string, number> = {};
      let totalPaise = 0;
      for (const [id, rupees] of spendingEntries) {
        nextMap[id] = rupees;
        totalPaise += toPaise(rupees);
      }

      if (isMountedRef.current) {
        setGroups(list);
        setPendingGroupIds(pendingSet);
        setGroupSpendingMap(nextMap);
        setTotalActiveSpending(toRupees(totalPaise));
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
    const unsubExp = dataEventHub.on('expenses:changed', () => {
      void loadData();
    });

    return () => {
      unsubGroup();
      unsubCycle();
      unsubExp();
    };
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  return {
    groups,
    pendingGroupIds,
    groupSpendingMap,
    totalActiveSpending,
    isLoading,
    isRefreshing,
    reload: () => loadData(true)
  };
}
