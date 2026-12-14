/**
 * KhataCircle — Shopping List Screen
 * Offline-first shopping checklist:
 * - Add items via '+' button (Name required, Quantity defaults to 1, Price optional)
 * - Check off bought items (crossed-out & faded)
 * - Trash icon + Confirm Delete modal for single, multi-select, or full list deletion
 * - Long-press or 3-dot menu for Multi-Select ("Select All", "Delete Selected") & "Uncheck All"
 */

import React, { useState, useEffect, useCallback, useLayoutEffect, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Modal,
  Alert,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { generateUUID } from '../utils/crypto';
import { formatCurrency } from '../utils/money';
import { triggerLightHaptic, triggerSuccessHaptic } from '../utils/haptics';
import { BlurredModalBackdrop } from '../components/BlurredModalBackdrop';
import { TrashActionIcon } from '../components/svg/LedgerIcons';
import { PastelBackdrop } from '../components/PastelBackdrop';

export interface ShoppingListItem {
  id: string;
  name: string;
  quantity: number;
  price?: number | null;
  isChecked: boolean;
  createdAt: string;
  updatedAt: string;
}

type DeleteConfirmTarget =
  | { mode: 'single'; item: ShoppingListItem }
  | { mode: 'selected' }
  | { mode: 'all' }
  | null;

export const ShoppingListScreen: React.FC = () => {
  const navigation = useNavigation();
  const { app, colors, isDarkMode, hapticsEnabled, themeMode, t } = useApp();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 12 : 8);

  const [items, setItems] = useState<ShoppingListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Add / Edit modal state
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<ShoppingListItem | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [qtyInput, setQtyInput] = useState('');
  const [priceInput, setPriceInput] = useState('');

  // 3-dot overflow menu state
  const [showMenu, setShowMenu] = useState(false);

  // Multi-select state
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Confirm delete dialog state
  const [deleteTarget, setDeleteTarget] = useState<DeleteConfirmTarget>(null);

  const loadItems = useCallback(async () => {
    if (!app) return;
    try {
      const rows = await app.db.all<{
        id: string;
        name: string;
        quantity: number;
        price: number | null;
        is_checked: number;
        created_at: string;
        updated_at: string;
      }>(
        `SELECT * FROM shopping_list_items ORDER BY is_checked ASC, created_at DESC`
      );
      setItems(
        rows.map((r) => ({
          id: r.id,
          name: r.name,
          quantity: typeof r.quantity === 'number' && r.quantity > 0 ? r.quantity : 1,
          price: r.price !== null && r.price !== undefined ? Number(r.price) : null,
          isChecked: r.is_checked === 1,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }))
      );
    } catch (err) {
      console.warn('[ShoppingList] Failed to load items:', err);
    } finally {
      setIsLoading(false);
    }
  }, [app]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const checkedCount = useMemo(
    () => items.filter((item) => item.isChecked).length,
    [items]
  );

  const remainingCount = items.length - checkedCount;

  const { totalEstimated, remainingEstimated } = useMemo(() => {
    let total = 0;
    let remaining = 0;
    for (const item of items) {
      if (item.price !== null && item.price !== undefined && item.price > 0) {
        const lineTotal = item.price * item.quantity;
        total += lineTotal;
        if (!item.isChecked) {
          remaining += lineTotal;
        }
      }
    }
    return { totalEstimated: total, remainingEstimated: remaining };
  }, [items]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity
          onPress={() => {
            triggerLightHaptic(hapticsEnabled);
            setShowMenu(true);
          }}
          style={styles.headerMenuBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          activeOpacity={0.7}
        >
          <Text style={[styles.headerMenuDots, { color: colors.inkPrimary }]}>⋮</Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation, colors.inkPrimary, hapticsEnabled]);

  const exitSelectionMode = () => {
    setIsSelectionMode(false);
    setSelectedIds(new Set());
  };

  const toggleSelectId = (id: string) => {
    triggerLightHaptic(hapticsEnabled);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAllToggle = () => {
    triggerLightHaptic(hapticsEnabled);
    if (selectedIds.size === items.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.map((i) => i.id)));
    }
  };

  const enterSelectionMode = (initialId?: string) => {
    triggerLightHaptic(hapticsEnabled);
    setShowMenu(false);
    setIsSelectionMode(true);
    setSelectedIds(initialId ? new Set([initialId]) : new Set());
  };

  const openAddModal = () => {
    triggerLightHaptic(hapticsEnabled);
    setEditingItem(null);
    setNameInput('');
    setQtyInput('');
    setPriceInput('');
    setShowItemModal(true);
  };

  const openEditModal = (item: ShoppingListItem) => {
    if (isSelectionMode) {
      toggleSelectId(item.id);
      return;
    }
    triggerLightHaptic(hapticsEnabled);
    setEditingItem(item);
    setNameInput(item.name);
    setQtyInput(item.quantity === 1 ? '' : String(item.quantity));
    setPriceInput(item.price !== null && item.price !== undefined ? String(item.price) : '');
    setShowItemModal(true);
  };

  const handleSaveItem = async () => {
    if (!app) return;
    const trimmedName = nameInput.trim();
    if (!trimmedName) {
      Alert.alert('Item Name Required', 'Please enter an item name.');
      return;
    }

    const parsedQty = parseFloat(qtyInput.trim());
    const finalQty = !isNaN(parsedQty) && parsedQty > 0 ? parsedQty : 1;

    const trimmedPrice = priceInput.trim();
    let finalPrice: number | null = null;
    if (trimmedPrice.length > 0) {
      const parsedPrice = parseFloat(trimmedPrice);
      if (isNaN(parsedPrice) || parsedPrice < 0) {
        Alert.alert('Invalid Price', 'Please enter a valid price or leave it blank.');
        return;
      }
      finalPrice = parsedPrice;
    }

    const now = new Date().toISOString();
    try {
      if (editingItem) {
        await app.db.run(
          `UPDATE shopping_list_items SET name = ?, quantity = ?, price = ?, updated_at = ? WHERE id = ?`,
          [trimmedName, finalQty, finalPrice, now, editingItem.id]
        );
      } else {
        await app.db.run(
          `INSERT INTO shopping_list_items (id, name, quantity, price, is_checked, created_at, updated_at)
           VALUES (?, ?, ?, ?, 0, ?, ?)`,
          [generateUUID(), trimmedName, finalQty, finalPrice, now, now]
        );
      }
      triggerSuccessHaptic(hapticsEnabled);
      setShowItemModal(false);
      await loadItems();
    } catch (err) {
      console.warn('[ShoppingList] Failed to save item:', err);
      Alert.alert('Error', 'Could not save shopping item.');
    }
  };

  const handleToggleItem = async (item: ShoppingListItem) => {
    if (isSelectionMode) {
      toggleSelectId(item.id);
      return;
    }
    if (!app) return;
    triggerLightHaptic(hapticsEnabled);
    const nextChecked = !item.isChecked;
    const now = new Date().toISOString();
    try {
      await app.db.run(
        `UPDATE shopping_list_items SET is_checked = ?, updated_at = ? WHERE id = ?`,
        [nextChecked ? 1 : 0, now, item.id]
      );
      await loadItems();
    } catch (err) {
      console.warn('[ShoppingList] Failed to toggle item:', err);
    }
  };

  const executeConfirmedDelete = async () => {
    if (!app || !deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      if (target.mode === 'single') {
        await app.db.run(`DELETE FROM shopping_list_items WHERE id = ?`, [target.item.id]);
      } else if (target.mode === 'selected') {
        const ids = Array.from(selectedIds);
        if (ids.length > 0) {
          const placeholders = ids.map(() => '?').join(',');
          await app.db.run(
            `DELETE FROM shopping_list_items WHERE id IN (${placeholders})`,
            ids
          );
        }
        exitSelectionMode();
      } else if (target.mode === 'all') {
        await app.db.run(`DELETE FROM shopping_list_items`);
        exitSelectionMode();
      }
      triggerSuccessHaptic(hapticsEnabled);
      await loadItems();
    } catch (err) {
      console.warn('[ShoppingList] Delete failed:', err);
    }
  };

  const handleUncheckAll = async () => {
    if (!app || checkedCount === 0) return;
    setShowMenu(false);
    triggerSuccessHaptic(hapticsEnabled);
    const now = new Date().toISOString();
    try {
      await app.db.run(
        `UPDATE shopping_list_items SET is_checked = 0, updated_at = ? WHERE is_checked = 1`,
        [now]
      );
      await loadItems();
    } catch (err) {
      console.warn('[ShoppingList] Failed to uncheck all:', err);
    }
  };

  const handleClearChecked = async () => {
    if (!app || checkedCount === 0) return;
    setShowMenu(false);
    try {
      await app.db.run(`DELETE FROM shopping_list_items WHERE is_checked = 1`);
      triggerSuccessHaptic(hapticsEnabled);
      await loadItems();
    } catch (err) {
      console.warn('[ShoppingList] Failed to clear checked items:', err);
    }
  };

  const renderItem = ({ item }: { item: ShoppingListItem }) => {
    const hasPrice = item.price !== null && item.price !== undefined && item.price > 0;
    const lineTotal = hasPrice ? (item.price as number) * item.quantity : 0;
    const isSelected = selectedIds.has(item.id);

    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => openEditModal(item)}
        onLongPress={() => {
          if (!isSelectionMode) {
            enterSelectionMode(item.id);
          } else {
            toggleSelectId(item.id);
          }
        }}
        style={[
          styles.itemCard,
          {
            backgroundColor: isSelected ? colors.brandTint : colors.surface1,
            borderColor: isSelected ? colors.brandPrimary : colors.borderSubtle,
            opacity: !isSelectionMode && item.isChecked ? 0.5 : 1,
          },
        ]}
      >
        <TouchableOpacity
          onPress={() => void handleToggleItem(item)}
          style={styles.checkboxTapArea}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          {isSelectionMode ? (
            <View
              style={[
                styles.checkbox,
                {
                  borderRadius: 12,
                  borderColor: isSelected ? colors.brandPrimary : colors.borderBold,
                  backgroundColor: isSelected ? colors.brandPrimary : 'transparent',
                },
              ]}
            >
              {isSelected ? <Text style={styles.checkboxTick}>✓</Text> : null}
            </View>
          ) : (
            <View
              style={[
                styles.checkbox,
                {
                  borderColor: item.isChecked ? colors.assetPrimary : colors.borderBold,
                  backgroundColor: item.isChecked ? colors.assetPrimary : 'transparent',
                },
              ]}
            >
              {item.isChecked ? <Text style={styles.checkboxTick}>✓</Text> : null}
            </View>
          )}
        </TouchableOpacity>

        <View style={styles.itemInfo}>
          <Text
            style={[
              styles.itemName,
              { color: colors.inkPrimary },
              !isSelectionMode && item.isChecked && styles.crossedText,
            ]}
            numberOfLines={2}
          >
            {item.name}
          </Text>
          <View style={styles.itemMetaRow}>
            <View
              style={[
                styles.qtyPill,
                { backgroundColor: isDarkMode ? '#1F2937' : colors.surface2 },
              ]}
            >
              <Text
                style={[
                  styles.qtyText,
                  { color: colors.inkSecondary },
                  !isSelectionMode && item.isChecked && styles.crossedText,
                ]}
              >
                Qty: {item.quantity}
              </Text>
            </View>
            {hasPrice && item.quantity > 1 ? (
              <Text
                style={[
                  styles.unitPriceText,
                  { color: colors.inkTertiary },
                  !isSelectionMode && item.isChecked && styles.crossedText,
                ]}
              >
                ({formatCurrency(item.price as number)} each)
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.rightCol}>
          {hasPrice ? (
            <Text
              style={[
                styles.priceText,
                { color: item.isChecked ? colors.inkTertiary : colors.inkPrimary },
                !isSelectionMode && item.isChecked && styles.crossedText,
              ]}
            >
              {formatCurrency(lineTotal)}
            </Text>
          ) : null}
          {!isSelectionMode ? (
            <TouchableOpacity
              onPress={() => {
                triggerLightHaptic(hapticsEnabled);
                setDeleteTarget({ mode: 'single', item });
              }}
              style={styles.deleteBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              activeOpacity={0.7}
            >
              <TrashActionIcon size={18} color="#EF4444" />
            </TouchableOpacity>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <PastelBackdrop />
      {/* Selection Mode Bar OR Summary Header Card */}
      {isSelectionMode ? (
        <View
          style={[
            styles.selectionBar,
            { backgroundColor: colors.brandTint, borderColor: colors.brandPrimary },
          ]}
        >
          <Text style={[styles.selectionCountText, { color: colors.inkPrimary }]}>
            {selectedIds.size} selected
          </Text>
          <View style={styles.selectionActionsRow}>
            <TouchableOpacity
              onPress={handleSelectAllToggle}
              style={[styles.selectAllBtn, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle }]}
              activeOpacity={0.75}
            >
              <Text style={[styles.selectAllBtnText, { color: colors.brandPrimary }]}>
                {selectedIds.size === items.length ? t('shopping.deselectAll') : t('shopping.selectAll')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={exitSelectionMode}
              style={[styles.selectAllBtn, { backgroundColor: colors.surface1, borderColor: colors.borderSubtle, marginLeft: 8 }]}
              activeOpacity={0.75}
            >
              <Text style={[styles.selectAllBtnText, { color: colors.inkSecondary }]}>{t('common.cancel')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View
          style={[
            styles.summaryCard,
            { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
          ]}
        >
          <View style={styles.summaryRow}>
            <View>
              <Text style={[styles.summaryLabel, { color: colors.inkSecondary }]}>
                {t('shopping.itemsToBuy')}
              </Text>
              <Text style={[styles.summaryValue, { color: colors.inkPrimary }]}>
                {remainingCount} {t('shopping.remaining')}
                {checkedCount > 0 ? ` • ${checkedCount} ${t('shopping.bought')}` : ''}
              </Text>
            </View>
            {totalEstimated > 0 ? (
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.summaryLabel, { color: colors.inkSecondary }]}>
                  {remainingEstimated > 0 ? t('shopping.remainingEst') : t('shopping.totalEst')}
                </Text>
                <Text style={[styles.summaryAmount, { color: colors.brandPrimary }]}>
                  {formatCurrency(remainingEstimated > 0 ? remainingEstimated : totalEstimated)}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      )}

      {/* Shopping Items List */}
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: 92 + bottomInset },
        ]}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          !isLoading ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyEmoji}>🛒</Text>
              <Text style={[styles.emptyTitle, { color: colors.inkPrimary }]}>
                {t('shopping.emptyTitle')}
              </Text>
              <Text style={[styles.emptyDesc, { color: colors.inkSecondary }]}>
                {t('shopping.emptyDesc')}
              </Text>
            </View>
          ) : undefined
        }
      />

      {/* Pinned Bottom Action Bar */}
      <View
        style={[
          styles.bottomBar,
          {
            paddingBottom: bottomInset + 6,
            backgroundColor: colors.surface1,
            borderTopColor: colors.borderSubtle,
          },
        ]}
      >
        {isSelectionMode ? (
          <TouchableOpacity
            style={[
              styles.addBtn,
              {
                backgroundColor: selectedIds.size > 0 ? '#EF4444' : colors.borderSubtle,
                shadowColor: '#EF4444',
              },
            ]}
            disabled={selectedIds.size === 0}
            onPress={() => setDeleteTarget({ mode: 'selected' })}
            activeOpacity={0.85}
          >
            <Text style={[styles.addBtnText, { color: '#FFFFFF' }]}>
              {t('shopping.deleteSelected')} ({selectedIds.size})
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[
              styles.addBtn,
              { backgroundColor: colors.brandPrimary, shadowColor: colors.brandPrimary },
            ]}
            onPress={openAddModal}
            activeOpacity={0.85}
          >
            <Text
              style={[
                styles.addBtnText,
                { color: themeMode === 'walnut' ? colors.canvas : '#FFFFFF' },
              ]}
            >
              {t('shopping.addItem')}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Add / Edit Item Modal */}
      <Modal
        visible={showItemModal}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setShowItemModal(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setShowItemModal(false)}
          >
            <BlurredModalBackdrop />
            <TouchableOpacity
              activeOpacity={1}
              onPress={() => {}}
              style={[
                styles.modalCard,
                { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
              ]}
            >
              <Text style={[styles.modalTitle, { color: colors.inkPrimary }]}>
                {editingItem ? t('shopping.editModalTitle') : t('shopping.addModalTitle')}
              </Text>

              <Text style={[styles.inputLabel, { color: colors.inkSecondary }]}>
                {t('shopping.itemName')}
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: isDarkMode ? '#1F2937' : colors.surface2,
                    borderColor: colors.borderSubtle,
                    color: colors.inkPrimary,
                  },
                ]}
                placeholder="e.g. Milk, Rice, Toothpaste"
                placeholderTextColor={colors.inkTertiary}
                value={nameInput}
                onChangeText={setNameInput}
                autoFocus
                returnKeyType="next"
              />

              <View style={styles.rowInputs}>
                <View style={{ flex: 1, marginRight: 10 }}>
                  <Text style={[styles.inputLabel, { color: colors.inkSecondary }]}>
                    {t('shopping.quantity')}
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: isDarkMode ? '#1F2937' : colors.surface2,
                        borderColor: colors.borderSubtle,
                        color: colors.inkPrimary,
                      },
                    ]}
                    placeholder="1"
                    placeholderTextColor={colors.inkTertiary}
                    value={qtyInput}
                    onChangeText={setQtyInput}
                    keyboardType="decimal-pad"
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={[styles.inputLabel, { color: colors.inkSecondary }]}>
                    {t('shopping.price')}
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: isDarkMode ? '#1F2937' : colors.surface2,
                        borderColor: colors.borderSubtle,
                        color: colors.inkPrimary,
                      },
                    ]}
                    placeholder="Optional"
                    placeholderTextColor={colors.inkTertiary}
                    value={priceInput}
                    onChangeText={setPriceInput}
                    keyboardType="decimal-pad"
                  />
                </View>
              </View>

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[
                    styles.cancelBtn,
                    { backgroundColor: isDarkMode ? '#1F2937' : colors.surface2 },
                  ]}
                  onPress={() => setShowItemModal(false)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.cancelBtnText, { color: colors.inkSecondary }]}>
                    {t('common.cancel')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.saveBtn, { backgroundColor: colors.brandPrimary }]}
                  onPress={() => void handleSaveItem()}
                  activeOpacity={0.85}
                >
                  <Text
                    style={[
                      styles.saveBtnText,
                      { color: themeMode === 'walnut' ? colors.canvas : '#FFFFFF' },
                    ]}
                  >
                    {editingItem ? t('common.update') : t('shopping.addToList')}
                  </Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          </TouchableOpacity>
        </KeyboardAvoidingView>
      </Modal>

      {/* Confirm Delete Modal */}
      <Modal
        visible={deleteTarget !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setDeleteTarget(null)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setDeleteTarget(null)}
        >
          <BlurredModalBackdrop />
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => {}}
            style={[
              styles.modalCard,
              { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
            ]}
          >
            <View style={{ alignItems: 'center', marginBottom: 12 }}>
              <View style={styles.confirmIconCircle}>
                <TrashActionIcon size={26} color="#EF4444" />
              </View>
              <Text style={[styles.modalTitle, { color: colors.inkPrimary, marginBottom: 6, textAlign: 'center' }]}>
                {deleteTarget?.mode === 'all'
                  ? 'Clear Entire List?'
                  : deleteTarget?.mode === 'selected'
                  ? `Delete ${selectedIds.size} Selected Item${selectedIds.size === 1 ? '' : 's'}?`
                  : 'Delete Item?'}
              </Text>
              <Text style={{ fontSize: 14, color: colors.inkSecondary, textAlign: 'center', lineHeight: 20 }}>
                {deleteTarget?.mode === 'all'
                  ? 'All items in your shopping list will be permanently removed.'
                  : deleteTarget?.mode === 'selected'
                  ? 'The selected shopping list items will be permanently removed.'
                  : `Are you sure you want to remove "${deleteTarget?.item.name || ''}" from your shopping list?`}
              </Text>
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[
                  styles.cancelBtn,
                  { backgroundColor: isDarkMode ? '#1F2937' : colors.surface2 },
                ]}
                onPress={() => setDeleteTarget(null)}
                activeOpacity={0.8}
              >
                <Text style={[styles.cancelBtnText, { color: colors.inkSecondary }]}>
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: '#EF4444' }]}
                onPress={() => void executeConfirmedDelete()}
                activeOpacity={0.85}
              >
                <Text style={[styles.saveBtnText, { color: '#FFFFFF' }]}>
                  Delete
                </Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* 3-Dot Overflow Menu Modal */}
      <Modal
        visible={showMenu}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setShowMenu(false)}
      >
        <TouchableOpacity
          style={styles.menuBackdrop}
          activeOpacity={1}
          onPress={() => setShowMenu(false)}
        >
          <BlurredModalBackdrop />
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => {}}
            style={[
              styles.menuCard,
              {
                backgroundColor: colors.surface1,
                borderColor: colors.borderSubtle,
                marginTop: insets.top + 52,
              },
            ]}
          >
            {items.length > 0 ? (
              <>
                <TouchableOpacity
                  style={styles.menuItem}
                  onPress={() => enterSelectionMode()}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.menuItemText, { color: colors.inkPrimary }]}>
                    ☑  {t('shopping.selectItems')}
                  </Text>
                </TouchableOpacity>
                <View style={[styles.menuDivider, { backgroundColor: colors.borderSubtle }]} />
              </>
            ) : null}

            {checkedCount > 0 ? (
              <>
                <TouchableOpacity
                  style={styles.menuItem}
                  onPress={() => void handleUncheckAll()}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.menuItemText, { color: colors.inkPrimary }]}>
                    ↺  {t('shopping.uncheckAll')} ({checkedCount})
                  </Text>
                </TouchableOpacity>
                <View style={[styles.menuDivider, { backgroundColor: colors.borderSubtle }]} />
                <TouchableOpacity
                  style={styles.menuItem}
                  onPress={() => void handleClearChecked()}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.menuItemText, { color: colors.inkPrimary }]}>
                    🧹  {t('shopping.removeChecked')} ({checkedCount})
                  </Text>
                </TouchableOpacity>
                <View style={[styles.menuDivider, { backgroundColor: colors.borderSubtle }]} />
              </>
            ) : null}

            {items.length > 0 ? (
              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => {
                  setShowMenu(false);
                  setDeleteTarget({ mode: 'all' });
                }}
                activeOpacity={0.7}
              >
                <Text style={[styles.menuItemText, { color: '#EF4444' }]}>
                  🗑  {t('shopping.clearList')}
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.menuItem}>
                <Text style={[styles.menuItemText, { color: colors.inkTertiary }]}>
                  No items in list yet
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerMenuBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  headerMenuDots: {
    fontSize: 22,
    fontWeight: '700',
    lineHeight: 24,
  },
  summaryCard: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  selectionBar: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectionCountText: {
    fontSize: 14,
    fontWeight: '800',
  },
  selectionActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  selectAllBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  selectAllBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  summaryValue: {
    fontSize: 15,
    fontWeight: '700',
  },
  summaryAmount: {
    fontSize: 17,
    fontWeight: '800',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 6,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 8,
  },
  checkboxTapArea: {
    marginRight: 12,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxTick: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  itemInfo: {
    flex: 1,
    minWidth: 0,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  crossedText: {
    textDecorationLine: 'line-through',
  },
  itemMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  qtyPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginRight: 6,
  },
  qtyText: {
    fontSize: 12,
    fontWeight: '600',
  },
  unitPriceText: {
    fontSize: 12,
  },
  rightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 8,
  },
  priceText: {
    fontSize: 14,
    fontWeight: '700',
    marginRight: 10,
  },
  deleteBtn: {
    padding: 4,
  },
  confirmIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 56,
    paddingHorizontal: 24,
  },
  emptyEmoji: {
    fontSize: 44,
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 6,
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  addBtn: {
    paddingVertical: 15,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 14,
    alignItems: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  addBtnText: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    marginBottom: 14,
  },
  rowInputs: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalActions: {
    flexDirection: 'row',
    marginTop: 6,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 14,
    alignItems: 'center',
    marginRight: 10,
  },
  cancelBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  saveBtn: {
    flex: 1,
    paddingVertical: 13,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 14,
    alignItems: 'center',
  },
  saveBtnText: {
    fontSize: 15,
    fontWeight: '800',
  },
  menuBackdrop: {
    flex: 1,
    alignItems: 'flex-end',
    paddingRight: 16,
  },
  menuCard: {
    minWidth: 215,
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
  },
  menuItem: {
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  menuItemText: {
    fontSize: 14,
    fontWeight: '700',
  },
  menuDivider: {
    height: 1,
  },
});
