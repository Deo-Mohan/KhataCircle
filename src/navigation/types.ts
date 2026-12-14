/**
 * KhataCircle — Navigation Types & Route Contracts
 * Defines route parameters for all screens across Personal and Circle workflows.
 */

export type RootStackParamList = {
  // Auth & Onboarding
  Splash: undefined;
  GoogleLogin: undefined;
  Onboarding?: { profileId?: string };

  // Main Tabs
  MainTabs?: { screen?: 'Personal' | 'Circles' | 'History' | 'Profile' };

  // Personal Khata
  CustomerDetail: { customerId: string };
  AddCustomer: undefined;
  AddTransaction: {
    customerId: string;
    initialType?: 'gave' | 'got';
    editTransactionId?: string;
    initialAmount?: number;
    initialNote?: string;
  };
  TransactionDetail: { transactionId: string };
  CustomerRecycleBin: { customerId: string };
  CustomerAnalytics: { customerId: string };

  // Group Circles
  CreateGroup: undefined;
  InviteMembers: { groupId: string };
  GroupInvite: { groupId: string };
  CircleAddPeople: { groupId: string };
  JoinCircle?: { initialCode?: string };
  CircleJoinPreview: {
    joinCode: string;
    circleId: string;
    circleTitle: string;
    creatorName?: string;
    memberCount: number;
    requiresApproval: boolean;
  };
  CircleJoinRequests: { groupId: string };
  PendingInvitations: undefined;
  GroupWorkspace: { groupId: string };
  GroupMembers: { groupId: string };
  AddGroupExpense: { groupId: string; cycleId: string; editExpenseId?: string };
  ExpenseDetail: { expenseId: string };
  WhoOwesWhom: { groupId: string; cycleId: string };
  SettlementView: { settlementId: string; amount: number; payeeUpiId?: string; payeeName: string };
  CircleRecycleBin: { groupId: string };
  CircleAnalytics: { groupId: string; cycleId?: string };
  RecurringExpenses: { groupId: string };

  // Zero Cycle Ceremony
  ZeroCycleModal: { groupId: string; cycleId: string };
  CycleClosedConfirmation: { cycleId: string };

  // Backup & Recovery
  BackupRecovery: undefined;
  RestoreBackup: undefined;
  UnifiedRecycleBin: undefined;

  // History & Reports
  MonthlyHistory: undefined;
  HistoricalReport: { cycleId: string };

  // Social Connections & Discovery
  Connections: undefined;

  // Security & App Lock
  AppLockScreen: { mode: 'unlock' | 'setup' | 'change' };
  FeaturesGuide: undefined;
  PrivacyPolicy: undefined;
  Settings: undefined;
  NotificationCenter: undefined;
  ShoppingList: undefined;
};

