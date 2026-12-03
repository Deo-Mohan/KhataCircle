/**
 * KhataCircle — Interactive Springy Tag / Member Pill Input
 * - Typing a name and pressing Enter or comma (,) pops in a tag pill from scale(0.4)
 *   using cubic-bezier(0.34, 1.56, 0.64, 1).
 * - Tapping × or pressing Backspace on an empty input removes the tag with a quick scale-down fade.
 * - Shares one bordered container with the pills and highlights when focused.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  Animated,
  Easing,
} from 'react-native';
import { theme, ThemeMode, getThemePalette } from '../utils/theme';
import { commitAllTagText, processCommaTagInput } from '../utils/tagParser';

const POP_EASING = Easing.bezier(0.34, 1.56, 0.64, 1);
const EXIT_EASING = Easing.out(Easing.quad);

interface TagPillProps {
  label: string;
  isRemoving: boolean;
  isDarkMode?: boolean;
  onRequestRemove: () => void;
  onExitComplete: () => void;
}

const TagPill: React.FC<TagPillProps> = ({
  label,
  isRemoving,
  isDarkMode = false,
  onRequestRemove,
  onExitComplete,
}) => {
  const scale = useRef(new Animated.Value(0.4)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const hasExitedRef = useRef(false);

  // Spring pop in from scale(0.4) on mount
  useEffect(() => {
    Animated.parallel([
      Animated.timing(scale, {
        toValue: 1,
        duration: 280,
        easing: POP_EASING,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        easing: EXIT_EASING,
        useNativeDriver: true,
      }),
    ]).start();
  }, [scale, opacity]);

  // Quick scale-down fade when marked for removal
  useEffect(() => {
    if (!isRemoving || hasExitedRef.current) return;
    hasExitedRef.current = true;
    Animated.parallel([
      Animated.timing(scale, {
        toValue: 0.4,
        duration: 150,
        easing: EXIT_EASING,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 150,
        easing: EXIT_EASING,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onExitComplete();
    });
  }, [isRemoving, scale, opacity, onExitComplete]);

  return (
    <Animated.View
      style={[
        styles.pill,
        isDarkMode && styles.pillDark,
        {
          opacity,
          transform: [{ scale }],
        },
      ]}
    >
      <Text style={[styles.pillText, isDarkMode && styles.pillTextDark]} numberOfLines={1}>
        {label}
      </Text>
      <TouchableOpacity
        onPress={onRequestRemove}
        style={[styles.removeBtn, isDarkMode && styles.removeBtnDark]}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        accessibilityLabel={`Remove ${label}`}
      >
        <Text style={[styles.removeBtnText, isDarkMode && styles.removeBtnTextDark]}>×</Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

export interface TagInputProps {
  tags: string[];
  onChangeTags: (nextTags: string[]) => void;
  /** Optional controlled text input value. */
  inputValue?: string;
  /** Optional controlled text change callback. */
  onChangeInput?: (text: string) => void;
  placeholder?: string;
  allowDuplicates?: boolean;
  isDarkMode?: boolean;
  themeMode?: ThemeMode;
}

