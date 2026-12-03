/**
 * KhataCircle — Create Group Screen
 * Screen 12 specification: Group name, category selector, and member invitation
 * restricted to pre-connected trusted friends as required by Phase 4/5 rules.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Switch,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useApp } from '../context/AppContext';
import { GroupCategory } from '../types/index';
import { theme } from '../utils/theme';
import { OfflineBanner } from '../components/OfflineBanner';
import { TagInput } from '../components/TagInput';
import { commitAllTagText } from '../utils/tagParser';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'CreateGroup'>;

const CATEGORIES: Array<{ key: GroupCategory; label: string; icon: string }> = [
  { key: 'flatmates', label: 'Flatmates', icon: '🏡' },
  { key: 'trip', label: 'Trip', icon: '✈️' },
  { key: 'food', label: 'Food', icon: '🍕' },
  { key: 'office', label: 'Office', icon: '💼' },
  { key: 'family', label: 'Family', icon: '👨‍👩‍👦' },
  { key: 'other', label: 'Other', icon: '✨' },
];

export const CreateGroupScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { app, profile, isDarkMode, colors } = useApp();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [cycleBudgetStr, setCycleBudgetStr] = useState('');
  const [category, setCategory] = useState<GroupCategory>('flatmates');
  const [openJoin, setOpenJoin] = useState(false);
  const [memberNames, setMemberNames] = useState<string[]>([]);
  const [memberInput, setMemberInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleCreateGroup = async () => {
    if (!app || !profile) return;
    if (!title.trim()) {
      Alert.alert('Required', 'Please enter a name for your Circle.');
      return;
    }

    const { nextTags: finalMembers } = commitAllTagText(memberInput, memberNames);

    setIsLoading(true);
    try {
      const { group } = await app.groupRepo.createGroup({
        title: title.trim(),
        category,
        description: description.trim() || undefined,
        creatorProfileId: profile.id,
        creatorEmail: profile.googleEmail || `${profile.id}@offline.khatacircle.local`,
        creatorDisplayName: profile.displayName,
        openJoinEnabled: openJoin,
        cycleBudget: parseFloat(cycleBudgetStr) || undefined,
      });

      // Add custom named members if any
      for (const mName of finalMembers) {
        const cleanName = mName.trim();
        const safeSlug = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '_');
        const internalEmail = `${safeSlug}_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}@circle.local`;
        await app.groupRepo.addMember({
          groupId: group.id,
          userEmail: internalEmail,
          displayName: cleanName,
          status: 'accepted',
          role: 'member',
        });
      }

      // Always navigate directly into the newly created Group Workspace
      navigation.replace('GroupWorkspace', { groupId: group.id });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to create group';
      Alert.alert('Error', message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.canvas }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <OfflineBanner />

      <Text style={[styles.header, { color: colors.inkPrimary, fontFamily: theme.typography.fonts.headingBold }]}>
        Create New Circle
      </Text>
      <Text style={[styles.subHeader, { color: colors.inkSecondary }]}>
        Create your Circle instantly. You can invite friends and flatmates using a secure Join Code or QR code.
      </Text>

      {/* Group Title */}
      <View style={styles.inputGroup}>
        <Text style={[styles.label, { color: colors.inkSecondary }]}>Circle Name *</Text>
        <TextInput
          style={[
            styles.input,
            {
              backgroundColor: colors.surface1,
              borderColor: colors.borderSubtle,
              color: colors.inkPrimary,
            },
          ]}
          placeholder="e.g. Flat 402 - Windmere, Goa Roadtrip"
          placeholderTextColor={colors.inkTertiary}
          value={title}
          onChangeText={setTitle}
        />
      </View>

      {/* Category Selector */}
      <View style={styles.inputGroup}>
        <Text style={[styles.label, { color: colors.inkSecondary }]}>Category</Text>
        <View style={styles.categoryGrid}>
          {CATEGORIES.map((cat) => (
            <TouchableOpacity
              key={cat.key}
              style={[
                styles.categoryCard,
                { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
                category === cat.key && { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary },
              ]}
              onPress={() => setCategory(cat.key)}
            >
              <Text style={styles.categoryIcon}>{cat.icon}</Text>
              <Text
                style={[
                  styles.categoryLabel,
                  { color: colors.inkSecondary },
                  category === cat.key && { color: colors.brandPrimary, fontWeight: '700' },
                ]}
              >
                {cat.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Description */}
      <View style={styles.inputGroup}>
        <Text style={[styles.label, { color: colors.inkSecondary }]}>Description (Optional)</Text>
        <TextInput
          style={[
            styles.input,
            styles.textArea,
            {
              backgroundColor: colors.surface1,
              borderColor: colors.borderSubtle,
              color: colors.inkPrimary,
            },
          ]}
          placeholder="Add quick notes or guidelines for members..."
          placeholderTextColor={colors.inkTertiary}
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={2}
        />
      </View>

      {/* Members for Personal Record */}
      <View style={styles.inputGroup}>
        <Text style={[styles.label, { color: colors.inkSecondary }]}>Circle Members (Write Names on Your Own)</Text>
        <Text style={[styles.inputHelp, { color: colors.inkTertiary }]}>
          Type a name and press Enter or comma (,) to pop in a member pill. Press × or Backspace on an empty field to remove.
        </Text>
        <TagInput
          tags={memberNames}
          onChangeTags={setMemberNames}
          inputValue={memberInput}
          onChangeInput={setMemberInput}
          placeholder="e.g. Rahul, Priya, Amit..."
          isDarkMode={isDarkMode}
        />
      </View>

      {/* Optional Cycle Budget Target */}
      <View style={styles.inputGroup}>
        <Text style={[styles.label, { color: colors.inkPrimary }]}>Cycle Budget Target (Optional)</Text>
        <TextInput
          style={[
            styles.input,
            { backgroundColor: colors.surface1, borderColor: colors.borderSubtle, color: colors.inkPrimary },
          ]}
          placeholder="e.g. 25000 (shows progress bar on dashboard)"
          placeholderTextColor={colors.inkTertiary}
          keyboardType="numeric"
          value={cycleBudgetStr}
          onChangeText={(val) => setCycleBudgetStr(val.replace(/[^0-9.]/g, ''))}
        />
      </View>

      {/* Open Join Option */}
      <View style={[styles.settingCard, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}>
        <View style={styles.switchRow}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={[styles.switchTitle, { color: colors.inkPrimary }]}>Open Join Mode</Text>
            <Text style={[styles.switchSubtitle, { color: colors.inkSecondary }]}>
              Allow members with code to join automatically without waiting for your approval
            </Text>
          </View>
          <Switch
            value={openJoin}
            onValueChange={setOpenJoin}
            trackColor={{ false: colors.borderSubtle, true: colors.brandPrimary }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      {/* Submit Button */}
      <TouchableOpacity
        style={[
          styles.submitButton,
          { backgroundColor: colors.brandPrimary },
          (!title.trim() || isLoading) && { opacity: 0.5 },
        ]}
        disabled={!title.trim() || isLoading}
        onPress={handleCreateGroup}
        activeOpacity={0.8}
      >
        {isLoading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.submitButtonText}>Create Circle & Get Join Code</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.light.canvas,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  header: {
    fontSize: 22,
    fontWeight: '700',
    color: theme.colors.light.inkPrimary,
    marginBottom: 4,
  },
  subHeader: {
    fontSize: 13,
    color: theme.colors.light.inkSecondary,
    lineHeight: 18,
    marginBottom: 20,
  },
  inputGroup: {
    marginBottom: 18,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.light.inkPrimary,
    marginBottom: 8,
  },
  input: {
    backgroundColor: theme.colors.light.surface1,
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
    borderRadius: theme.radius.md,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 15,
    color: theme.colors.light.inkPrimary,
  },
  textArea: {
    height: 72,
    paddingTop: 10,
    textAlignVertical: 'top',
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryCard: {
    width: '31%',
    backgroundColor: theme.colors.light.surface1,
    borderRadius: theme.radius.md,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
  },
  categoryCardSelected: {
    borderColor: theme.colors.light.brandPrimary,
    backgroundColor: theme.colors.light.brandTint,
  },
  categoryIcon: {
    fontSize: 22,
    marginBottom: 4,
  },
  categoryLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.light.inkSecondary,
  },
  categoryLabelSelected: {
    color: theme.colors.light.brandPrimary,
  },
  membersHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  linkText: {
    fontSize: 13,
    color: theme.colors.light.brandPrimary,
    fontWeight: '600',
  },
  emptyConnectionsBox: {
    backgroundColor: theme.colors.light.surface1,
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
    borderRadius: theme.radius.md,
    padding: 16,
    alignItems: 'center',
  },
  emptyConnectionsText: {
    fontSize: 13,
    color: theme.colors.light.inkSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 12,
  },
  connectNowBtn: {
    backgroundColor: theme.colors.light.surface2,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: theme.radius.sm,
  },
  connectNowBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.light.brandPrimary,
  },
  userList: {
    backgroundColor: theme.colors.light.surface1,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.light.borderSubtle,
    overflow: 'hidden',
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.light.surface2,
  },
  userRowSelected: {
    backgroundColor: theme.colors.light.brandTint,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: theme.colors.light.brandPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  checkboxText: {
    color: theme.colors.light.brandPrimary,
    fontSize: 14,
    fontWeight: 'bold',
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.light.inkPrimary,
  },
  userEmail: {
    fontSize: 12,
    color: theme.colors.light.inkSecondary,
  },
  settingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 20,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  switchTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  switchSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  // Member chips & inputs
  inputHelp: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 8,
    lineHeight: 16,
  },
  addMemberRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    marginBottom: 8,
  },
  addMemberBtn: {
    backgroundColor: '#3B82F6',
    height: 48,
    paddingHorizontal: 16,
    borderRadius: theme.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addMemberBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  memberChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  memberChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  memberChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1D4ED8',
    marginRight: 6,
  },
  memberChipRemove: {
    fontSize: 12,
    fontWeight: '800',
    color: '#EF4444',
  },
  submitButton: {
    height: theme.spacing.ctaHeight,
    backgroundColor: theme.colors.light.brandPrimary,
    borderRadius: theme.radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  submitButtonDisabled: {
    backgroundColor: theme.colors.light.borderStrong,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
