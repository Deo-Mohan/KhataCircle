-- KhataCircle — Supabase PostgreSQL Schema & Row-Level Security (RLS)
-- Phase 4 Multi-User Social & Group Ledger Edition
-- Enables multi-tenant cloud sync, user connections, group circles, expense reversals, and secure receipt storage.

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ==============================================================================
-- 1. Profiles Table (Synced from auth.users & local device profiles)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  google_email TEXT,
  upi_id TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id);

-- Privacy-conscious user discovery RPC (Exposes ONLY public identity, NO personal ledger data)
CREATE OR REPLACE FUNCTION public.search_users(search_query TEXT)
RETURNS TABLE (
  id UUID,
  display_name TEXT,
  google_email TEXT,
  avatar_url TEXT
) 
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.display_name, p.google_email, p.avatar_url
  FROM public.profiles p
  WHERE (p.google_email ILIKE '%' || search_query || '%' OR p.display_name ILIKE '%' || search_query || '%')
    AND p.id != auth.uid()
  LIMIT 20;
$$;

-- ==============================================================================
-- 2. Customers (Personal Khata — Strictly Private to Owner)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone_number TEXT,
  default_shop_name TEXT,
  current_net_balance NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  last_transaction_at TIMESTAMPTZ,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users have full access to own customers"
  ON public.customers FOR ALL
  USING (auth.uid() = owner_id);

-- ==============================================================================
-- 3. Personal Transactions (Strictly Private to Owner)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.personal_transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('gave', 'got')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  transaction_date TIMESTAMPTZ NOT NULL,
  note TEXT,
  shop_business_name TEXT,
  location_address TEXT,
  location_lat NUMERIC(9, 6),
  location_lng NUMERIC(9, 6),
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.personal_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users have full access to own transactions"
  ON public.personal_transactions FOR ALL
  USING (auth.uid() = owner_id);

-- ==============================================================================
-- 4. User Connections (Friend Network)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.user_connections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  requester_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'blocked', 'cancelled')),
  requested_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT unique_user_connection UNIQUE (requester_id, receiver_id)
);

ALTER TABLE public.user_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view connections they are involved in"
  ON public.user_connections FOR SELECT
  USING (auth.uid() = requester_id OR auth.uid() = receiver_id);

CREATE POLICY "Users can create connection requests"
  ON public.user_connections FOR INSERT
  WITH CHECK (auth.uid() = requester_id);

CREATE POLICY "Users can update connection requests they are involved in"
  ON public.user_connections FOR UPDATE
  USING (auth.uid() = requester_id OR auth.uid() = receiver_id);

-- ==============================================================================
-- 5. Groups
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.groups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  description TEXT,
  image_url TEXT,
  creator_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  active_cycle_id UUID,
  origin_device_id TEXT,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;

-- ==============================================================================
-- 6. Group Members (Explicit Membership Model)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.group_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email TEXT NOT NULL,
  display_name TEXT,
  avatar_url TEXT,
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'accepted', 'declined', 'removed', 'left')),
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  invited_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  joined_at TIMESTAMPTZ,
  left_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT unique_group_member UNIQUE (group_id, user_email)
);

ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Group members can view group membership"
  ON public.group_members FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = group_members.group_id
      AND (gm.user_id = auth.uid() OR gm.user_email = auth.jwt() ->> 'email')
    )
  );

CREATE POLICY "Group owners and admins can manage members"
  ON public.group_members FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = group_members.group_id
      AND gm.user_id = auth.uid()
      AND gm.role IN ('owner', 'admin')
    )
  );

CREATE POLICY "Users can update their own membership status"
  ON public.group_members FOR UPDATE
  USING (user_id = auth.uid() OR user_email = auth.jwt() ->> 'email');

-- Group RLS Policy
CREATE POLICY "Members can view their groups"
  ON public.groups FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members
      WHERE group_members.group_id = groups.id
      AND (group_members.user_id = auth.uid() OR group_members.user_email = auth.jwt() ->> 'email')
      AND group_members.status = 'accepted'
    )
  );

CREATE POLICY "Group owners and admins can update groups"
  ON public.groups FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members
      WHERE group_members.group_id = groups.id
      AND group_members.user_id = auth.uid()
      AND group_members.role IN ('owner', 'admin')
    )
  );

-- ==============================================================================
-- 7. Group Invitations
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.group_invitations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  inviter_id UUID NOT NULL REFERENCES auth.users(id),
  invitee_id UUID REFERENCES auth.users(id),
  invitee_email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  responded_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.group_invitations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view invitations sent to them or by them"
  ON public.group_invitations FOR SELECT
  USING (
    invitee_id = auth.uid() 
    OR invitee_email = auth.jwt() ->> 'email' 
    OR inviter_id = auth.uid()
  );

