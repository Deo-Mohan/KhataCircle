import { useState, useCallback, useEffect, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { Customer, PersonalTransaction } from '../types/index';
import { dataEventHub } from '../core/DataEventHub';

export function useCustomerLedger(customerId: string) {
  const { app } = useApp();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [transactions, setTransactions] = useState<PersonalTransaction[]>([]);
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
    if (!app || !customerId) return;
    if (isRefresh) {
      setIsRefreshing(true);
    }
    try {
      const [c, txList] = await Promise.all([
        app.customerRepo.getCustomerById(customerId),
        app.transactionRepo.getTransactionsByCustomer(customerId)
      ]);
      if (isMountedRef.current) {
        setCustomer(c);
        setTransactions(txList);
      }
    } catch (err) {
      console.warn('[useCustomerLedger] Load error:', err);
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [app, customerId]);

  // Reactive subscription: re-query instantly on repository mutation
  useEffect(() => {
    const unsubTx = dataEventHub.on('transactions:changed', (payload) => {
      if (!payload.customerId || payload.customerId === customerId) {
        void loadData();
      }
    });

    const unsubCust = dataEventHub.on('customers:changed', (payload) => {
      if (!payload.customerId || payload.customerId === customerId) {
        void loadData();
      }
    });

    return () => {
      unsubTx();
      unsubCust();
    };
  }, [customerId, loadData]);

  // Screen Focus hook: ensure fresh data upon navigation back from modals/subscreens
  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  return {
    customer,
    transactions,
    isLoading,
    isRefreshing,
    reload: () => loadData(true)
  };
}

