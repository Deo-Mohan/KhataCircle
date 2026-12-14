/**
 * KhataCircle — Root Navigation Hierarchy
 * Maps all routes across Authentication, Personal Khata, Circles,
 * Zero Cycle Ceremony, Social Connections, and Security.
 */

import React, { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { createNativeStackNavigator, NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from './types';
import { useApp } from '../context/AppContext';
import { isAutoLockSuppressed } from '../utils/appLockGuard';
import { theme } from '../utils/theme';

// Screen Imports
import { SplashScreen } from '../screens/SplashScreen';
import { GoogleLoginScreen } from '../screens/GoogleLoginScreen';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { HomeDashboardScreen } from '../screens/HomeDashboardScreen';
import { CustomerDetailScreen } from '../screens/CustomerDetailScreen';
import { CustomerRecycleBinScreen } from '../screens/CustomerRecycleBinScreen';
import { UnifiedRecycleBinScreen } from '../screens/UnifiedRecycleBinScreen';
import { CustomerAnalyticsScreen } from '../screens/CustomerAnalyticsScreen';
import { AddCustomerScreen } from '../screens/AddCustomerScreen';
import { AddTransactionScreen } from '../screens/AddTransactionScreen';
import { TransactionDetailScreen } from '../screens/TransactionDetailScreen';
import { CreateGroupScreen } from '../screens/CreateGroupScreen';
import { CircleAddPeopleScreen } from '../screens/CircleAddPeopleScreen';
import { JoinCircleScreen } from '../screens/JoinCircleScreen';
import { CircleJoinPreviewScreen } from '../screens/CircleJoinPreviewScreen';
import { CircleRecycleBinScreen } from '../screens/CircleRecycleBinScreen';
import { CircleAnalyticsScreen } from '../screens/CircleAnalyticsScreen';
import { RecurringExpensesScreen } from '../screens/RecurringExpensesScreen';
import { GroupDashboardScreen } from '../screens/GroupDashboardScreen';
import { GroupMembersScreen } from '../screens/GroupMembersScreen';
import { GroupExpenseScreen } from '../screens/GroupExpenseScreen';
import { ExpenseDetailScreen } from '../screens/ExpenseDetailScreen';
import { WhoOwesWhomScreen } from '../screens/WhoOwesWhomScreen';
import { SettlementViewScreen } from '../screens/SettlementViewScreen';
import { ZeroCycleModalScreen } from '../screens/ZeroCycleModalScreen';
import { CycleClosedConfirmationScreen } from '../screens/CycleClosedConfirmationScreen';
import { MonthlyHistoryScreen } from '../screens/MonthlyHistoryScreen';
import { HistoricalReportScreen } from '../screens/HistoricalReportScreen';
import { ConnectionScreen } from '../screens/ConnectionScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { BackupRecoveryScreen } from '../screens/BackupRecoveryScreen';
import { RestoreBackupScreen } from '../screens/RestoreBackupScreen';
import { AppLockScreen } from '../screens/AppLockScreen';
import { NotificationCenterScreen } from '../screens/NotificationCenterScreen';
import { FeaturesGuideScreen } from '../screens/FeaturesGuideScreen';
import { PrivacyPolicyScreen } from '../screens/PrivacyPolicyScreen';
import { ShoppingListScreen } from '../screens/ShoppingListScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

export const RootNavigator: React.FC = () => {
  const { app, colors, t } = useApp();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const backgroundAtRef = useRef<number | null>(null);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', async (nextState) => {

      if (nextState === 'background') {
        if (isAutoLockSuppressed()) {
          return;
        }
        const state = navigation.getState();
        const currentRoute = state?.routes?.[state.routes.length - 1]?.name;
        if (currentRoute !== 'AppLockScreen' && currentRoute !== 'Splash' && backgroundAtRef.current === null) {
          backgroundAtRef.current = Date.now();
        }
        return;
      }

      if (nextState === 'active' && backgroundAtRef.current !== null) {
        const elapsedMs = Date.now() - backgroundAtRef.current;
        backgroundAtRef.current = null;

        if (!app || isAutoLockSuppressed()) return;
        try {
          const [isLockEnabled, timeoutPref] = await Promise.all([
            app.appLock.isAppLockEnabled(),
            app.secureStorage.get('kc_pref_autolock_timeout'),
          ]);
          if (!isLockEnabled) return;

          const thresholdMs =
            timeoutPref === '5m' ? 5 * 60 * 1000 : timeoutPref === '1m' ? 60 * 1000 : 0;

          if (elapsedMs >= thresholdMs) {
            const state = navigation.getState();
            const currentRoute = state?.routes?.[state.routes.length - 1]?.name;
            if (currentRoute !== 'AppLockScreen' && currentRoute !== 'Splash') {
              navigation.reset({
                index: 0,
                routes: [{ name: 'AppLockScreen', params: { mode: 'unlock' } }],
              });
            }
          }
        } catch (err) {
          console.warn('Auto-lock check failed:', err);
        }
      }
    });

    return () => {
      subscription.remove();
    };
  }, [app, navigation]);

  return (
    <Stack.Navigator
      initialRouteName="Splash"
      screenOptions={{
        headerStyle: {
          backgroundColor: colors.surface1,
        },
        headerTintColor: colors.inkPrimary,
        headerTitleStyle: {
          fontFamily: theme.typography.fonts.headingBold,
          fontWeight: '700',
        },
        headerShadowVisible: false,
      }}
    >
      {/* Auth & Onboarding */}
      <Stack.Screen
        name="Splash"
        component={SplashScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="GoogleLogin"
        component={GoogleLoginScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Onboarding"
        component={OnboardingScreen}
        options={{ title: 'Welcome to KhataCircle', headerBackVisible: false }}
      />

      {/* Main Home Dashboard */}
      <Stack.Screen
        name="MainTabs"
        component={HomeDashboardScreen}
        options={{ headerShown: false }}
      />

      {/* Personal Khata */}
      <Stack.Screen
        name="CustomerDetail"
        component={CustomerDetailScreen}
        options={{ title: 'Customer Ledger' }}
      />
      <Stack.Screen
        name="CustomerRecycleBin"
        component={CustomerRecycleBinScreen}
        options={{ title: 'Bin' }}
      />
      <Stack.Screen
        name="UnifiedRecycleBin"
        component={UnifiedRecycleBinScreen}
        options={{ title: 'Recycle Bin' }}
      />
      <Stack.Screen
        name="CustomerAnalytics"
        component={CustomerAnalyticsScreen}
        options={{ title: 'Customer Analytics' }}
      />
      <Stack.Screen
        name="AddCustomer"
        component={AddCustomerScreen}
        options={{ title: 'New Customer' }}
      />
      <Stack.Screen
        name="AddTransaction"
        component={AddTransactionScreen}
        options={{ title: 'Record Transaction' }}
      />
      <Stack.Screen
        name="TransactionDetail"
        component={TransactionDetailScreen}
        options={{ title: 'Transaction Details' }}
      />

      {/* Group Circles */}
      <Stack.Screen
        name="CreateGroup"
        component={CreateGroupScreen}
        options={{ title: 'Create Circle' }}
      />
      <Stack.Screen
        name="InviteMembers"
        component={CircleAddPeopleScreen}
        options={{ title: 'Add People' }}
      />
      <Stack.Screen
        name="GroupInvite"
        component={CircleAddPeopleScreen}
        options={{ title: 'Add People' }}
      />
      <Stack.Screen
        name="CircleAddPeople"
        component={CircleAddPeopleScreen}
        options={{ title: 'Add People' }}
      />
      <Stack.Screen
        name="JoinCircle"
        component={JoinCircleScreen}
        options={{ title: 'Join Circle' }}
      />
      <Stack.Screen
        name="CircleJoinPreview"
        component={CircleJoinPreviewScreen}
        options={{ title: 'Circle Preview' }}
      />
      <Stack.Screen
        name="CircleJoinRequests"
        component={CircleAddPeopleScreen}
        options={{ title: 'Join Requests' }}
      />
      <Stack.Screen
        name="CircleRecycleBin"
        component={CircleRecycleBinScreen}
        options={{ title: 'Circle Bin' }}
      />
      <Stack.Screen
        name="CircleAnalytics"
        component={CircleAnalyticsScreen}
        options={{ title: 'Circle Analytics' }}
      />
      <Stack.Screen
        name="RecurringExpenses"
        component={RecurringExpensesScreen}
        options={{ title: 'Recurring Bills' }}
      />
      <Stack.Screen
        name="GroupWorkspace"
        component={GroupDashboardScreen}
        options={{ title: 'Circle Workspace' }}
      />
      <Stack.Screen
        name="GroupMembers"
        component={GroupMembersScreen}
        options={{ title: 'Circle Members' }}
      />
      <Stack.Screen
        name="AddGroupExpense"
        component={GroupExpenseScreen}
        options={{ title: 'Add Expense' }}
      />
      <Stack.Screen
        name="ExpenseDetail"
        component={ExpenseDetailScreen}
        options={{ title: 'Expense Breakdown' }}
      />
      <Stack.Screen
        name="WhoOwesWhom"
        component={WhoOwesWhomScreen}
        options={{ title: 'Settlement Matrix' }}
      />
      <Stack.Screen
        name="SettlementView"
        component={SettlementViewScreen}
        options={{ title: 'Pay / Settle' }}
      />

      {/* Signature Zero Ceremony */}
      <Stack.Screen
        name="ZeroCycleModal"
        component={ZeroCycleModalScreen}
        options={{
          headerShown: false,
          presentation: 'modal',
        }}
      />
      <Stack.Screen
        name="CycleClosedConfirmation"
        component={CycleClosedConfirmationScreen}
        options={{ headerShown: false }}
      />

      {/* Permanent History */}
      <Stack.Screen
        name="MonthlyHistory"
        component={MonthlyHistoryScreen}
        options={{ title: 'Certified History' }}
      />
      <Stack.Screen
        name="HistoricalReport"
        component={HistoricalReportScreen}
        options={{ title: 'Historical Report' }}
      />

      {/* Connections & Social Layer */}
      <Stack.Screen
        name="Connections"
        component={ConnectionScreen}
        options={{ title: 'Friends & Connections' }}
      />

      {/* Notifications & System Settings */}
      <Stack.Screen
        name="NotificationCenter"
        component={NotificationCenterScreen}
        options={{ title: t('nav.notifications') }}
      />
      <Stack.Screen
        name="ShoppingList"
        component={ShoppingListScreen}
        options={{ title: t('shopping.title') }}
      />
      <Stack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ title: t('settings.title') }}
      />
      <Stack.Screen
        name="FeaturesGuide"
        component={FeaturesGuideScreen}
        options={{ title: t('nav.featuresGuide') }}
      />
      <Stack.Screen
        name="PrivacyPolicy"
        component={PrivacyPolicyScreen}
        options={{ title: 'Privacy Policy' }}
      />
      <Stack.Screen
        name="BackupRecovery"
        component={BackupRecoveryScreen}
        options={{ title: t('nav.backupRecovery') }}
      />
      <Stack.Screen
        name="RestoreBackup"
        component={RestoreBackupScreen}
        options={{ title: 'Restore Data' }}
      />
      <Stack.Screen
        name="AppLockScreen"
        component={AppLockScreen}
        options={{ headerShown: false }}
      />
    </Stack.Navigator>
  );
};