export const TagInput: React.FC<TagInputProps> = ({
  tags,
  onChangeTags,
  inputValue,
  onChangeInput,
  placeholder = 'Add member name…',
  allowDuplicates = false,
  isDarkMode = false,
  themeMode,
}) => {
  const resolvedMode: ThemeMode = themeMode || (isDarkMode ? 'dark' : 'light');
  const palette = getThemePalette(resolvedMode);
  const isControlledInput = inputValue !== undefined;
  const [internalInput, setInternalInput] = useState('');
  const currentInput = isControlledInput ? inputValue! : internalInput;

  const setCurrentInput = (text: string) => {
    if (isControlledInput) {
      onChangeInput?.(text);
    } else {
      setInternalInput(text);
      onChangeInput?.(text);
    }
  };

  const [isFocused, setIsFocused] = useState(false);
  const [removingIds, setRemovingIds] = useState<Record<string, boolean>>({});
  const inputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const idCounterRef = useRef(0);
  const pillIdsRef = useRef<Array<{ id: string; label: string }>>([]);
  const latestTagsRef = useRef(tags);
  latestTagsRef.current = tags;

  // Preserve stable pill keys when earlier tags are removed
  const prevItems = pillIdsRef.current;
  const usedPrevIndices = new Set<number>();
  const pillItems = tags.map((label) => {
    const matchIdx = prevItems.findIndex(
      (prev, idx) => !usedPrevIndices.has(idx) && prev.label === label
    );
    if (matchIdx !== -1) {
      usedPrevIndices.add(matchIdx);
      return prevItems[matchIdx]!;
    }
    idCounterRef.current += 1;
    return { id: `tag_${idCounterRef.current}`, label };
  });
  pillIdsRef.current = pillItems;

  const handleChangeText = (text: string) => {
    if (text.includes(',')) {
      const { nextTags, added, remainingText } = processCommaTagInput(
        text,
        tags,
        allowDuplicates
      );
      if (added.length > 0) {
        onChangeTags(nextTags);
      }
      setCurrentInput(remainingText);
      return;
    }
    setCurrentInput(text);
  };

  const handleSubmit = () => {
    const { nextTags, added, remainingText } = commitAllTagText(
      currentInput,
      tags,
      allowDuplicates
    );
    if (added.length > 0) {
      onChangeTags(nextTags);
    }
    setCurrentInput(remainingText);
  };

  const requestRemoveId = (pillId: string) => {
    setRemovingIds((prev) => ({ ...prev, [pillId]: true }));
  };

  const completeRemoveItem = (pillId: string, label: string) => {
    setRemovingIds((prev) => {
      const copy = { ...prev };
      delete copy[pillId];
      return copy;
    });
    const currentItems = pillIdsRef.current;
    const targetIdx = currentItems.findIndex((item) => item.id === pillId);
    if (targetIdx !== -1) {
      onChangeTags(latestTagsRef.current.filter((_, idx) => idx !== targetIdx));
      return;
    }
    const fallbackIdx = latestTagsRef.current.indexOf(label);
    if (fallbackIdx !== -1) {
      onChangeTags(latestTagsRef.current.filter((_, idx) => idx !== fallbackIdx));
    }
  };

  const handleKeyPress = (e: { nativeEvent: { key: string } }) => {
    if (e.nativeEvent.key === 'Backspace' && currentInput.length === 0 && pillItems.length > 0) {
      for (let i = pillItems.length - 1; i >= 0; i--) {
        const candidate = pillItems[i]!;
        if (!removingIds[candidate.id]) {
          requestRemoveId(candidate.id);
          break;
        }
      }
    }
  };

  return (
    <Pressable
      onPress={() => inputRef.current?.focus()}
      style={[
        styles.container,
        {
          borderColor: isFocused ? palette.brandPrimary : palette.borderSubtle,
          backgroundColor: palette.surface1,
        },
        isFocused && {
          shadowColor: palette.brandPrimary,
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: resolvedMode === 'dark' ? 0.28 : 0.16,
          shadowRadius: 6,
          elevation: 2,
        },
      ]}
    >
      <View style={styles.wrapRow}>
        {pillItems.map((item) => (
          <TagPill
            key={item.id}
            label={item.label}
            isRemoving={Boolean(removingIds[item.id])}
            isDarkMode={resolvedMode === 'dark'}
            onRequestRemove={() => requestRemoveId(item.id)}
            onExitComplete={() => completeRemoveItem(item.id, item.label)}
          />
        ))}

        <TextInput
          ref={inputRef}
          style={[styles.input, { color: palette.inkPrimary }]}
          value={currentInput}
          onChangeText={handleChangeText}
          onSubmitEditing={handleSubmit}
          onKeyPress={handleKeyPress}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          placeholder={tags.length === 0 ? placeholder : 'Add another…'}
          placeholderTextColor={palette.inkTertiary}
          blurOnSubmit={false}
          returnKeyType="done"
          autoCapitalize="words"
        />
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  container: {
    borderWidth: 1.5,
    borderColor: theme.colors.light.borderSubtle,
    backgroundColor: theme.colors.light.surface1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 48,
  },
  containerDark: {
    borderColor: '#334155',
    backgroundColor: '#0F172A',
  },
  containerFocused: {
    borderColor: theme.colors.light.brandPrimary,
    backgroundColor: '#FFFFFF',
    shadowColor: theme.colors.light.brandPrimary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 2,
  },
  containerFocusedDark: {
    borderColor: '#818CF8',
    backgroundColor: '#111827',
    shadowColor: '#6366F1',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.28,
    shadowRadius: 6,
    elevation: 2,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.walnut.brandTint,
    borderWidth: 1,
    borderColor: theme.colors.walnut.borderBold,
    borderRadius: 16,
    paddingLeft: 10,
    paddingRight: 5,
    paddingVertical: 4,
    maxWidth: '100%',
  },
  pillDark: {
    backgroundColor: 'rgba(99, 102, 241, 0.2)',
    borderColor: '#6366F1',
  },
  pillText: {
    fontSize: 13,
    fontFamily: theme.typography.fonts.bodySemiBold,
    fontWeight: '700',
    color: theme.colors.walnut.inkPrimary,
    marginRight: 5,
    flexShrink: 1,
  },
  pillTextDark: {
    color: '#C7D2FE',
  },
  removeBtn: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: theme.colors.walnut.borderBold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtnDark: {
    backgroundColor: 'rgba(129, 140, 248, 0.3)',
  },
  removeBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: theme.colors.walnut.canvas,
    lineHeight: 15,
    includeFontPadding: false,
  },
  removeBtnTextDark: {
    color: '#E0E7FF',
  },
  input: {
    flexGrow: 1,
    minWidth: 110,
    paddingVertical: 4,
    paddingHorizontal: 4,
    fontSize: 14,
    color: theme.colors.light.inkPrimary,
  },
  inputDark: {
    color: '#F8FAFC',
  },
});
