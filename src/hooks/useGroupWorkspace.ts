import { useState, useCallback, useEffect, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { Group, ExpenseCycle, GroupExpense, GroupMember, ExpenseParticipant } from '../types/index';
import { GroupBalanceEngine, GroupCycleBalancesResult } from '../services/GroupBalanceEngine';
import { dataEventHub } from '../core/DataEventHub';

export function useGroupWorkspace(groupId: string) {
  const { app } = useApp();
  const [group, setGroup] = useState<Group | null>(null);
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
      const g = await app.groupRepo.getGroupById(groupId);
      if (!isMountedRef.current) return;
      setGroup(g);

      if (g) {
        const activeCycle = await app.groupRepo.getActiveCycle(groupId);
        const groupMembers = await app.groupRepo.getMembers(groupId);
        if (!isMountedRef.current) return;
        setCycle(activeCycle);
        setMembers(groupMembers);

        if (activeCycle) {
          const cycleExpenses = await app.expenseRepo.getExpensesByCycle(activeCycle.id, false);
          const rawParticipants = await app.db.all<any>(
            'SELECT * FROM expense_participants'
          );
          const allParticipants: ExpenseParticipant[] = rawParticipants.map((p) => ({
            id: p.id,
            expenseId: p.expenseId || p.expense_id,
            profileId: p.profileId || p.profile_id,
            allocatedShare: Number(p.allocatedShare !== undefined ? p.allocatedShare : p.allocated_share) || 0,
            isManualOverride: p.isManualOverride !== undefined ? p.isManualOverride : p.is_manual_override === 1,
            createdAt: p.createdAt || p.created_at || '',
            updatedAt: p.updatedAt || p.updated_at || '',
          }));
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
  }, [app, groupId]);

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

    return () => {
      unsubGroup();
      unsubCycle();
      unsubExp();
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
