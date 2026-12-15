/**
 * KhataCircle — Core Domain Entities & Types (Phase 4 Multi-User & Social Edition)
 * Strictly typed interfaces for Local-First Financial Engine & Multi-User Synchronization.
 */

export type SyncStatus = 'pending' | 'uploading' | 'synced' | 'failed' | 'conflict';
export type OperationType = 'CREATE' | 'UPDATE' | 'DELETE';
export type TransactionType = 'gave' | 'got';
export type GroupCategory = 'flatmates' | 'trip' | 'food' | 'office' | 'family' | 'other';
export type GroupMemberRole = 'owner' | 'admin' | 'member';
export type GroupMemberStatus = 'invited' | 'accepted' | 'declined' | 'removed' | 'left';
export type InvitationStatus = 'pending' | 'accepted' | 'declined';
export type ConnectionStatus = 'pending' | 'accepted' | 'rejected' | 'blocked' | 'cancelled';
export type CycleStatus = 'active' | 'archived';
export type SplitType = 'equal' | 'custom' | 'percentage';
export type DefaultSplitPreference = SplitType | 'itemized' | 'shares' | 'adjustment';
export type SettlementStatus = 'pending' | 'settled';
export type AuthMode = 'offline' | 'google';
export type ProfileType = 'PERSONAL' | 'BUSINESS';

export type NotificationType =
  | 'connection_request'
  | 'connection_accepted'
  | 'group_invitation'
  | 'group_invitation_accepted'
  | 'new_group_expense'
  | 'expense_edited'
  | 'expense_reversed'
  | 'cycle_closed'
  | 'settlement_reminder'
  | 'conflict_detected'
  | 'system';

/**
 * Tripartite Identity Model:
 * 1. deviceId: Physical device installation UUID.
 * 2. localProfileId: Stable local device profile UUID.
 * 3. cloudUserId: Authenticated Supabase user UUID (optional when offline).
 */
export interface UserIdentityContext {
  deviceId: string;
  localProfileId: string;
  cloudUserId?: string;
  email?: string;
  displayName: string;
  authMode: AuthMode;
}

/**
 * Local Profile: represents the current device's identity
 */
export type SettlementEngineMode = 'classic' | 'advance' | 'pool' | 'exact' | 'direct';

