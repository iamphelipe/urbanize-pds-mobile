import { MaterialIcons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

import { Screen } from "@/src/components/Screen";
import { PlatformDisclosure } from "@/src/components/PlatformDisclosure";
import { colors, radii, spacing } from "@/src/theme/theme";

export type LegalSection = {
  title: string;
  paragraphs?: readonly string[];
  bullets?: readonly string[];
};

type LegalDocumentScreenProps = {
  icon: keyof typeof MaterialIcons.glyphMap;
  intro: string | readonly string[];
  sections: readonly LegalSection[];
  title: string;
  updatedAt: string;
  version?: string;
};

export function LegalDocumentScreen({
  icon,
  intro,
  sections,
  title,
  updatedAt,
  version,
}: LegalDocumentScreenProps) {
  const introParagraphs = Array.isArray(intro) ? intro : [intro];

  return (
    <Screen>
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerIcon}>
            <MaterialIcons color={colors.surface} name={icon} size={30} />
          </View>

          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>Urbanize</Text>
            <Text style={styles.title}>{title}</Text>
            {version ? (
              <Text style={styles.updatedAt}>Versão {version}</Text>
            ) : null}
            <Text style={styles.updatedAt}>
              Última atualização: {updatedAt}
            </Text>
          </View>
        </View>

        <PlatformDisclosure />

        <View style={styles.introCard}>
          <MaterialIcons
            color={colors.primary}
            name="info-outline"
            size={23}
          />
          <View style={styles.introText}>
            {introParagraphs.map((paragraph, paragraphIndex) => (
              <Text key={paragraphIndex} style={styles.intro}>
                {paragraph}
              </Text>
            ))}
          </View>
        </View>

        {sections.map((section, sectionIndex) => (
          <View
            key={`${sectionIndex}-${section.title}`}
            style={styles.sectionCard}
          >
            <Text style={styles.sectionTitle}>{section.title}</Text>

            {section.paragraphs?.map((paragraph, paragraphIndex) => (
              <Text
                key={`${sectionIndex}-paragraph-${paragraphIndex}`}
                style={styles.paragraph}
              >
                {paragraph}
              </Text>
            ))}

            {section.bullets?.length ? (
              <View style={styles.bulletList}>
                {section.bullets.map((bullet, bulletIndex) => (
                  <View
                    key={`${sectionIndex}-bullet-${bulletIndex}`}
                    style={styles.bulletRow}
                  >
                    <View style={styles.bulletDot} />
                    <Text style={styles.bulletText}>{bullet}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  header: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: 24,
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.lg,
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 6,
  },
  headerIcon: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.18)",
    borderColor: "rgba(255,255,255,0.28)",
    borderRadius: 22,
    borderWidth: 1,
    height: 54,
    justifyContent: "center",
    width: 54,
  },
  headerText: {
    flex: 1,
    gap: spacing.xs,
  },
  eyebrow: {
    color: colors.primaryLight,
    fontSize: 13,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  title: {
    color: colors.surface,
    fontSize: 24,
    fontWeight: "900",
    lineHeight: 30,
  },
  updatedAt: {
    color: colors.primaryLight,
    fontSize: 12,
    lineHeight: 17,
  },
  introCard: {
    alignItems: "flex-start",
    backgroundColor: colors.primaryLight,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
  },
  introText: {
    flex: 1,
    gap: spacing.sm,
  },
  intro: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 21,
  },
  sectionCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.md,
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "900",
    lineHeight: 23,
  },
  paragraph: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 22,
  },
  bulletList: {
    gap: spacing.sm,
  },
  bulletRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.sm,
  },
  bulletDot: {
    backgroundColor: colors.primary,
    borderRadius: 4,
    height: 7,
    marginTop: 7,
    width: 7,
  },
  bulletText: {
    color: colors.textMuted,
    flex: 1,
    fontSize: 14,
    lineHeight: 21,
  },
});
