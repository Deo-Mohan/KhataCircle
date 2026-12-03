/**
 * KhataCircle — Group Repository (Phase 4 Multi-User & Social Edition)
 * Manages group circles, cycle sequences, explicit membership entities, and invitations.
 */

import { DatabaseAdapter } from '../database/DatabaseAdapter';
import { Group, GroupMember, ExpenseCycle, GroupInvitation, GroupCategory, GroupMemberRole, GroupMemberStatus, InvitationStatus, SyncStatus, CircleJoinToken, CircleJoinRequest } from '../types/index';
import { generateUUID } from '../utils/crypto';
import { SyncQueueRepository } from './SyncQueueRepository';
import { dataEventHub } from '../core/DataEventHub';
import { CircleJoinEngine, JoinCodeValidationResult } from '../services/CircleJoinEngine';

export class GroupRepository {
  public joinEngine: CircleJoinEngine;

  constructor(
    private db: DatabaseAdapter,
    private syncQueue?: SyncQueueRepository
  ) {
    this.joinEngine = new CircleJoinEngine(this.db, this.syncQueue);
  }

  // --- Circle Join Code & Request Operations ---
  async getActiveJoinToken(circleId: string): Promise<CircleJoinToken | null> {
    return this.joinEngine.getActiveToken(circleId);
  }

  async generateJoinToken(circleId: string, creatorProfileId: string): Promise<CircleJoinToken> {
    return this.joinEngine.generateJoinToken(circleId, creatorProfileId);
  }

  async revokeJoinToken(circleId: string): Promise<void> {
    return this.joinEngine.revokeJoinToken(circleId);
  }

  async validateJoinCode(code: string): Promise<JoinCodeValidationResult> {
    return this.joinEngine.validateJoinCode(code);
  }

  async requestToJoinCircle(
    circleId: string,
    user: { userId: string; displayName: string; shortId: string; userEmail?: string }
  ): Promise<{ status: 'accepted' | 'pending'; message: string; requestId?: string }> {
    return this.joinEngine.requestToJoin(circleId, user);
  }

  async getJoinRequests(circleId: string, status = 'pending'): Promise<CircleJoinRequest[]> {
    return this.joinEngine.getJoinRequests(circleId, status);
  }

  async respondToJoinRequest(
    requestId: string,
    action: 'accept' | 'reject'
  ): Promise<{ success: boolean; member?: GroupMember }> {
    return this.joinEngine.respondToJoinRequest(requestId, action);
  }

  async setOpenJoinMode(circleId: string, enabled: boolean): Promise<void> {
    return this.joinEngine.setOpenJoinMode(circleId, enabled);
  }

