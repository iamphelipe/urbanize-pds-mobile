import { MaterialIcons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';

import { colors, radii, spacing } from '@/src/theme/theme';

type SettingsListTone = 'default' | 'danger';

export type SettingsListItem = {
  accessibilityHint?: string;
  accessibilityLabel?: string;
  description?: string;
  disabled?: boolean;
  icon: keyof typeof MaterialIcons.glyphMap;
  onPress?: () => void;
  rightElement?: ReactNode;
  showChevron?: boolean;
  title: string;
  tone?: SettingsListTone;
};

type SettingsListProps = {
  items: SettingsListItem[];
  style?: StyleProp<ViewStyle>;
};

export function SettingsList({
  items,
  style,
}: SettingsListProps) {
  return (
    <View style={[styles.list, style]}>
      {items.map((item, index) => (
        <SettingsListRow
          isLast={index === items.length - 1}
          item={item}
          key={`${item.title}-${index}`}
        />
      ))}
    </View>
  );
}

function SettingsListRow({
  isLast,
  item,
}: {
  isLast: boolean;
  item: SettingsListItem;
}) {
  const tone = item.tone ?? 'default';
  const isDanger = tone === 'danger';
  const isNavigable = Boolean(item.onPress && !item.disabled);
  const shouldShowChevron = item.showChevron ?? isNavigable;
  const accessibilityLabel =
    item.accessibilityLabel ??
    (item.description
      ? `${item.title}. ${item.description}`
      : item.title);

  const content = (
    <>
      <View
        style={[
          styles.icon,
          isDanger ? styles.dangerIcon : styles.defaultIcon,
        ]}>
        <MaterialIcons
          color={isDanger ? colors.danger : colors.primary}
          name={item.icon}
          size={20}
        />
      </View>

      <View style={styles.text}>
        <Text
          numberOfLines={1}
          style={[
            styles.title,
            isDanger && styles.dangerTitle,
          ]}>
          {item.title}
        </Text>

        {item.description ? (
          <Text
            numberOfLines={2}
            style={styles.description}>
            {item.description}
          </Text>
        ) : null}
      </View>

      {item.rightElement ? (
        <View style={styles.rightElement}>
          {item.rightElement}
        </View>
      ) : null}

      {shouldShowChevron ? (
        <MaterialIcons
          color={isDanger ? colors.danger : colors.textMuted}
          name="chevron-right"
          size={22}
        />
      ) : null}
    </>
  );

  const rowStyle = [
    styles.row,
    !isLast && styles.rowDivider,
  ];

  if (!item.onPress) {
    return <View style={rowStyle}>{content}</View>;
  }

  return (
    <Pressable
      accessibilityHint={item.accessibilityHint}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled: item.disabled }}
      android_ripple={{
        color: isDanger ? colors.dangerLight : colors.primaryLight,
      }}
      disabled={item.disabled}
      onPress={item.onPress}
      style={({ pressed }) => [
        rowStyle,
        pressed && !item.disabled && styles.pressed,
      ]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    minHeight: 64,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  rowDivider: {
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  icon: {
    alignItems: 'center',
    borderRadius: radii.sm,
    height: 34,
    justifyContent: 'center',
    width: 34,
  },
  defaultIcon: {
    backgroundColor: colors.primaryLight,
  },
  dangerIcon: {
    backgroundColor: colors.dangerLight,
  },
  text: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  title: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
  },
  dangerTitle: {
    color: colors.danger,
  },
  description: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  rightElement: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
