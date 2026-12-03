/**
 * KhataCircle — Local Database DDL Schema (Phase 4 Multi-User & Social Edition)
 * SQLite DDL statements for all local-first domain entities with multi-user, sync, and audit support.
 */

export const DATABASE_VERSION = 2;

export const CREATE_TABLES_SQL = `
-- 1. Local Profile (Device identity & Auth Mode)
CREATE TABLE IF NOT EXISTS local_profiles (
  id TEXT PRIMARY KEY NOT NULL,
  short_id TEXT,
  profile_type TEXT NOT NULL DEFAULT 'PERSONAL',
  device_id TEXT,
  auth_mode TEXT NOT NULL DEFAULT 'offline',
  display_name TEXT NOT NULL,
  google_email TEXT,
  cloud_user_id TEXT,
  avatar_url TEXT,
  upi_id TEXT,
  currency TEXT NOT NULL DEFAULT 'INR',
  currency_symbol TEXT NOT NULL DEFAULT '₹',
  settlement_engine TEXT NOT NULL DEFAULT 'classic',
  default_split_method TEXT NOT NULL DEFAULT 'equal',
  is_cloud_synced INTEGER NOT NULL DEFAULT 0,
  last_synced_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 2. Customers (1-on-1 Personal Khata)
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY NOT NULL,
  owner_profile_id TEXT NOT NULL,
  name TEXT NOT NULL,
  phone_number TEXT,
  email TEXT,
  notes TEXT,
  default_shop_name TEXT,
  avatar_url TEXT,
  current_net_balance REAL NOT NULL DEFAULT 0.0,
  last_transaction_at TEXT,
  is_archived INTEGER NOT NULL DEFAULT 0,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  pinned_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (owner_profile_id) REFERENCES local_profiles(id) ON DELETE CASCADE
);

-- 3. Personal Transactions (Gave / Got)
CREATE TABLE IF NOT EXISTS personal_transactions (
  id TEXT PRIMARY KEY NOT NULL,
  customer_id TEXT NOT NULL,
  type TEXT NOT NULL, -- 'gave' | 'got'
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  transaction_date TEXT NOT NULL,
  note TEXT,
  shop_business_name TEXT,
  location_address TEXT,
  location_lat REAL,
  location_lng REAL,
  attachment_id TEXT,
  is_edited INTEGER NOT NULL DEFAULT 0,
  is_calculated INTEGER NOT NULL DEFAULT 0,
  calculated_at TEXT,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  deleted_by TEXT,
  deletion_reason TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
);

-- 4. Groups / Circles
CREATE TABLE IF NOT EXISTS groups (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  description TEXT,
  image_url TEXT,
  creator_profile_id TEXT NOT NULL,
  active_cycle_id TEXT,
  open_join_enabled INTEGER NOT NULL DEFAULT 0,
  cycle_budget REAL,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  pinned_at TEXT,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  origin_device_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 5. Group Members
CREATE TABLE IF NOT EXISTS group_members (
  id TEXT PRIMARY KEY NOT NULL,
  group_id TEXT NOT NULL,
  profile_id TEXT,
  user_email TEXT NOT NULL,
  display_name TEXT,
  avatar_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- 'invited' | 'accepted' | 'declined' | 'removed' | 'left'
  role TEXT NOT NULL DEFAULT 'member', -- 'owner' | 'admin' | 'member'
  invited_at TEXT NOT NULL,
  joined_at TEXT,
  left_at TEXT,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  origin_device_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE
);

-- 6. Group Invitations
CREATE TABLE IF NOT EXISTS group_invitations (
  id TEXT PRIMARY KEY NOT NULL,
  group_id TEXT NOT NULL,
  group_title TEXT NOT NULL,
  group_image_url TEXT,
  inviter_user_id TEXT NOT NULL,
  inviter_name TEXT,
  invitee_email TEXT NOT NULL,
  invitee_user_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'accepted' | 'declined'
  sync_status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  responded_at TEXT,
  FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE
);

-- 7. Expense Cycles (Discrete settlement cycles with ZERO feature)
CREATE TABLE IF NOT EXISTS expense_cycles (
  id TEXT PRIMARY KEY NOT NULL,
  group_id TEXT NOT NULL,
  cycle_number INTEGER NOT NULL DEFAULT 1,
  cycle_title TEXT NOT NULL,
  start_date TEXT NOT NULL,
  closed_date TEXT,
  status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'archived'
  total_spending REAL NOT NULL DEFAULT 0.0,
  settlement_snapshot TEXT, -- JSON snapshot of who owes whom when zeroed
  sync_status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE
);

-- 8. Group Expenses
CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY NOT NULL,
  cycle_id TEXT NOT NULL,
  payer_profile_id TEXT NOT NULL,
  total_amount REAL NOT NULL,
  description TEXT NOT NULL,
  expense_date TEXT NOT NULL,
  shop_business_name TEXT,
  location_address TEXT,
  split_type TEXT NOT NULL DEFAULT 'equal',
  category TEXT DEFAULT 'Other',
  is_edited INTEGER NOT NULL DEFAULT 0,
  is_reversed INTEGER NOT NULL DEFAULT 0, -- Soft-delete / reversal
  reversed_at TEXT,
  reversed_by TEXT,
  reversal_reason TEXT,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  deleted_by TEXT,
  deletion_reason TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  origin_device_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (cycle_id) REFERENCES expense_cycles(id) ON DELETE CASCADE
);

-- 9. Expense Participants (Sub-allocations per member)
CREATE TABLE IF NOT EXISTS expense_participants (
  id TEXT PRIMARY KEY NOT NULL,
  expense_id TEXT NOT NULL,
  profile_id TEXT NOT NULL,
  allocated_share REAL NOT NULL,
  is_manual_override INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (expense_id) REFERENCES expenses(id) ON DELETE CASCADE
);

-- 10. Settlements
CREATE TABLE IF NOT EXISTS settlements (
  id TEXT PRIMARY KEY NOT NULL,
  cycle_id TEXT NOT NULL,
  from_profile_id TEXT NOT NULL,
  to_profile_id TEXT NOT NULL,
  amount REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  upi_transaction_ref TEXT,
  settled_at TEXT,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (cycle_id) REFERENCES expense_cycles(id) ON DELETE CASCADE
);

-- 11. Sync Queue (Idempotent background synchronization queue)
CREATE TABLE IF NOT EXISTS sync_queue (
  id TEXT PRIMARY KEY NOT NULL,
  operation_type TEXT NOT NULL, -- 'CREATE' | 'UPDATE' | 'DELETE'
  entity_type TEXT NOT NULL,    -- 'customer' | 'transaction' | 'group' | etc.
  entity_id TEXT NOT NULL,
  payload TEXT NOT NULL,        -- JSON string of entity data
  version INTEGER NOT NULL DEFAULT 1,
  retry_count INTEGER NOT NULL DEFAULT 0,
  sync_status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'uploading' | 'synced' | 'failed' | 'conflict'
  origin_device_id TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL
);

-- 12. Attachments (Offline image receipts)
CREATE TABLE IF NOT EXISTS attachments (
  id TEXT PRIMARY KEY NOT NULL,
  parent_entity_type TEXT NOT NULL, -- 'personal_transaction' | 'group_expense' | 'settlement'
  parent_entity_id TEXT NOT NULL,
  local_uri TEXT NOT NULL,
  remote_url TEXT,
  mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
  file_size INTEGER NOT NULL DEFAULT 0,
  upload_status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 13. User Connections (Connection request & trust boundary)
CREATE TABLE IF NOT EXISTS user_connections (
  id TEXT PRIMARY KEY NOT NULL,
  requester_profile_id TEXT NOT NULL,
  target_email TEXT NOT NULL,
  target_profile_id TEXT,
  target_name TEXT,
  target_avatar_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'accepted' | 'rejected' | 'blocked' | 'cancelled'
  sync_status TEXT NOT NULL DEFAULT 'pending',
  origin_device_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 14. Notifications (In-app notification log)
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  data TEXT, -- JSON string payload
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- 15. Conflict Audit Trail
CREATE TABLE IF NOT EXISTS conflicts (
  id TEXT PRIMARY KEY NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  local_version INTEGER NOT NULL,
  remote_version INTEGER NOT NULL,
  local_payload TEXT NOT NULL,
  remote_payload TEXT NOT NULL,
  resolved INTEGER NOT NULL DEFAULT 0,
  resolution_strategy TEXT,
  created_at TEXT NOT NULL
);

-- 16. Circle Join Tokens (Cryptographically secure, rotatable temporary codes)
CREATE TABLE IF NOT EXISTS circle_join_tokens (
  id TEXT PRIMARY KEY NOT NULL,
  circle_id TEXT NOT NULL,
  token_code TEXT NOT NULL UNIQUE,
  created_by_profile_id TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  expires_at TEXT,
  created_at TEXT NOT NULL,
  revoked_at TEXT,
  FOREIGN KEY (circle_id) REFERENCES groups(id) ON DELETE CASCADE
);

-- 17. Circle Join Requests (Peer requests to join Circles)
CREATE TABLE IF NOT EXISTS circle_join_requests (
  id TEXT PRIMARY KEY NOT NULL,
  circle_id TEXT NOT NULL,
  requester_user_id TEXT NOT NULL,
  requester_name TEXT NOT NULL,
  requester_short_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'accepted' | 'rejected'
  sync_status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  responded_at TEXT,
  FOREIGN KEY (circle_id) REFERENCES groups(id) ON DELETE CASCADE
);

-- 18. Transaction Edits (Audit history of modifications, stores previous values)
CREATE TABLE IF NOT EXISTS transaction_edits (
  id TEXT PRIMARY KEY NOT NULL,
  transaction_id TEXT NOT NULL,
  previous_amount REAL NOT NULL,
  previous_type TEXT NOT NULL,
  previous_date TEXT NOT NULL,
  previous_note TEXT,
  edited_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (transaction_id) REFERENCES personal_transactions(id) ON DELETE CASCADE
);

-- 19. Expense Edits (Audit history of group expense modifications)
CREATE TABLE IF NOT EXISTS expense_edits (
  id TEXT PRIMARY KEY NOT NULL,
  expense_id TEXT NOT NULL,
  previous_amount REAL NOT NULL,
  previous_date TEXT NOT NULL,
  previous_note TEXT,
  bills_deleted INTEGER NOT NULL DEFAULT 0,
  edited_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (expense_id) REFERENCES expenses(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_expense_edits_exp ON expense_edits(expense_id, edited_at DESC);

-- 20. Recurring Fixed Expenses (Auto-logged bills e.g. Rent, Wi-Fi, Maid, Newspaper)
CREATE TABLE IF NOT EXISTS recurring_expenses (
  id TEXT PRIMARY KEY NOT NULL,
  group_id TEXT NOT NULL,
  title TEXT NOT NULL,
  amount REAL NOT NULL,
  payer_profile_id TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Other',
  split_type TEXT NOT NULL DEFAULT 'equal',
  day_of_month INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  last_processed_month TEXT,
  last_processed_expense_id TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_recurring_expenses_group ON recurring_expenses(group_id, is_active);

-- High-performance indexes
CREATE INDEX IF NOT EXISTS idx_customers_owner ON customers(owner_profile_id);
CREATE INDEX IF NOT EXISTS idx_personal_tx_customer ON personal_transactions(customer_id, transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_tx_edits_tx ON transaction_edits(transaction_id, edited_at DESC);
CREATE INDEX IF NOT EXISTS idx_sync_queue_status ON sync_queue(sync_status, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_expenses_cycle ON expenses(cycle_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_reversed ON expenses(cycle_id, is_reversed);
CREATE INDEX IF NOT EXISTS idx_group_members_group ON group_members(group_id, status);
CREATE INDEX IF NOT EXISTS idx_group_invitations_user ON group_invitations(invitee_email, status);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_attachments_parent ON attachments(parent_entity_id);
CREATE INDEX IF NOT EXISTS idx_user_connections_user ON user_connections(requester_profile_id, status);
CREATE INDEX IF NOT EXISTS idx_join_tokens_circle ON circle_join_tokens(circle_id, is_active);
CREATE INDEX IF NOT EXISTS idx_join_tokens_code ON circle_join_tokens(token_code);
CREATE INDEX IF NOT EXISTS idx_join_requests_circle ON circle_join_requests(circle_id, status);
`;