export interface LocalProfile {
  id: string; // Stable UUID (permanent User ID)
  shortId?: string; // Human-readable short ID e.g. KC-7F4A9C2D
  profileType?: ProfileType; // 'PERSONAL' | 'BUSINESS'
  deviceId?: string; // Unique physical installation UUID
  authMode: AuthMode;
  displayName: string;
  googleEmail?: string;
  cloudUserId?: string;
  avatarUrl?: string;
  upiId?: string;
  currency?: string; // e.g. 'INR', 'USD', 'EUR', 'GBP', 'AED'
  currencySymbol?: string; // e.g. '₹', '$', '€', '£', 'AED'
  settlementEngine?: SettlementEngineMode;
  defaultSplitMethod?: DefaultSplitPreference;
  isCloudSynced: boolean;
  lastSyncedAt?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Customer: 1-on-1 personal ledger counterparty
 */
export interface Customer {
  id: string; // Stable UUID
  ownerProfileId: string;
  name: string;
  phoneNumber?: string;
  email?: string;
  notes?: string;
  defaultShopName?: string;
  avatarUrl?: string;
  currentNetBalance: number; // positive = you'll get, negative = you need to pay
  lastTransactionAt?: string;
  isArchived?: boolean;
  isPinned?: boolean;
  pinnedAt?: string;
  version: number;
  syncStatus: SyncStatus;
  createdAt: string;
  updatedAt: string;
}

/**
 * Personal Transaction: Maine Diye / Maine Liye
 */
export interface PersonalTransaction {
  id: string; // Stable UUID
  customerId: string;
  type: TransactionType;
  amount: number;
  currency?: string; // defaults to 'INR'
  transactionDate: string; // ISO 8601
  note?: string;
  shopBusinessName?: string;
  locationAddress?: string;
  locationLat?: number;
  locationLng?: number;
  attachmentId?: string;
  isEdited?: boolean; // Modified after creation
  isCalculated?: boolean; // Declared calculated milestone / checkpoint
  calculatedAt?: string;
  isDeleted?: boolean; // Soft delete / Recycle bin
  deletedAt?: string;
  deletedBy?: string;
  deletionReason?: string;
  version: number;
  syncStatus: SyncStatus;
  createdAt: string;
  updatedAt: string;
}

/**
 * Transaction Edit Record: Audit history for transaction modifications (up to last 2 edits displayed)
 */
export interface TransactionEdit {
  id: string;
  transactionId: string;
  previousAmount: number;
  previousType: TransactionType;
  previousDate: string;
  previousNote?: string;
  billsDeleted?: boolean;
  editedAt: string;
  createdAt: string;
}

/**
 * Group Expense Edit Record: Audit history for group expense modifications
 */
export interface ExpenseEdit {
  id: string;
  expenseId: string;
  previousAmount: number;
  previousDate: string;
  previousNote?: string;
  billsDeleted?: boolean;
  editedAt: string;
  createdAt: string;
}

/**
 * Group / Circle: Multi-party expense group
 */
export interface Group {
  id: string;
  title: string;
  category: GroupCategory;
  description?: string;
  imageUrl?: string;
  creatorProfileId: string;
  activeCycleId?: string;
  openJoinEnabled?: boolean; // When true, users with active code join immediately without approval
  cycleBudget?: number; // Optional target budget per cycle in rupees
  isPinned?: boolean; // Pinned to top of circles list
  pinnedAt?: string;
  version: number;
  syncStatus: SyncStatus;
  originDeviceId?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Circle Join Token: Cryptographically secure temporary join code & QR payload
 */
export interface CircleJoinToken {
  id: string;
  circleId: string;
  tokenCode: string; // e.g. G7K4-X9P2
  joinCode: string; // alias for tokenCode
  createdByProfileId: string;
  isActive: boolean;
  isRevoked?: boolean;
  expiresAt?: string;
  createdAt: string;
  revokedAt?: string;
}

/**
 * Circle Join Request: Request from user wanting to join approval-required Circle
 */
export interface CircleJoinRequest {
  id: string;
  circleId: string;
  requesterUserId: string;
  requesterName: string;
  applicantDisplayName: string; // alias for requesterName
  requesterShortId: string;
  applicantShortId: string; // alias for requesterShortId
  status: 'pending' | 'accepted' | 'rejected';
  syncStatus?: SyncStatus;
  createdAt: string;
  respondedAt?: string;
}

/**
 * Group Member: Explicit relational entity
 */
export interface GroupMember {
  id: string;
  groupId: string;
  userId: string; // localProfileId or cloudUserId
  profileId?: string; // alias for userId
  userEmail: string;
  displayName?: string;
  avatarUrl?: string;
  status: GroupMemberStatus;
  role: GroupMemberRole;
  invitedAt: string;
  joinedAt?: string;
  leftAt?: string;
  syncStatus: SyncStatus;
  originDeviceId?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Group Invitation: Formal invitation sent to a user
 */
export interface GroupInvitation {
  id: string;
  groupId: string;
  groupTitle: string;
  groupImageUrl?: string;
  inviterUserId: string;
  inviterName?: string;
  inviteeEmail: string;
  inviteeUserId?: string;
  status: InvitationStatus;
  syncStatus: SyncStatus;
  createdAt: string;
  respondedAt?: string;
}

/**
 * Expense Cycle: Discrete period for group expenses
 */
export interface ExpenseCycle {
  id: string;
  groupId: string;
  cycleNumber: number;
  cycleTitle: string;
  startDate: string;
  closedDate?: string;
  status: CycleStatus;
  totalSpending: number;
  settlementSnapshot?: string; // JSON snapshot of debt matrix when zeroed
  syncStatus: SyncStatus;
  createdAt: string;
  updatedAt: string;
}

/**
 * Group Expense: An individual expense logged in an active cycle
 */
export interface GroupExpense {
  id: string;
  cycleId: string;
  payerProfileId: string;
  totalAmount: number;
  description: string;
  expenseDate: string;
  shopBusinessName?: string;
  locationAddress?: string;
  splitType: SplitType;
  category?: string; // e.g. Food, Travel, Stay, Shopping, Other
  isEdited?: boolean;
  isReversed?: boolean; // Soft-delete / reversal mechanism
  reversedAt?: string;
  reversedBy?: string;
  reversalReason?: string;
  isDeleted?: boolean; // Soft delete / Circle Recycle Bin
  deletedAt?: string;
  deletedBy?: string;
  deletionReason?: string;
  version: number;
  syncStatus: SyncStatus;
  originDeviceId?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Expense Participant: Individual allocation of an expense
 */
export interface ExpenseParticipant {
  id: string;
  expenseId: string;
  profileId: string;
  allocatedShare: number;
  isManualOverride: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Settlement Transfer: Suggested or executed payment between members
 */
export interface Settlement {
  id: string;
  cycleId: string;
  fromProfileId: string;
  toProfileId: string;
  amount: number;
  status: SettlementStatus;
  upiTransactionRef?: string;
  settledAt?: string;
  syncStatus: SyncStatus;
  createdAt: string;
  updatedAt: string;
}

/**
 * Attachment: Offline-first image receipt or document
 */
export interface Attachment {
  id: string;
  parentEntityType: 'personal_transaction' | 'group_expense' | 'settlement';
  parentEntityId: string;
  localUri: string;
  remoteUrl?: string;
  mimeType: string;
  fileSize: number;
  uploadStatus: SyncStatus;
  createdAt: string;
  updatedAt: string;
}

/**
 * Sync Queue Item: Represents an atomic pending mutation to upload
 */
export interface SyncQueueItem {
  id: string;
  operationType: OperationType;
  entityType: string;
  entityId: string;
  payload: string; // JSON stringified data
  version: number;
  createdAt: string;
  retryCount: number;
  syncStatus: SyncStatus;
  originDeviceId?: string;
  lastError?: string;
}

/**
 * User Connection / Contact: Privacy-first connection between 2 users
 */
export interface UserConnection {
  id: string;
  requesterProfileId: string;
  targetEmail: string;
  targetProfileId?: string;
  targetName?: string;
  targetAvatarUrl?: string;
  status: ConnectionStatus;
  syncStatus: SyncStatus;
  originDeviceId?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * In-App Notification
 */
export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  data?: string; // JSON string payload
  isRead: boolean;
  createdAt: string;
}

/**
 * Conflict Audit Record
 */
export interface ConflictRecord {
  id: string;
  entityType: string;
  entityId: string;
  localVersion: number;
  remoteVersion: number;
  localPayload: string;
  remotePayload: string;
  resolved: boolean;
  resolutionStrategy?: string;
  createdAt: string;
}

/**
 * Recurring Fixed Expense: Auto-logged group bill (Rent, Wi-Fi, Maid, Newspaper)
 */
export interface RecurringExpense {
  id: string;
  groupId: string;
  title: string;
  amount: number;
  payerProfileId: string;
  category: string;
  splitType: SplitType;
  dayOfMonth: number; // 1-31 (default 1 for 1st of month)
  isActive: boolean;
  lastProcessedMonth?: string; // Format: 'YYYY-MM' e.g. '2026-11'
  lastProcessedExpenseId?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}
