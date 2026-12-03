/**
 * KhataCircle — Circle Join Token & Request Engine
 * Replaces old account-based connection dependency with secure code & QR sharing:
 * 1. Owner generates rotatable, cryptographically secure Join Code (e.g. G7K4-X9P2)
 * 2. Token encodes in QR code and short alphanumeric format (excluding confusable chars)
 * 3. Peer scans/enters code -> sees metadata preview without private financial data
 * 4. Approval-required by default (with optional open-join toggle)
 * 5. Owner accepts request -> peer becomes active Circle member and syncs data
 */

import { DatabaseAdapter } from '../database/DatabaseAdapter';
import {
  GroupMember,
  CircleJoinToken,
  CircleJoinRequest,
} from '../types/index';
import { generateUUID, generateJoinCode } from '../utils/crypto';
import { dataEventHub } from '../core/DataEventHub';
import { SyncQueueRepository } from '../repositories/SyncQueueRepository';
import { getSupabaseClient } from './SupabaseClient';

export interface JoinCodeValidationResult {
  valid: boolean;
  circleId?: string;
  circleTitle?: string;
  creatorName?: string;
  memberCount: number;
  requiresApproval: boolean;
  openJoinEnabled: boolean;
  error?: string;
}

export class CircleJoinEngine {
  constructor(
    private db: DatabaseAdapter,
    private syncQueue?: SyncQueueRepository
  ) {}

  /**
   * Normalize join code for case-insensitive and hyphen-optional comparison
   */
  public normalizeCode(code: string): string {
    const raw = code.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (raw.length === 8) {
      return `${raw.substring(0, 4)}-${raw.substring(4, 8)}`;
    }
    return raw;
  }

  /**
   * Get currently active join token for a circle
   */
  async getActiveToken(circleId: string): Promise<CircleJoinToken | null> {
    const row = await this.db.get<{
      id: string;
      circle_id: string;
      token_code: string;
      created_by_profile_id: string;
      is_active: number;
      expires_at?: string;
      created_at: string;
      revoked_at?: string;
    }>(
      `SELECT * FROM circle_join_tokens WHERE circle_id = ? AND is_active = 1 ORDER BY created_at DESC LIMIT 1`,
      [circleId]
    );

    if (!row) return null;

    return {
      id: row.id,
      circleId: row.circle_id,
      tokenCode: row.token_code,
      joinCode: row.token_code,
      createdByProfileId: row.created_by_profile_id,
      isActive: row.is_active === 1,
      isRevoked: row.is_active === 0,
      expiresAt: row.expires_at,
      createdAt: row.created_at,
      revokedAt: row.revoked_at,
    };
  }

  /**
   * Generate a new secure Join Code for a Circle
   * Invalidates any previously active code for this Circle (rotation)
   */
  async generateJoinToken(circleId: string, creatorProfileId: string): Promise<CircleJoinToken> {
    const now = new Date().toISOString();

    // 1. Invalidate previous active tokens for this Circle
    await this.db.run(
      `UPDATE circle_join_tokens SET is_active = 0, revoked_at = ? WHERE circle_id = ? AND is_active = 1`,
      [now, circleId]
    );

    // 2. Generate cryptographically secure random token code (e.g. G7K4-X9P2)
    const tokenCode = generateJoinCode();
    const token: CircleJoinToken = {
      id: generateUUID(),
      circleId,
      tokenCode,
      joinCode: tokenCode,
      createdByProfileId: creatorProfileId,
      isActive: true,
      isRevoked: false,
      createdAt: now,
    };

    await this.db.run(
      `INSERT INTO circle_join_tokens (id, circle_id, token_code, created_by_profile_id, is_active, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`,
      [token.id, token.circleId, token.tokenCode, token.createdByProfileId, token.createdAt]
    );

    if (this.syncQueue) {
      await this.syncQueue.enqueue({
        operationType: 'CREATE',
        entityType: 'circle_join_token',
        entityId: token.id,
        payload: { ...token },
      });
    }

    dataEventHub.emit('circle_join_token_generated', { circleId, tokenCode });
    return token;
  }

  /**
   * Revoke an active join code immediately
   */
  async revokeJoinToken(circleId: string): Promise<void> {
    const now = new Date().toISOString();
    await this.db.run(
      `UPDATE circle_join_tokens SET is_active = 0, revoked_at = ? WHERE circle_id = ? AND is_active = 1`,
      [now, circleId]
    );

    dataEventHub.emit('circle_join_token_revoked', { circleId });
  }

