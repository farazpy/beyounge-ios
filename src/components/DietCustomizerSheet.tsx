import React from 'react';
import { Modal, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { Palette } from '../theme/colors';

import { ExtendedDietPrefs } from '../services/dietPrefsStorage';

export type DietLayoutPrefs = ExtendedDietPrefs;

export function DietCustomizerSheet({
  visible,
  prefs,
  onChange,
  onClose,
}: {
  visible: boolean;
  prefs: ExtendedDietPrefs;
  onChange: (next: ExtendedDietPrefs) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>Customize Diet View</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </Pressable>
          </View>
          <Row
            label="Energy & Macro Progress Card"
            value={prefs.showMacros}
            onValueChange={(v) => onChange({ ...prefs, showMacros: v })}
          />
          <Row
            label="Quick Action Chips"
            value={prefs.showQuickChips}
            onValueChange={(v) => onChange({ ...prefs, showQuickChips: v })}
          />
          <Row
            label="8-Cup Hydration Tracker"
            value={prefs.showWater && prefs.showHydrationCups}
            onValueChange={(v) => onChange({ ...prefs, showWater: v, showHydrationCups: v })}
          />
          <Row
            label="Daily Supplements Checklist"
            value={prefs.showSupplements}
            onValueChange={(v) => onChange({ ...prefs, showSupplements: v })}
          />
          <Row
            label="Breakfast / Lunch / Dinner Slots"
            value={prefs.showMealSlots}
            onValueChange={(v) => onChange({ ...prefs, showMealSlots: v })}
          />
        </View>
      </View>
    </Modal>
  );
}

function Row({
  label,
  value,
  onValueChange,
}: {
  label: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { borderBottomColor: colors.border }]}>
      <Text style={[styles.rowLabel, { color: colors.text }]}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.fill, true: Palette.primary }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 20,
    paddingBottom: 34,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: { fontSize: 19, fontWeight: '800' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  rowLabel: { fontSize: 15, fontWeight: '600' },
});
