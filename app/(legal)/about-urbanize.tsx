import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/src/components/Screen';
import { platformDisclosure } from '@/src/content/platformDisclosure';
import { colors, spacing } from '@/src/theme/theme';

export default function AboutUrbanizeScreen() {
  return (
    <Screen>
      <Text accessibilityRole="header" style={styles.title}>
        Sobre o Urbanize
      </Text>

      <Section title={platformDisclosure.title}>
        {platformDisclosure.summary}
      </Section>
      <Section title="Atendimento municipal">
        {platformDisclosure.currentStatus}
      </Section>
      <Section title="Origem dos relatos">
        {platformDisclosure.dataOrigin}
      </Section>
      <Section title="Histórico e atualizações">
        {platformDisclosure.updates}
      </Section>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: string }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      <Text style={styles.description}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '900',
    lineHeight: 34,
  },
  section: { gap: spacing.sm },
  sectionTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 24,
  },
  description: {
    color: colors.text,
    fontSize: 15,
    lineHeight: 23,
  },
});