  /**
   * Validate a join code entered manually or scanned via QR
   * Returns safe preview information without revealing private financial transactions
   */
  async validateJoinCode(code: string): Promise<JoinCodeValidationResult> {
    const normalized = this.normalizeCode(code);
    if (!normalized || normalized.length < 8) {
      return {
        valid: false,
        memberCount: 0,
        requiresApproval: true,
        openJoinEnabled: false,
        error: 'Please enter a valid 8-character Circle code.',
      };
    }

    // Lookup token locally first
    let tokenRow = await this.db.get<{
      id: string;
      circle_id: string;
      token_code: string;
      is_active: number;
    }>(
      `SELECT * FROM circle_join_tokens WHERE token_code = ? AND is_active = 1 LIMIT 1`,
      [normalized]
    );

    // Remote Supabase fallback for cross-device QR / code lookup
    if (!tokenRow) {
      const client = getSupabaseClient();
      if (client) {
        try {
          const { data: remoteToken } = await client
            .from('circle_join_tokens')
            .select('*')
            .eq('token_code', normalized)
            .eq('is_active', 1)
            .maybeSingle();

          if (remoteToken && remoteToken.circle_id) {
            const { data: remoteGroup } = await client
              .from('groups')
              .select('*')
              .eq('id', remoteToken.circle_id)
              .maybeSingle();

            if (remoteGroup) {
              await this.db.run(
                `INSERT OR IGNORE INTO groups (id, title, category, description, image_url, creator_profile_id, active_cycle_id, open_join_enabled, cycle_budget, is_deleted, version, sync_status, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?, ?)`,
                [
                  remoteGroup.id,
                  remoteGroup.title,
                  remoteGroup.category || 'other',
                  remoteGroup.description || null,
                  remoteGroup.image_url || null,
                  remoteGroup.creator_profile_id,
                  remoteGroup.active_cycle_id || null,
                  remoteGroup.open_join_enabled ? 1 : 0,
                  remoteGroup.cycle_budget ?? null,
                  remoteGroup.is_deleted ? 1 : 0,
                  remoteGroup.version || 1,
                  remoteGroup.created_at || new Date().toISOString(),
                  remoteGroup.updated_at || new Date().toISOString(),
                ]
              );

              await this.db.run(
                `INSERT OR IGNORE INTO circle_join_tokens (id, circle_id, token_code, created_by_profile_id, is_active, expires_at, created_at)
                 VALUES (?, ?, ?, ?, 1, ?, ?)`,
                [
                  remoteToken.id,
                  remoteToken.circle_id,
                  remoteToken.token_code,
                  remoteToken.created_by_profile_id,
                  remoteToken.expires_at || null,
                  remoteToken.created_at || new Date().toISOString(),
                ]
              );

              tokenRow = {
                id: remoteToken.id,
                circle_id: remoteToken.circle_id,
                token_code: remoteToken.token_code,
                is_active: 1,
              };
            }
          }
        } catch (err) {
          console.warn('Remote join code lookup failed:', err);
        }
      }
    }

    if (!tokenRow) {
      return {
        valid: false,
        memberCount: 0,
        requiresApproval: true,
        openJoinEnabled: false,
        error: 'Invalid, expired, or revoked Circle code. Please request a new code from the Circle owner.',
      };
    }

    // Lookup Circle
    const circle = await this.db.get<{
      id: string;
      title: string;
      creator_profile_id: string;
      open_join_enabled: number;
    }>(
      `SELECT id, title, creator_profile_id, open_join_enabled FROM groups WHERE id = ? LIMIT 1`,
      [tokenRow.circle_id]
    );

    if (!circle) {
      return {
        valid: false,
        memberCount: 0,
        requiresApproval: true,
        openJoinEnabled: false,
        error: 'Circle not found or no longer active.',
      };
    }

    // Lookup creator name
    const creator = await this.db.get<{ display_name: string }>(
      `SELECT display_name FROM local_profiles WHERE id = ? LIMIT 1`,
      [circle.creator_profile_id]
    );

    // Lookup active member count
    const membersRow = await this.db.get<{ count: number }>(
      `SELECT COUNT(*) as count FROM group_members WHERE group_id = ? AND status = 'accepted'`,
      [circle.id]
    );

    const memberCount = membersRow?.count || 1;
    const openJoinEnabled = circle.open_join_enabled === 1;

    return {
      valid: true,
      circleId: circle.id,
      circleTitle: circle.title,
      creatorName: creator?.display_name || 'Circle Owner',
      memberCount,
      openJoinEnabled,
      requiresApproval: !openJoinEnabled,
    };
  }

