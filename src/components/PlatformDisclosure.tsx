import { Href, Link } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { platformDisclosure } from '@/src/content/platformDisclosure';
import { colors, radii, spacing } from '@/src/theme/theme';

export function PlatformDisclosure() {
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>
        {platformDisclosure.title}
      </Text>
      <Text style={styles.description}>{platformDisclosure.summary}</Text>
      <Link href={'/about-urbanize' as Href} style={styles.link}>
        Sobre o Urbanize e a origem dos relatos
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 21,
  },
  description: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 21,
  },
  link: {
    color: colors.primaryDark,
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 21,
    paddingVertical: spacing.sm,
  },
});
