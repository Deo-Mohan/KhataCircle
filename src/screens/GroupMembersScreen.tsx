/**
 * KhataCircle — Group Members List Screen
 * Screen 16 specification: Member roster, roles (Creator, Admin, Member),
 * Live badge for members who joined via QR or join code,
 * and dedicated Custom Members (Personal Record) banner with Custom badge
 * for members added manually with comma-separated support.
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Modal,
} from 'react-native';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { GroupMember } from '../types/index';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';

type RouteProps = RouteProp<RootStackParamList, 'GroupMembers'>;
type NavProp = NativeStackNavigationProp<RootStackParamList, 'GroupMembers'>;

export const GroupMembersScreen: React.FC = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProp>();
  const { groupId } = route.params;
  const { app } = useApp();

  const [members, setMembers] = useState<GroupMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [customInput, setCustomInput] = useState('');
  const [isAdding, setIsAdding] = useState(false);

  // Edit custom member name modal state
  const [editingMember, setEditingMember] = useState<GroupMember | null>(null);
  const [editNameInput, setEditNameInput] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);

  const loadMembers = useCallback(async () => {
    if (!app) return;
    try {
      const list = await app.groupRepo.getMembers(groupId);
      setMembers(list);
    } catch (err) {
      console.warn('Failed to load group members:', err);
    } finally {
      setIsLoading(false);
    }
  }, [app, groupId]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  const handleAddCustomMembers = async () => {
    const trimmed = customInput.trim();
    if (!trimmed || !app) return;

    const names = trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (names.length === 0) return;

    setIsAdding(true);
    try {
      for (const name of names) {
        const safeSlug = name.toLowerCase().replace(/[^a-z0-9]/g, '_');
        const internalEmail = `${safeSlug}_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}@circle.local`;
        await app.groupRepo.addMember({
          groupId,
          userEmail: internalEmail,
          displayName: name,
          status: 'accepted',
          role: 'member',
        });
      }
      setCustomInput('');
      const count = names.length;
      Alert.alert(
        count > 1 ? 'Members Added' : 'Member Added',
        count > 1
          ? `${count} custom members added (${names.join(', ')}).`
          : `"${names[0]}" added as a custom member.`
      );
      await loadMembers();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to add members';
      Alert.alert('Error', msg);
    } finally {
      setIsAdding(false);
    }
  };

  const handleOpenEditMember = (member: GroupMember) => {
    setEditingMember(member);
    setEditNameInput(member.displayName || member.userEmail || '');
  };

  const handleSaveMemberName = async () => {
    if (!editingMember || !app) return;
    const trimmed = editNameInput.trim();
    if (!trimmed) {
      Alert.alert('Required', 'Please enter a valid member name.');
      return;
    }

    setIsSavingName(true);
    try {
      const identifier = editingMember.userId || editingMember.profileId || editingMember.userEmail || editingMember.id;
      await app.groupRepo.updateMemberDisplayName(groupId, identifier, trimmed);
      setEditingMember(null);
      setEditNameInput('');
      await loadMembers();
      Alert.alert('Updated', `Member name updated to "${trimmed}".`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update member name';
      Alert.alert('Error', msg);
    } finally {
      setIsSavingName(false);
    }
  };

  const isCustomMember = (m: GroupMember) => {
    if (m.role === 'owner') return false;
    return m.userEmail.endsWith('@circle.local') || (!m.userId && m.userEmail.includes('@offline'));
  };

  const liveMembers = useMemo(() => {
    return members.filter((m) => !isCustomMember(m));
  }, [members]);

  const customMembers = useMemo(() => {
    return members.filter((m) => isCustomMember(m));
  }, [members]);

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.colors.light.brandPrimary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <OfflineBanner />

      {/* Top Header Card */}
      <View style={styles.headerCard}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Circle Members</Text>
            <Text style={styles.subtitle}>
              Total {members.length} member{members.length === 1 ? '' : 's'} in this Circle
            </Text>
          </View>
          <TouchableOpacity
            style={styles.qrShareBtn}
            onPress={() => navigation.navigate('CircleAddPeople', { groupId })}
            activeOpacity={0.8}
          >
            <Text style={styles.qrShareBtnText}>📱 QR / Code</Text>
          </TouchableOpacity>
        </View>

        {/* Quick Comma-Separated Custom Add Input */}
        <View style={styles.quickAddContainer}>
          <Text style={styles.quickAddLabel}>Add Custom Member(s)</Text>
          <View style={styles.inputRow}>
            <TextInput
              style={styles.textInput}
              placeholder="e.g. Rahul, Priya, Amit (comma separated)"
              placeholderTextColor="#94A3B8"
              value={customInput}
              onChangeText={setCustomInput}
              onSubmitEditing={handleAddCustomMembers}
              returnKeyType="done"
            />
            <TouchableOpacity
              style={[styles.addBtn, !customInput.trim() && styles.addBtnDisabled]}
              disabled={!customInput.trim() || isAdding}
              onPress={handleAddCustomMembers}
              activeOpacity={0.7}
            >
              {isAdding ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.addBtnText}>+ Add</Text>
              )}
            </TouchableOpacity>
          </View>
          <Text style={styles.quickAddHelp}>
            Type comma-separated names to quickly add multiple members for personal expense tracking.
          </Text>
        </View>
      </View>

      {/* SECTION 1: Connected / Live Members */}
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>
          Connected Members ({liveMembers.length})
        </Text>
        <Text style={styles.sectionBadge}>SYNCHRONIZED</Text>
      </View>

      {liveMembers.map((item, idx) => {
        const isOwner = item.role === 'owner';
        return (
          <View key={item.id ? `live_${item.id}` : `live_idx_${idx}`} style={styles.memberCard}>
            <View style={[styles.avatar, isOwner && styles.avatarOwner]}>
              <Text style={[styles.avatarText, isOwner && styles.avatarTextOwner]}>
                {(item.displayName || item.userEmail).charAt(0).toUpperCase()}
              </Text>
            </View>

            <View style={styles.infoCol}>
              <View style={styles.nameRow}>
                <Text style={styles.name}>{item.displayName || item.userEmail}</Text>
                {isOwner ? (
                  <View style={styles.ownerBadge}>
                    <Text style={styles.ownerBadgeText}>👑 Owner</Text>
                  </View>
                ) : (
                  <View style={styles.liveBadge}>
                    <Text style={styles.liveBadgeDot}>●</Text>
                    <Text style={styles.liveBadgeText}>LIVE</Text>
                  </View>
                )}
              </View>
              <Text style={styles.email} numberOfLines={1}>
                {isOwner
                  ? 'Circle Creator & Host'
                  : 'Joined via Join Code / QR • Real-time Sync'}
              </Text>
            </View>

            <View style={styles.statusPill}>
              <Text style={styles.statusText}>{item.status}</Text>
            </View>
          </View>
        );
      })}

      {/* SECTION 2: Custom Members (Personal Record) Banner */}
      <View style={styles.customSectionWrapper}>
        <View style={styles.customBanner}>
          <View style={styles.customBannerHeader}>
            <Text style={styles.customBannerIcon}>👥</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.customBannerTitle}>
                Custom Members (Personal Record)
              </Text>
              <Text style={styles.customBannerSubtitle}>
                Members added manually by you for offline expense tracking & splitting.
              </Text>
            </View>
          </View>
        </View>

        {customMembers.length === 0 ? (
          <View style={styles.emptyCustomBox}>
            <Text style={styles.emptyCustomText}>
              No custom members added yet. Type names above to add friends for personal tracking.
            </Text>
          </View>
        ) : (
          customMembers.map((item, idx) => (
            <View key={item.id ? `custom_${item.id}` : `custom_idx_${idx}`} style={[styles.memberCard, styles.customMemberCard]}>
              <View style={[styles.avatar, styles.avatarCustom]}>
                <Text style={[styles.avatarText, styles.avatarTextCustom]}>
                  {(item.displayName || item.userEmail).charAt(0).toUpperCase()}
                </Text>
              </View>

              <View style={styles.infoCol}>
                <View style={styles.nameRow}>
                  <Text style={styles.name}>{item.displayName || item.userEmail}</Text>
                  <View style={styles.customBadge}>
                    <Text style={styles.customBadgeText}>Custom</Text>
                  </View>
                </View>
                <Text style={styles.customEmailDesc} numberOfLines={1}>
                  Personal Record • Offline Member
                </Text>
              </View>

              <View style={styles.customActionCol}>
                <TouchableOpacity
                  style={styles.editMemberBtn}
                  onPress={() => handleOpenEditMember(item)}
                  activeOpacity={0.7}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.editMemberBtnText}>✏️ Edit</Text>
                </TouchableOpacity>
                <View style={styles.customStatusPill}>
                  <Text style={styles.customStatusText}>Personal</Text>
                </View>
              </View>
            </View>
          ))
        )}
      </View>

      {/* Edit Custom Member Name Modal */}
      <Modal
        visible={Boolean(editingMember)}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setEditingMember(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Member Name</Text>
              <Text style={styles.modalSubtitle}>
                Update the display name of this personal record member.
              </Text>
            </View>

            <View style={styles.modalInputGroup}>
              <Text style={styles.modalInputLabel}>MEMBER NAME</Text>
              <TextInput
                style={styles.modalTextInput}
                placeholder="Enter member name"
                placeholderTextColor="#94A3B8"
                value={editNameInput}
                onChangeText={setEditNameInput}
                autoFocus={true}
                returnKeyType="done"
                onSubmitEditing={handleSaveMemberName}
              />
            </View>

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setEditingMember(null)}
                disabled={isSavingName}
                activeOpacity={0.7}
              >
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modalSaveBtn,
                  (!editNameInput.trim() || isSavingName) && styles.modalSaveBtnDisabled,
                ]}
                onPress={handleSaveMemberName}
                disabled={!editNameInput.trim() || isSavingName}
                activeOpacity={0.7}
              >
                {isSavingName ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalSaveBtnText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  headerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
  },
  qrShareBtn: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  qrShareBtnText: {
    color: '#4F46E5',
    fontWeight: '700',
    fontSize: 13,
  },
  quickAddContainer: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 14,
  },
  quickAddLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 8,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  textInput: {
    flex: 1,
    height: 44,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    color: '#0F172A',
  },
  addBtn: {
    backgroundColor: '#4F46E5',
    paddingHorizontal: 16,
    height: 44,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addBtnDisabled: {
    backgroundColor: '#94A3B8',
  },
  addBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  quickAddHelp: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 6,
    lineHeight: 15,
  },

  // Section Headers
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1E293B',
    letterSpacing: 0.3,
  },
  sectionBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },

  // Member Cards
  memberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  avatarOwner: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#2563EB',
  },
  avatarTextOwner: {
    color: '#D97706',
  },
  avatarCustom: {
    backgroundColor: '#F1F5F9',
    borderColor: '#CBD5E1',
  },
  avatarTextCustom: {
    color: '#475569',
  },
  infoCol: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  name: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  ownerBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  ownerBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B45309',
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    gap: 4,
  },
  liveBadgeDot: {
    fontSize: 10,
    color: '#059669',
  },
  liveBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.5,
  },
  customBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  customBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#475569',
  },
  email: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 3,
  },
  customEmailDesc: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 3,
  },
  statusPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
    textTransform: 'capitalize',
  },
  customStatusPill: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  customStatusText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },

  // Custom Members Banner & Wrapper
  customSectionWrapper: {
    marginTop: 20,
  },
  customBanner: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  customBannerHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  customBannerIcon: {
    fontSize: 22,
    marginTop: 2,
  },
  customBannerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1E293B',
  },
  customBannerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  customMemberCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
  },
  emptyCustomBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyCustomText: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
  },
  customActionCol: {
    alignItems: 'flex-end',
    gap: 6,
  },
  editMemberBtn: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  editMemberBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4F46E5',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 6,
  },
  modalHeader: {
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalSubtitle: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 4,
    lineHeight: 18,
  },
  modalInputGroup: {
    marginBottom: 18,
  },
  modalInputLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  modalTextInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 15,
    color: '#0F172A',
    fontWeight: '600',
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modalCancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  modalSaveBtn: {
    flex: 1.5,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSaveBtnDisabled: {
    backgroundColor: '#94A3B8',
  },
  modalSaveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
