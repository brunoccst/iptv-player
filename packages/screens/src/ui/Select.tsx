import { useCallback, useState } from 'react';
import { useCenterOnFocus } from './CenterScroll';
import { Pressable, StyleSheet, Text } from 'react-native';
import type { ViewInstance } from 'react-native';
import { colors, fonts, radius } from './theme';
import { OptionList } from './OptionList';
import { Icon } from './Icon';
import { focus, nextFocus, type FocusDestination } from './focus';

export interface SelectOption {
  value: string;
  label: string;
}

/** Web `.select` (dark box with a chevron). Select opens the option list; Back closes it. */
export function Select({
  label,
  value,
  options,
  onChange,
  testID,
  compact,
  onFocus,
  onBlur,
  focusRef,
  nextFocusUp,
  nextFocusDown,
}: {
  label: string;
  value: string;
  options: SelectOption[];
  onChange(value: string): void;
  testID?: string;
  /** `width: auto` (season picker) instead of full width. */
  compact?: boolean;
  onFocus?(): void;
  onBlur?(): void;
  /** The box's view, e.g. for a neighbour's `nextFocusUp`/`nextFocusDown`. */
  focusRef?: (view: ViewInstance | null) => void;
  /** TV: the views that Up/Down go to, instead of the nearest ones. */
  nextFocusUp?: FocusDestination;
  nextFocusDown?: FocusDestination;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const [focused, setFocused] = useState(false);
  const current = options.find((option) => option.value === value);
  const centering = useCenterOnFocus();
  // Kept the same between renders: a new one would hand `focusRef` null and the view again on every render.
  const ref = useCallback(
    (view: ViewInstance | null) => {
      (centering.ref as { current: unknown }).current = view;
      focusRef?.(view);
    },
    [centering.ref, focusRef],
  );
  return (
    <>
      <Pressable
        ref={ref}
        testID={testID}
        nextFocusUp={nextFocus(nextFocusUp)}
        nextFocusDown={nextFocus(nextFocusDown)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current?.label ?? ''}`}
        onPress={() => setOpen(true)}
        onFocus={() => {
          setFocused(true);
          centering.center();
          onFocus?.();
        }}
        onBlur={() => {
          setFocused(false);
          onBlur?.();
        }}
        style={[styles.box, compact ? styles.compact : styles.full, focused && styles.focused]}
      >
        <Text style={[styles.value, compact ? styles.valueCompact : styles.valueFull]} numberOfLines={1}>
          {current?.label ?? ''}
        </Text>
        <Icon name="chevronRight" size={18} color={colors.text} />
      </Pressable>
      <OptionList
        visible={open}
        title={label}
        options={options.map((option) => ({ id: option.value, label: option.label, selected: option.value === value }))}
        onPick={onChange}
        onClose={close}
      />
    </>
  );
}

const styles = StyleSheet.create({
  box: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius,
    backgroundColor: colors.input,
  },
  full: { alignSelf: 'stretch' },
  // Sized to its text, and allowed to shrink so a label beside it stays visible on narrow phones.
  compact: { alignSelf: 'flex-start', flexShrink: 1, minHeight: 40, paddingVertical: 8 },
  focused: { borderColor: focus.ring, borderWidth: 2, ...focus.glow },
  value: { color: colors.strong, fontSize: fonts.body },
  valueFull: { flex: 1 },
  // Only a shrink, never `flex`: `flex: 1` gives the text a zero basis, and Android did not take
  // a `flexBasis: 'auto'` that undid it, so the season and episode version boxes showed no text.
  valueCompact: { flexShrink: 1 },
});
