import { useState, useCallback, useEffect, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { Customer } from '../types/index';
import { dataEventHub } from '../core/DataEventHub';
import { PersonalBalanceEngine } from '../services/PersonalBalanceEngine';

export function useCustomersList(ownerProfileId?: string) {
  const { app, profile } = useApp();
  const profileId = ownerProfileId || profile?.id || 'offline_primary';

  const [customers, setCustomers] = useState<Customer[]>([]);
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
      const list = await app.customerRepo.getCustomers(profileId);
      if (isMountedRef.current) {
        setCustomers(list);
      }
    } catch (err) {
      console.warn('[useCustomersList] Load error:', err);
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [app, profileId]);

  // Reactive subscription: re-query instantly on customer or transaction mutations
  useEffect(() => {
    const unsubCust = dataEventHub.on('customers:changed', (payload) => {
      if (!payload.ownerProfileId || payload.ownerProfileId === profileId) {
        void loadData();
      }
    });

    const unsubTx = dataEventHub.on('transactions:changed', () => {
      void loadData();
    });

    return () => {
      unsubCust();
      unsubTx();
    };
  }, [profileId, loadData]);

  // Focus effect for automatic re-validation when returning to screen
  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  const liquidity = PersonalBalanceEngine.calculatePersonalLiquidity(customers);

  return {
    customers,
    totalGet: liquidity.totalGetRupees,
    totalPay: liquidity.totalPayRupees,
    netBalance: liquidity.netBalanceRupees,
    isLoading,
    isRefreshing,
    reload: () => loadData(true)
  };
}