  /**
   * Request to join a Circle with a valid join code
   */
  async requestToJoin(
    circleId: string,
    user: { userId: string; displayName: string; shortId: string; userEmail?: string }
  ): Promise<{ status: 'accepted' | 'pending'; message: string; requestId?: string }> {
    const now = new Date().toISOString();

    // 1. Check if user is already an accepted member
    const existingMember = await this.db.get<GroupMember>(
      `SELECT * FROM group_members WHERE group_id = ? AND (user_id = ? OR profile_id = ?) LIMIT 1`,
      [circleId, user.userId, user.userId]
    );

    if (existingMember && existingMember.status === 'accepted') {
      return {
        status: 'accepted',
        message: 'You are already an active member of this Circle.',
      };
    }

    // 2. Check Circle Open-Join Mode
    const circle = await this.db.get<{ id: string; title: string; open_join_enabled: number }>(
      `SELECT id, title, open_join_enabled FROM groups WHERE id = ? LIMIT 1`,
      [circleId]
    );

    const isOpenJoin = circle?.open_join_enabled === 1;

    if (isOpenJoin) {
      // Direct membership without approval
      if (existingMember) {
        await this.db.run(
          `UPDATE group_members SET status = 'accepted', role = 'member', joined_at = ?, updated_at = ? WHERE id = ?`,
          [now, now, existingMember.id]
        );
      } else {
        const newMemberId = generateUUID();
        const emailVal = user.userEmail || `${user.shortId}@local.khata`;
        await this.db.run(
          `INSERT INTO group_members (id, group_id, profile_id, user_id, user_email, display_name, status, role, invited_at, joined_at, sync_status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'accepted', 'member', ?, ?, 'pending', ?, ?)`,
          [
            newMemberId,
            circleId,
            user.userId,
            user.userId,
            emailVal,
            user.displayName,
            now,
            now,
            now,
            now,
          ]
        );

        const client = getSupabaseClient();
        if (client) {
          void client.from('group_members').upsert(
            {
              id: newMemberId,
              group_id: circleId,
              profile_id: user.userId,
              user_id: user.userId,
              user_email: emailVal,
              display_name: user.displayName,
              status: 'accepted',
              role: 'member',
              invited_at: now,
              joined_at: now,
              sync_status: 'synced',
              created_at: now,
              updated_at: now,
            },
            { onConflict: 'id' }
          );
        }
      }

      dataEventHub.emit('circle_members_updated', { groupId: circleId });
      dataEventHub.emit('group_updated', { groupId: circleId });

      return {
        status: 'accepted',
        message: `Welcome! You have joined "${circle?.title || 'Circle'}" successfully.`,
      };
    }

    // 3. Approval-Required Flow: create or update join request
    const existingRequest = await this.db.get<{ id: string; status: string }>(
      `SELECT id, status FROM circle_join_requests WHERE circle_id = ? AND requester_user_id = ? LIMIT 1`,
      [circleId, user.userId]
    );

    let requestId = existingRequest?.id;

    if (existingRequest) {
      await this.db.run(
        `UPDATE circle_join_requests SET status = 'pending', requester_name = ?, requester_short_id = ?, created_at = ? WHERE id = ?`,
        [user.displayName, user.shortId, now, existingRequest.id]
      );
    } else {
      requestId = generateUUID();
      await this.db.run(
        `INSERT INTO circle_join_requests (id, circle_id, requester_user_id, requester_name, requester_short_id, status, sync_status, created_at)
         VALUES (?, ?, ?, ?, ?, 'pending', 'pending', ?)`,
        [requestId, circleId, user.userId, user.displayName, user.shortId, now]
      );
    }

    const client = getSupabaseClient();
    if (client && requestId) {
      void client.from('circle_join_requests').upsert(
        {
          id: requestId,
          circle_id: circleId,
          requester_user_id: user.userId,
          requester_name: user.displayName,
          requester_short_id: user.shortId,
          status: 'pending',
          sync_status: 'synced',
          created_at: now,
          updated_at: now,
        },
        { onConflict: 'id' }
      );
    }

    dataEventHub.emit('join_request_created', { circleId, requesterUserId: user.userId });

    return {
      status: 'pending',
      requestId,
      message: 'Join request sent to Circle owner. You will gain access once approved.',
    };
  }