  async createGroup(data: {
    title: string;
    category?: GroupCategory;
    description?: string;
    imageUrl?: string;
    creatorProfileId: string;
    creatorEmail?: string;
    creatorDisplayName?: string;
    originDeviceId?: string;
    openJoinEnabled?: boolean;
    cycleBudget?: number;
  }): Promise<{ group: Group; initialCycle: ExpenseCycle; initialToken?: CircleJoinToken }> {
    const now = new Date().toISOString();
    const groupId = generateUUID();
    const cycleId = generateUUID();

    const group: Group = {
      id: groupId,
      title: data.title.trim(),
      category: data.category || 'other',
      description: data.description?.trim(),
      imageUrl: data.imageUrl,
      creatorProfileId: data.creatorProfileId,
      activeCycleId: cycleId,
      openJoinEnabled: data.openJoinEnabled ?? false,
      cycleBudget: data.cycleBudget && data.cycleBudget > 0 ? data.cycleBudget : undefined,
      version: 1,
      syncStatus: 'pending',
      originDeviceId: data.originDeviceId,
      createdAt: now,
      updatedAt: now
    };

    const initialCycle: ExpenseCycle = {
      id: cycleId,
      groupId: groupId,
      cycleNumber: 1,
      cycleTitle: 'Cycle #1 (Active)',
      startDate: now,
      status: 'active',
      totalSpending: 0,
      syncStatus: 'pending',
      createdAt: now,
      updatedAt: now
    };

    const creatorEmail = data.creatorEmail || `${data.creatorProfileId}@offline.khatacircle.local`;
    const creatorDisplayName = data.creatorDisplayName || (creatorEmail.includes('@') ? creatorEmail.split('@')[0] : 'Circle Member');

    const ownerMember: GroupMember = {
      id: generateUUID(),
      groupId: groupId,
      userId: data.creatorProfileId,
      userEmail: creatorEmail,
      displayName: creatorDisplayName,
      status: 'accepted',
      role: 'owner',
      invitedAt: now,
      joinedAt: now,
      syncStatus: 'pending',
      originDeviceId: data.originDeviceId,
      createdAt: now,
      updatedAt: now
    };

    await this.db.transaction(async (adapter) => {
      // 1. Insert Group
      await adapter.run(
        `INSERT INTO groups (id, title, category, description, image_url, creator_profile_id, active_cycle_id, open_join_enabled, cycle_budget, version, sync_status, origin_device_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          group.id,
          group.title,
          group.category,
          group.description || null,
          group.imageUrl || null,
          group.creatorProfileId,
          group.activeCycleId || null,
          group.openJoinEnabled ? 1 : 0,
          group.cycleBudget ?? null,
          group.version,
          group.syncStatus,
          group.originDeviceId || null,
          group.createdAt,
          group.updatedAt
        ]
      );

      // 2. Insert Cycle #1
      await adapter.run(
        `INSERT INTO expense_cycles (id, group_id, cycle_number, cycle_title, start_date, status, total_spending, sync_status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          initialCycle.id,
          initialCycle.groupId,
          initialCycle.cycleNumber,
          initialCycle.cycleTitle,
          initialCycle.startDate,
          initialCycle.status,
          initialCycle.totalSpending,
          initialCycle.syncStatus,
          initialCycle.createdAt,
          initialCycle.updatedAt
        ]
      );

      // 3. Insert Owner Member
      await adapter.run(
        `INSERT INTO group_members (id, group_id, profile_id, user_email, display_name, status, role, invited_at, joined_at, sync_status, origin_device_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ownerMember.id,
          ownerMember.groupId,
          ownerMember.userId,
          ownerMember.userEmail,
          ownerMember.displayName || null,
          ownerMember.status,
          ownerMember.role,
          ownerMember.invitedAt,
          ownerMember.joinedAt || null,
          ownerMember.syncStatus,
          ownerMember.originDeviceId || null,
          ownerMember.createdAt,
          ownerMember.updatedAt
        ]
      );
    });

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'CREATE',
        entityType: 'group',
        entityId: group.id,
        payload: { ...group },
        version: group.version
      });

      await this.syncQueue.enqueue({
        operationType: 'CREATE',
        entityType: 'expense_cycle',
        entityId: initialCycle.id,
        payload: { ...initialCycle },
        version: 1
      });

      await this.syncQueue.enqueue({
        operationType: 'CREATE',
        entityType: 'group_member',
        entityId: ownerMember.id,
        payload: { ...ownerMember },
        version: 1
      });
    }

    let initialToken: CircleJoinToken | undefined;
    try {
      initialToken = await this.joinEngine.generateJoinToken(group.id, group.creatorProfileId);
    } catch {
      // Ignored if offline or optional
    }

    dataEventHub.emit('groups:changed', { groupId: group.id });
    dataEventHub.emit('cycles:changed', { groupId: group.id, cycleId: initialCycle.id });

    return { group, initialCycle, initialToken };
  }

  async getGroups(_profileId?: string): Promise<Group[]> {
    // Return all active groups on this local device so groups NEVER disappear
    const rows = await this.db.all<{
      id: string;
      title: string;
      category: GroupCategory;
      description?: string;
      image_url?: string;
      creator_profile_id: string;
      active_cycle_id?: string;
      version: number;
      sync_status: SyncStatus;
      origin_device_id?: string;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT * FROM groups ORDER BY is_pinned DESC, pinned_at DESC, updated_at DESC`
    );

    return rows.map(r => ({
      id: r.id,
      title: r.title,
      category: r.category,
      description: r.description,
      imageUrl: r.image_url,
      creatorProfileId: r.creator_profile_id,
      activeCycleId: r.active_cycle_id,
      openJoinEnabled: (r as any).open_join_enabled === 1,
      cycleBudget: (r as any).cycle_budget ?? undefined,
      isPinned: (r as any).is_pinned === 1,
      pinnedAt: (r as any).pinned_at,
      version: r.version,
      syncStatus: r.sync_status,
      originDeviceId: r.origin_device_id,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    }));
  }

  async getGroupById(id: string): Promise<Group | null> {
    const r = await this.db.get<{
      id: string;
      title: string;
      category: GroupCategory;
      description?: string;
      image_url?: string;
      creator_profile_id: string;
      active_cycle_id?: string;
      version: number;
      sync_status: SyncStatus;
      origin_device_id?: string;
      created_at: string;
      updated_at: string;
    }>(`SELECT * FROM groups WHERE id = ?`, [id]);

    if (!r) return null;

    return {
      id: r.id,
      title: r.title,
      category: r.category,
      description: r.description,
      imageUrl: r.image_url,
      creatorProfileId: r.creator_profile_id,
      activeCycleId: r.active_cycle_id,
      openJoinEnabled: (r as any).open_join_enabled === 1,
      cycleBudget: (r as any).cycle_budget ?? undefined,
      isPinned: (r as any).is_pinned === 1,
      pinnedAt: (r as any).pinned_at,
      version: r.version,
      syncStatus: r.sync_status,
      originDeviceId: r.origin_device_id,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  }

  async updateGroupBudget(groupId: string, cycleBudget?: number): Promise<void> {
    const now = new Date().toISOString();
    const sanitized = cycleBudget && cycleBudget > 0 ? cycleBudget : null;
    await this.db.run(
      `UPDATE groups SET cycle_budget = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`,
      [sanitized, now, groupId]
    );
  }

  /**
   * Updates group details: title/name, category, and description.
   */
  async updateGroup(
    groupId: string,
    data: {
      title?: string;
      category?: GroupCategory;
      description?: string;
    }
  ): Promise<Group> {
    const existing = await this.getGroupById(groupId);
    if (!existing) {
      throw new Error(`Group with id ${groupId} not found`);
    }

    const now = new Date().toISOString();
    const newTitle = data.title !== undefined ? data.title.trim() : existing.title;
    const newCategory = data.category !== undefined ? data.category : existing.category;
    const newDescription =
      data.description !== undefined ? data.description.trim() : existing.description;

    if (!newTitle) {
      throw new Error('Group name cannot be blank');
    }

    await this.db.run(
      `UPDATE groups 
       SET title = ?, category = ?, description = ?, updated_at = ?, version = version + 1, sync_status = 'pending'
       WHERE id = ?`,
      [newTitle, newCategory, newDescription || null, now, groupId]
    );

    const updated = await this.getGroupById(groupId);
    if (!updated) {
      throw new Error('Failed to update group');
    }

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'UPDATE',
        entityType: 'group',
        entityId: groupId,
        payload: { ...updated },
      });
    }

    dataEventHub.emit('groups:changed', { groupId });

    return updated;
  }

