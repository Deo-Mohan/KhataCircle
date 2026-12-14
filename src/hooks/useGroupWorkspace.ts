import { useState, useCallback, useEffect, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { Group, ExpenseCycle, GroupExpense, GroupMember, ExpenseParticipant } from '../types/index';
import { GroupBalanceEngine, GroupCycleBalancesResult } from '../services/GroupBalanceEngine';
import { dataEventHub } from '../core/DataEventHub';

export function useGroupWorkspace(groupId: string) {
  const { app, profile } = useApp();
  const [group, setGroup] = useState<Group | null>(null);
  const [isPendingApproval, setIsPendingApproval] = useState(false);
  const [cycle, setCycle] = useState<ExpenseCycle | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [expenses, setExpenses] = useState<GroupExpense[]>([]);
  const [participants, setParticipants] = useState<ExpenseParticipant[]>([]);
  const [balances, setBalances] = useState<GroupCycleBalancesResult | null>(null);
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
    if (!app || !groupId) return;
    if (isRefresh) {
      setIsRefreshing(true);
    }
    try {
      if (isRefresh) {
        await app.groupRepo.pullCircleStateFromRemote(groupId);
        if (profile?.id) {
          await app.groupRepo.syncMyJoinStatuses(profile.id);
        }
      } else if (profile?.id) {
        // Non-blocking background check so local Circle workspace opens instantly
        void app.groupRepo.syncMyJoinStatuses(profile.id).catch(() => {});
      }
      const g = await app.groupRepo.getGroupById(groupId);
      const pending = profile?.id
        ? await app.groupRepo.isJoinPendingForCircle(groupId, profile.id)
        : false;
      if (!isMountedRef.current) return;
      setGroup(g);
      setIsPendingApproval(pending);

      if (g) {
        const activeCycle = await app.groupRepo.getActiveCycle(groupId);
        const groupMembers = await app.groupRepo.getMembers(groupId);
        if (!isMountedRef.current) return;
        setCycle(activeCycle);
        setMembers(groupMembers);

        if (activeCycle) {
          const cycleExpenses = await app.expenseRepo.getExpensesByCycle(activeCycle.id, false);
          const allParticipants = await app.expenseRepo.getParticipantsForExpenses(
            cycleExpenses.map((e) => e.id)
          );
          if (!isMountedRef.current) return;
          setExpenses(cycleExpenses);
          setParticipants(allParticipants);

          const memberIds = groupMembers.map((m) => m.userId || (m as any).profileId || m.userEmail);
          try {
            const calculated = GroupBalanceEngine.calculateCycleBalances({
              cycleId: activeCycle.id,
              memberProfileIds: memberIds,
              expenses: cycleExpenses,
              participants: allParticipants
            });
            if (isMountedRef.current) {
              setBalances(calculated);
            }
          } catch (calcErr) {
            console.warn('[useGroupWorkspace] Balance calc warning:', calcErr);
          }
        }
      }
    } catch (err) {
      console.warn('[useGroupWorkspace] Load error:', err);
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [app, groupId, profile?.id]);

  // Reactive subscription to group, cycle, and expense changes
  useEffect(() => {
    const unsubGroup = dataEventHub.on('groups:changed', (payload) => {
      if (!payload.groupId || payload.groupId === groupId) {
        void loadData();
      }
    });

    const unsubCycle = dataEventHub.on('cycles:changed', (payload) => {
      if (!payload.groupId || payload.groupId === groupId) {
        void loadData();
      }
    });

    const unsubExp = dataEventHub.on('expenses:changed', (payload) => {
      if (!payload.groupId || payload.groupId === groupId) {
        void loadData();
      }
    });

    const unsubMembers = dataEventHub.on('circle_members_updated', (payload) => {
      if (!payload.groupId || payload.groupId === groupId) {
        void loadData();
      }
    });

    const unsubReq = dataEventHub.on('join_request_responded', (payload) => {
      if (!payload.circleId || payload.circleId === groupId) {
        void loadData();
      }
    });

    return () => {
      unsubGroup();
      unsubCycle();
      unsubExp();
      unsubMembers();
      unsubReq();
    };
  }, [groupId, loadData]);

  // Focus re-query
  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  return {
    group,
    isPendingApproval,
    cycle,
    members,
    expenses,
    participants,
    balances,
    isLoading,
    isRefreshing,
    reload: () => loadData(true)
  };
}