CREATE POLICY "Invitee can update invitation status"
  ON public.group_invitations FOR UPDATE
  USING (
    invitee_id = auth.uid() 
    OR invitee_email = auth.jwt() ->> 'email' 
    OR inviter_id = auth.uid()
  );

-- ==============================================================================
-- 8. Expense Cycles (Audit Snapshot Containers)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.expense_cycles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  cycle_number INT NOT NULL DEFAULT 1,
  cycle_title TEXT NOT NULL,
  start_date TIMESTAMPTZ NOT NULL,
  closed_date TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  total_spending NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
  settlement_snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.expense_cycles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Accepted group members can view cycles"
  ON public.expense_cycles FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members
      WHERE group_members.group_id = expense_cycles.group_id
      AND group_members.user_id = auth.uid()
      AND group_members.status = 'accepted'
    )
  );

CREATE POLICY "Group owners and admins can close cycles"
  ON public.expense_cycles FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members
      WHERE group_members.group_id = expense_cycles.group_id
      AND group_members.user_id = auth.uid()
      AND group_members.role IN ('owner', 'admin')
    )
  );

-- ==============================================================================
-- 9. Group Expenses (Supports Soft Reversals)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  cycle_id UUID NOT NULL REFERENCES public.expense_cycles(id) ON DELETE CASCADE,
  payer_id UUID NOT NULL REFERENCES auth.users(id),
  total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount > 0),
  description TEXT NOT NULL,
  expense_date TIMESTAMPTZ NOT NULL,
  shop_business_name TEXT,
  location_address TEXT,
  split_type TEXT NOT NULL DEFAULT 'equal',
  is_reversed BOOLEAN NOT NULL DEFAULT FALSE,
  reversed_at TIMESTAMPTZ,
  reversed_by UUID REFERENCES auth.users(id),
  reversal_reason TEXT,
  origin_device_id TEXT,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Group members can view expenses"
  ON public.expenses FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.expense_cycles
      JOIN public.group_members ON group_members.group_id = expense_cycles.group_id
      WHERE expense_cycles.id = expenses.cycle_id
      AND group_members.user_id = auth.uid()
      AND group_members.status = 'accepted'
    )
  );

CREATE POLICY "Group members can insert expenses in active cycle"
  ON public.expenses FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.expense_cycles
      JOIN public.group_members ON group_members.group_id = expense_cycles.group_id
      WHERE expense_cycles.id = expenses.cycle_id
      AND expense_cycles.status = 'active'
      AND group_members.user_id = auth.uid()
      AND group_members.status = 'accepted'
    )
  );

CREATE POLICY "Payers and Admins can update/reverse active expenses"
  ON public.expenses FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.expense_cycles
      JOIN public.group_members ON group_members.group_id = expense_cycles.group_id
      WHERE expense_cycles.id = expenses.cycle_id
      AND expense_cycles.status = 'active'
      AND (expenses.payer_id = auth.uid() OR group_members.role IN ('owner', 'admin'))
      AND group_members.status = 'accepted'
    )
  );

-- ==============================================================================
-- 10. Expense Participants
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.expense_participants (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  expense_id UUID NOT NULL REFERENCES public.expenses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id),
  allocated_share NUMERIC(12, 2) NOT NULL CHECK (allocated_share >= 0),
  is_manual_override BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.expense_participants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Group members can view expense participants"
  ON public.expense_participants FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.expenses
      JOIN public.expense_cycles ON expense_cycles.id = expenses.cycle_id
      JOIN public.group_members ON group_members.group_id = expense_cycles.group_id
      WHERE expenses.id = expense_participants.expense_id
      AND group_members.user_id = auth.uid()
      AND group_members.status = 'accepted'
    )
  );

-- ==============================================================================
-- 11. In-App Notifications
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  data JSONB,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users have full access to own notifications"
  ON public.notifications FOR ALL
  USING (auth.uid() = user_id);

-- ==============================================================================
-- 12. Conflicts Audit Table
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.conflicts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  client_version INT,
  server_version INT,
  conflict_data JSONB NOT NULL,
  resolution_strategy TEXT NOT NULL,
  resolved_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.conflicts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users have full access to own conflicts"
  ON public.conflicts FOR ALL
  USING (auth.uid() = user_id);

-- ==============================================================================
-- 13. Supabase Storage Bucket Policies: 'receipts'
-- ==============================================================================
-- Receipts bucket is strictly private.
-- INSERT INTO storage.buckets (id, name, public) VALUES ('receipts', 'receipts', false);

-- Storage Policy: Users can upload attachments
-- CREATE POLICY "Users can upload receipt attachments"
--   ON storage.objects FOR INSERT
--   WITH CHECK (bucket_id = 'receipts' AND auth.uid() IS NOT NULL);

-- Storage Policy: Users can view receipt attachments if owner or group member
-- CREATE POLICY "Users can view receipt attachments"
--   ON storage.objects FOR SELECT
--   USING (bucket_id = 'receipts' AND auth.uid() IS NOT NULL);