  /**
   * Toggle pin status for a group (limit: max 3 pinned groups)
   */
  async togglePinGroup(groupId: string): Promise<boolean> {
    const group = await this.getGroupById(groupId);
    if (!group) throw new Error(`Group ${groupId} not found`);

    if (!group.isPinned) {
      const pinned = await this.db.all<{ id: string }>(
        `SELECT id FROM groups WHERE is_pinned = 1`
      );
      if (pinned.length >= 3) {
        throw new Error('Maximum 3 groups can be pinned');
      }

      const now = new Date().toISOString();
      await this.db.run(
        `UPDATE groups SET is_pinned = 1, pinned_at = ?, updated_at = ? WHERE id = ?`,
        [now, now, groupId]
      );
    } else {
      const now = new Date().toISOString();
      await this.db.run(
        `UPDATE groups SET is_pinned = 0, pinned_at = NULL, updated_at = ? WHERE id = ?`,
        [now, groupId]
      );
    }

    dataEventHub.emit('groups:changed', { groupId });
    return !group.isPinned;
  }

  /**
   * Delete group and associated cycles, expenses, members, and invitations
   */
  async deleteGroup(groupId: string): Promise<void> {
    const group = await this.getGroupById(groupId);
    if (!group) return;

    await this.db.transaction(async (adapter) => {
      await adapter.run(`DELETE FROM expenses WHERE group_id = ?`, [groupId]);
      await adapter.run(`DELETE FROM expense_cycles WHERE group_id = ?`, [groupId]);
      await adapter.run(`DELETE FROM group_members WHERE group_id = ?`, [groupId]);
      await adapter.run(`DELETE FROM group_invitations WHERE group_id = ?`, [groupId]);
      await adapter.run(`DELETE FROM groups WHERE id = ?`, [groupId]);
    });

    dataEventHub.emit('groups:changed', { groupId });
  }

