/**
 * KhataCircle — Root Navigation Hierarchy
 * Maps all routes across Authentication, Personal Khata, Circles,
 * Zero Cycle Ceremony, Social Connections, and Security.
 */

import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RootStackParamList } from './types';

// Screen Imports
import { SplashScreen } from '../screens/SplashScreen';
import { GoogleLoginScreen } from '../screens/GoogleLoginScreen';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { HomeDashboardScreen } from '../screens/HomeDashboardScreen';
import { CustomerDetailScreen } from '../screens/CustomerDetailScreen';
import { CustomerRecycleBinScreen } from '../screens/CustomerRecycleBinScreen';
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

const Stack = createNativeStackNavigator<RootStackParamList>();

export const RootNavigator: React.FC = () => {
  return (
    <Stack.Navigator
      initialRouteName="Splash"
      screenOptions={{
        headerStyle: {
          backgroundColor: '#FFFFFF',
        },
        headerTintColor: '#0F172A',
        headerTitleStyle: {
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
        options={{ title: 'Circle Recycle Bin' }}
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
        options={{ title: 'Notifications' }}
      />
      <Stack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ title: 'Settings' }}
      />
      <Stack.Screen
        name="BackupRecovery"
        component={BackupRecoveryScreen}
        options={{ title: 'Backup & Recovery' }}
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

