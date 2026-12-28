import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useEscape } from './Dialog';
import { focus } from './focus';
import { Icon, type IconName } from './Icon';
import { colors, fonts } from './theme';

export interface ListOption {
  id: string;
  label: string;
  /** A menu's line shows its icon; a choice without one shows a check mark when `selected`. */
  icon?: IconName;
  selected?: boolean;
  disabled?: boolean;
}

/**
 * The panel in the middle of the screen with one line per option: the version and season pickers, and the details' "…"
 * menu. Picking closes it, as do Back, Escape and a touch beside it. TV: the focus starts on the chosen line, else on
 * the first one, and stays in the panel.
 */
export function OptionList({
  visible,
  title,
  options,
  onPick,
  onClose,
  testID,
}: {
  visible: boolean;
  title: string;
  options: ListOption[];
  onPick(id: string): void;
  onClose(): void;
  testID?: string;
}) {
  useEscape(onClose, visible);
  const first = options.find((option) => option.selected) ?? options.find((option) => option.icon && !option.disabled);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} focusable={false}>
        <View style={styles.panel} accessibilityLabel={title} testID={testID}>
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
          {/* Only as high as its lines: Android would stretch it to the panel's 80%. */}
          <ScrollView style={styles.list}>
            {options.map((option) => (
              <Option
                key={option.id}
                option={option}
                preferred={option === first}
                testID={testID ? `${testID}-${option.id}` : undefined}
                onPress={() => {
                  onClose();
                  onPick(option.id);
                }}
              />
            ))}
          </ScrollView>
        </View>
      </Pressable>
    </Modal>
  );
}

function Option({ option, preferred, testID, onPress }: { option: ListOption; preferred: boolean; testID?: string; onPress(): void }) {
  const [focused, setFocused] = useState(false);
  const { label, icon, selected, disabled } = option;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="menuitem"
      aria-selected={selected}
      aria-disabled={disabled}
      disabled={disabled}
      accessibilityLabel={label}
      hasTVPreferredFocus={preferred}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[styles.option, icon && styles.menuOption, focused && styles.optionFocused, disabled && styles.disabled]}
    >
      <View style={styles.mark}>{icon ? <Icon name={icon} size={18} /> : selected ? <Icon name="check" size={18} /> : null}</View>
      <Text style={[styles.optionText, selected && styles.optionSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: colors.scrim, alignItems: 'center', justifyContent: 'center', padding: 16 },
  panel: {
    minWidth: 320,
    maxWidth: 520,
    maxHeight: '80%',
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  list: { flexGrow: 0 },
  title: { color: colors.muted, fontSize: fonts.small, paddingHorizontal: 16, paddingVertical: 8 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginHorizontal: 4,
    borderRadius: 8,
  },
  // A menu's lines are easy to hit with a finger.
  menuOption: { minHeight: 48 },
  optionFocused: { backgroundColor: focus.fill },
  disabled: { opacity: 0.5 },
  mark: { width: 18 },
  optionText: { flexShrink: 1, color: colors.text, fontSize: fonts.body },
  optionSelected: { color: colors.strong, fontWeight: '700' },
});