  /**
   * Get pending join requests for a Circle (for owner/admin review)
   */
  async getJoinRequests(circleId: string, status = 'pending'): Promise<CircleJoinRequest[]> {
    const rows = await this.db.all<{
      id: string;
      circle_id: string;
      requester_user_id: string;
      requester_name: string;
      requester_short_id: string;
      status: 'pending' | 'accepted' | 'rejected';
      sync_status: string;
      created_at: string;
      responded_at?: string;
    }>(
      `SELECT * FROM circle_join_requests WHERE circle_id = ? AND status = ? ORDER BY created_at DESC`,
      [circleId, status]
    );

    return rows.map((r) => ({
      id: r.id,
      circleId: r.circle_id,
      requesterUserId: r.requester_user_id,
      requesterName: r.requester_name,
      applicantDisplayName: r.requester_name,
      requesterShortId: r.requester_short_id,
      applicantShortId: r.requester_short_id,
      status: r.status,
      createdAt: r.created_at,
      respondedAt: r.responded_at,
    }));
  }

  /**
   * Circle owner accepts or rejects a join request
   */
  async respondToJoinRequest(
    requestId: string,
    action: 'accept' | 'reject'
  ): Promise<{ success: boolean; member?: GroupMember }> {
    const now = new Date().toISOString();

    const request = await this.db.get<{
      id: string;
      circle_id: string;
      requester_user_id: string;
      requester_name: string;
      requester_short_id: string;
    }>(`SELECT * FROM circle_join_requests WHERE id = ? LIMIT 1`, [requestId]);

    if (!request) {
      throw new Error('Join request not found');
    }

    const newStatus = action === 'accept' ? 'accepted' : 'rejected';
    await this.db.run(
      `UPDATE circle_join_requests SET status = ?, responded_at = ? WHERE id = ?`,
      [newStatus, now, requestId]
    );

    let member: GroupMember | undefined;

    if (action === 'accept') {
      // Check if membership record exists
      const existingMember = await this.db.get<GroupMember>(
        `SELECT * FROM group_members WHERE group_id = ? AND (user_id = ? OR profile_id = ?) LIMIT 1`,
        [request.circle_id, request.requester_user_id, request.requester_user_id]
      );

      if (existingMember) {
        await this.db.run(
          `UPDATE group_members SET status = 'accepted', role = 'member', joined_at = ?, updated_at = ? WHERE id = ?`,
          [now, now, existingMember.id]
        );
        member = { ...existingMember, status: 'accepted', role: 'member', joinedAt: now };
      } else {
        const memberId = generateUUID();
        member = {
          id: memberId,
          groupId: request.circle_id,
          userId: request.requester_user_id,
          profileId: request.requester_user_id,
          userEmail: `${request.requester_short_id}@local.khata`,
          displayName: request.requester_name,
          status: 'accepted',
          role: 'member',
          invitedAt: now,
          joinedAt: now,
          syncStatus: 'pending',
          createdAt: now,
          updatedAt: now,
        };

        await this.db.run(
          `INSERT INTO group_members (id, group_id, profile_id, user_id, user_email, display_name, status, role, invited_at, joined_at, sync_status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'accepted', 'member', ?, ?, 'pending', ?, ?)`,
          [
            member.id,
            member.groupId,
            member.profileId,
            member.userId,
            member.userEmail,
            member.displayName,
            now,
            now,
            now,
            now,
          ]
        );
      }

      dataEventHub.emit('circle_members_updated', { groupId: request.circle_id });
      dataEventHub.emit('group_updated', { groupId: request.circle_id });
    }

    dataEventHub.emit('join_request_responded', {
      circleId: request.circle_id,
      requestId,
      action,
    });

    return { success: true, member };
  }

  /**
   * Toggle Open-Join mode on a Circle
   */
  async setOpenJoinMode(circleId: string, enabled: boolean): Promise<void> {
    const now = new Date().toISOString();
    await this.db.run(
      `UPDATE groups SET open_join_enabled = ?, updated_at = ? WHERE id = ?`,
      [enabled ? 1 : 0, now, circleId]
    );

    dataEventHub.emit('group_updated', { groupId: circleId });
  }
}