  async getActiveCycle(groupId: string): Promise<ExpenseCycle | null> {
    const r = await this.db.get<{
      id: string;
      group_id: string;
      cycle_number: number;
      cycle_title: string;
      start_date: string;
      closed_date?: string;
      status: string;
      total_spending: number;
      settlement_snapshot?: string;
      sync_status: SyncStatus;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT * FROM expense_cycles WHERE group_id = ? AND status = 'active' LIMIT 1`,
      [groupId]
    );

    if (!r) return null;

    return {
      id: r.id,
      groupId: r.group_id,
      cycleNumber: r.cycle_number,
      cycleTitle: r.cycle_title,
      startDate: r.start_date,
      closedDate: r.closed_date,
      status: r.status as ExpenseCycle['status'],
      totalSpending: r.total_spending,
      settlementSnapshot: r.settlement_snapshot,
      syncStatus: r.sync_status,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  }

  async getGroupCycles(groupId: string): Promise<ExpenseCycle[]> {
    const rows = await this.db.all<{
      id: string;
      group_id: string;
      cycle_number: number;
      cycle_title: string;
      start_date: string;
      closed_date?: string;
      status: string;
      total_spending: number;
      settlement_snapshot?: string;
      sync_status: SyncStatus;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT * FROM expense_cycles WHERE group_id = ? ORDER BY cycle_number DESC`,
      [groupId]
    );

    return rows.map((r) => ({
      id: r.id,
      groupId: r.group_id,
      cycleNumber: r.cycle_number,
      cycleTitle: r.cycle_title,
      startDate: r.start_date,
      closedDate: r.closed_date,
      status: r.status as ExpenseCycle['status'],
      totalSpending: r.total_spending,
      settlementSnapshot: r.settlement_snapshot,
      syncStatus: r.sync_status,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  // --- Member Management ---

  async addMember(data: {
    groupId: string;
    userId?: string;
    profileId?: string;
    userEmail: string;
    displayName?: string;
    avatarUrl?: string;
    role?: GroupMemberRole;
    status?: GroupMemberStatus;
    originDeviceId?: string;
  }): Promise<GroupMember> {
    const existing = await this.getMember(data.groupId, data.userEmail);
    const now = new Date().toISOString();
    const effectiveUserId = data.userId || data.profileId || '';

    if (existing) {
      if (existing.status === 'accepted') {
        return existing;
      }
      // Re-add / update status
      const updatedStatus = data.status || 'accepted';
      await this.db.run(
        `UPDATE group_members 
         SET status = ?, role = COALESCE(?, role), profile_id = COALESCE(?, profile_id), joined_at = ?, left_at = NULL, updated_at = ?, sync_status = 'pending'
         WHERE id = ?`,
        [updatedStatus, data.role || null, effectiveUserId || null, updatedStatus === 'accepted' ? now : null, now, existing.id]
      );
      const updated = await this.getMember(data.groupId, data.userEmail);
      if (!updated) throw new Error('Member update failed');
      return updated;
    }

    const member: GroupMember = {
      id: generateUUID(),
      groupId: data.groupId,
      userId: effectiveUserId,
      profileId: effectiveUserId,
      userEmail: data.userEmail.toLowerCase().trim(),
      displayName: data.displayName || data.userEmail.split('@')[0],
      avatarUrl: data.avatarUrl,
      status: data.status || 'invited',
      role: data.role || 'member',
      invitedAt: now,
      joinedAt: data.status === 'accepted' ? now : undefined,
      syncStatus: 'pending',
      originDeviceId: data.originDeviceId,
      createdAt: now,
      updatedAt: now
    };

    await this.db.run(
      `INSERT INTO group_members (id, group_id, profile_id, user_email, display_name, avatar_url, status, role, invited_at, joined_at, sync_status, origin_device_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        member.id,
        member.groupId,
        member.userId,
        member.userEmail,
        member.displayName || null,
        member.avatarUrl || null,
        member.status,
        member.role,
        member.invitedAt,
        member.joinedAt || null,
        member.syncStatus,
        member.originDeviceId || null,
        member.createdAt,
        member.updatedAt
      ]
    );

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'CREATE',
        entityType: 'group_member',
        entityId: member.id,
        payload: { ...member }
      });
    }

    dataEventHub.emit('groups:changed', { groupId: data.groupId });

    return member;
  }

  async getMember(groupId: string, userIdentifier: string): Promise<GroupMember | null> {
    const clean = userIdentifier.toLowerCase().trim();
    const isEmail = clean.includes('@');

    let r = await this.db.get<{
      id: string;
      group_id: string;
      profile_id: string;
      user_email: string;
      display_name?: string;
      avatar_url?: string;
      status: GroupMemberStatus;
      role: GroupMemberRole;
      invited_at: string;
      joined_at?: string;
      left_at?: string;
      sync_status: SyncStatus;
      origin_device_id?: string;
      created_at: string;
      updated_at: string;
    }>(
      isEmail
        ? `SELECT * FROM group_members WHERE group_id = ? AND user_email = ? LIMIT 1`
        : `SELECT * FROM group_members WHERE group_id = ? AND profile_id = ? LIMIT 1`,
      [groupId, isEmail ? clean : userIdentifier]
    );

    if (!r) {
      r = await this.db.get(
        isEmail
          ? `SELECT * FROM group_members WHERE group_id = ? AND profile_id = ? LIMIT 1`
          : `SELECT * FROM group_members WHERE group_id = ? AND user_email = ? LIMIT 1`,
        [groupId, isEmail ? clean : userIdentifier]
      );
    }

    if (!r) return null;

    return {
      id: r.id,
      groupId: r.group_id,
      userId: r.profile_id,
      profileId: r.profile_id,
      userEmail: r.user_email,
      displayName: r.display_name,
      avatarUrl: r.avatar_url,
      status: r.status,
      role: r.role,
      invitedAt: r.invited_at,
      joinedAt: r.joined_at,
      leftAt: r.left_at,
      syncStatus: r.sync_status,
      originDeviceId: r.origin_device_id,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  }

  async getMembers(groupId: string, statusFilter?: GroupMemberStatus): Promise<GroupMember[]> {
    let sql = `SELECT * FROM group_members WHERE group_id = ?`;
    const params: unknown[] = [groupId];

    if (statusFilter) {
      sql += ` AND status = ?`;
      params.push(statusFilter);
    }
    sql += ` ORDER BY joined_at ASC, invited_at ASC`;

    const rows = await this.db.all<{
      id: string;
      group_id: string;
      profile_id: string;
      user_email: string;
      display_name?: string;
      avatar_url?: string;
      status: GroupMemberStatus;
      role: GroupMemberRole;
      invited_at: string;
      joined_at?: string;
      left_at?: string;
      sync_status: SyncStatus;
      origin_device_id?: string;
      created_at: string;
      updated_at: string;
    }>(sql, params);

    return rows.map(r => ({
      id: r.id,
      groupId: r.group_id,
      userId: r.profile_id,
      profileId: r.profile_id,
      userEmail: r.user_email,
      displayName: r.display_name,
      avatarUrl: r.avatar_url,
      status: r.status,
      role: r.role,
      invitedAt: r.invited_at,
      joinedAt: r.joined_at,
      leftAt: r.left_at,
      syncStatus: r.sync_status,
      originDeviceId: r.origin_device_id,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    }));
  }

  async updateMemberStatus(
    arg1: string | { groupId: string; profileId?: string; userEmail?: string; status: GroupMemberStatus; role?: GroupMemberRole },
    arg2?: string,
    arg3?: GroupMemberStatus,
    arg4?: GroupMemberRole
  ): Promise<GroupMember> {
    let groupId: string;
    let userIdentifier: string;
    let status: GroupMemberStatus;
    let role: GroupMemberRole | undefined;

    if (typeof arg1 === 'object') {
      groupId = arg1.groupId;
      userIdentifier = arg1.profileId || arg1.userEmail || '';
      status = arg1.status;
      role = arg1.role;
    } else {
      groupId = arg1;
      userIdentifier = arg2 || '';
      status = arg3!;
      role = arg4;
    }

    const existing = await this.getMember(groupId, userIdentifier);
    if (!existing) {
      throw new Error(`Member ${userIdentifier} not found in group ${groupId}`);
    }

    const now = new Date().toISOString();
    const joinedAt = status === 'accepted' ? (existing.joinedAt || now) : existing.joinedAt;
    const leftAt = (status === 'removed' || status === 'left') ? now : undefined;

    await this.db.run(
      `UPDATE group_members 
       SET status = ?, role = COALESCE(?, role), joined_at = ?, left_at = ?, updated_at = ?, sync_status = 'pending'
       WHERE id = ?`,
      [status, role || null, joinedAt || null, leftAt || null, now, existing.id]
    );

    const updated = await this.getMember(groupId, userIdentifier);
    if (!updated) throw new Error('Member status update failed');

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'UPDATE',
        entityType: 'group_member',
        entityId: existing.id,
        payload: { ...updated }
      });
    }

    dataEventHub.emit('groups:changed', { groupId });

    return updated;
  }

  /**
   * Updates the display name of a custom or group member.
   */
  async updateMemberDisplayName(
    groupId: string,
    userIdentifier: string,
    newDisplayName: string
  ): Promise<GroupMember> {
    const existing = await this.getMember(groupId, userIdentifier);
    if (!existing) {
      throw new Error(`Member ${userIdentifier} not found in group ${groupId}`);
    }

    const trimmedName = newDisplayName.trim();
    if (!trimmedName) {
      throw new Error('Member display name cannot be blank');
    }

    const now = new Date().toISOString();
    await this.db.run(
      `UPDATE group_members 
       SET display_name = ?, updated_at = ?, sync_status = 'pending'
       WHERE id = ?`,
      [trimmedName, now, existing.id]
    );

    const updated = await this.getMember(groupId, userIdentifier);
    if (!updated) throw new Error('Member name update failed');

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'UPDATE',
        entityType: 'group_member',
        entityId: existing.id,
        payload: { ...updated }
      });
    }

    dataEventHub.emit('groups:changed', { groupId });

    return updated;
  }

  // --- Group Invitations ---

  async createInvitation(data: {
    groupId: string;
    groupTitle?: string;
    groupImageUrl?: string;
    inviterUserId?: string;
    inviterProfileId?: string;
    inviterName?: string;
    inviteeEmail: string;
    inviteeDisplayName?: string;
  }): Promise<GroupInvitation> {
    const now = new Date().toISOString();
    let title = data.groupTitle;
    let img = data.groupImageUrl;
    if (!title) {
      const g = await this.getGroupById(data.groupId);
      title = g?.title || 'Group';
      img = img || g?.imageUrl;
    }
    const inviterId = data.inviterUserId || data.inviterProfileId || '';
    const cleanEmail = data.inviteeEmail.toLowerCase().trim();

    const invitation: GroupInvitation = {
      id: generateUUID(),
      groupId: data.groupId,
      groupTitle: title,
      groupImageUrl: img,
      inviterUserId: inviterId,
      inviterName: data.inviterName,
      inviteeEmail: cleanEmail,
      status: 'pending',
      syncStatus: 'pending',
      createdAt: now
    };

    await this.db.run(
      `INSERT INTO group_invitations (id, group_id, group_title, group_image_url, inviter_user_id, inviter_name, invitee_email, status, sync_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        invitation.id,
        invitation.groupId,
        invitation.groupTitle,
        invitation.groupImageUrl || null,
        invitation.inviterUserId,
        invitation.inviterName || null,
        invitation.inviteeEmail,
        invitation.status,
        invitation.syncStatus,
        invitation.createdAt
      ]
    );

    // Also register member record as 'invited'
    await this.addMember({
      groupId: data.groupId,
      userId: '',
      userEmail: cleanEmail,
      displayName: data.inviteeDisplayName,
      status: 'invited',
      role: 'member'
    });

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'CREATE',
        entityType: 'group_invitation',
        entityId: invitation.id,
        payload: { ...invitation }
      });
    }

    dataEventHub.emit('groups:changed', { groupId: data.groupId });

    return invitation;
  }

  async getInvitationsForUser(email: string, statusFilter?: InvitationStatus): Promise<GroupInvitation[]> {
    let sql = `SELECT * FROM group_invitations WHERE invitee_email = ?`;
    const params: unknown[] = [email.toLowerCase().trim()];

    if (statusFilter) {
      sql += ` AND status = ?`;
      params.push(statusFilter);
    }
    sql += ` ORDER BY created_at DESC`;

    const rows = await this.db.all<{
      id: string;
      group_id: string;
      group_title: string;
      group_image_url?: string;
      inviter_user_id: string;
      inviter_name?: string;
      invitee_email: string;
      invitee_user_id?: string;
      status: InvitationStatus;
      sync_status: SyncStatus;
      created_at: string;
      responded_at?: string;
    }>(sql, params);

    return rows.map(r => ({
      id: r.id,
      groupId: r.group_id,
      groupTitle: r.group_title,
      groupImageUrl: r.group_image_url,
      inviterUserId: r.inviter_user_id,
      inviterName: r.inviter_name,
      inviteeEmail: r.invitee_email,
      inviteeUserId: r.invitee_user_id,
      status: r.status,
      syncStatus: r.sync_status,
      createdAt: r.created_at,
      respondedAt: r.responded_at
    }));
  }

  async respondToInvitation(params: {
    invitationId: string;
    response?: 'accept' | 'decline';
    accept?: boolean;
    userId?: string;
    inviteeProfileId?: string;
    displayName?: string;
  }): Promise<GroupInvitation & { member?: GroupMember; invitation: GroupInvitation }> {
    const now = new Date().toISOString();
    const isAccept = params.response ? params.response === 'accept' : params.accept === true;
    const newStatus: InvitationStatus = isAccept ? 'accepted' : 'declined';
    const effectiveUserId = params.userId || params.inviteeProfileId || '';

    await this.db.run(
      `UPDATE group_invitations 
       SET status = ?, invitee_user_id = ?, responded_at = ?, sync_status = 'pending'
       WHERE id = ?`,
      [newStatus, effectiveUserId || null, now, params.invitationId]
    );

    const invRow = await this.db.get<{
      id: string;
      group_id: string;
      group_title: string;
      group_image_url?: string;
      inviter_user_id: string;
      inviter_name?: string;
      invitee_email: string;
      invitee_user_id?: string;
      status: InvitationStatus;
      sync_status: SyncStatus;
      created_at: string;
      responded_at?: string;
    }>(`SELECT * FROM group_invitations WHERE id = ?`, [params.invitationId]);

    if (!invRow) throw new Error('Invitation not found');

    const invitation: GroupInvitation = {
      id: invRow.id,
      groupId: invRow.group_id,
      groupTitle: invRow.group_title,
      groupImageUrl: invRow.group_image_url,
      inviterUserId: invRow.inviter_user_id,
      inviterName: invRow.inviter_name,
      inviteeEmail: invRow.invitee_email,
      inviteeUserId: invRow.invitee_user_id,
      status: invRow.status,
      syncStatus: invRow.sync_status,
      createdAt: invRow.created_at,
      respondedAt: invRow.responded_at
    };

    let member: GroupMember | undefined;

    if (isAccept) {
      member = await this.addMember({
        groupId: invitation.groupId,
        userId: effectiveUserId,
        userEmail: invitation.inviteeEmail,
        displayName: params.displayName,
        status: 'accepted',
        role: 'member'
      });
    } else {
      await this.updateMemberStatus(invitation.groupId, invitation.inviteeEmail, 'declined');
      member = (await this.getMember(invitation.groupId, invitation.inviteeEmail)) || undefined;
    }

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'UPDATE',
        entityType: 'group_invitation',
        entityId: invitation.id,
        payload: { ...invitation }
      });
    }

    dataEventHub.emit('groups:changed', { groupId: invitation.groupId });

    return Object.assign(invitation, { member, invitation });
  }
}
