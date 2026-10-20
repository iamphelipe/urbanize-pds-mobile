import { MaterialIcons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { Href, router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useRefreshOnFocus } from "@/hooks/useRefreshOnFocus";

import { Screen } from "@/src/components/Screen";
import { PlatformDisclosure } from "@/src/components/PlatformDisclosure";
import {
  notificationQueryKeys,
  notificationService,
} from "@/src/services/notificationService";
import { citizenAddressService } from "@/src/services/citizenAddressService";
import { useAuthStore } from "@/src/store/authStore";
import { colors, radii, spacing } from "@/src/theme/theme";
import { CitizenAddress } from "@/src/types/citizen-address";

function getAddressSummary(address: CitizenAddress | null) {
  if (!address) {
    return "Endereço não carregado";
  }

  const streetLine = [address.street, address.noNumber ? "s/n" : address.number]
    .filter(Boolean)
    .join(", ");

  const cityLine = [address.city, address.state].filter(Boolean).join("/");

  if (streetLine && cityLine) {
    return `${streetLine} - ${cityLine}`;
  }

  return streetLine || cityLine || "Endereço cadastrado";
}

export default function HomeScreen() {
  const user = useAuthStore((state) => state.user);
  const authStatus = useAuthStore((state) => state.status);
  const isOnline = useOnlineStatus();
  const userId = user?.id ?? null;
  const canLoadPrivateData =
    authStatus === "authenticated" && Boolean(userId);
  const [address, setAddress] = useState<CitizenAddress | null>(null);
  const [isAddressLoading, setIsAddressLoading] = useState(true);
  const [addressError, setAddressError] = useState<string | null>(null);
  const addressRequestRef = useRef(0);

  const unreadCountQuery = useQuery({
    queryKey: notificationQueryKeys.unreadCount(userId),
    queryFn: notificationService.unreadCount,
    enabled: isOnline && canLoadPrivateData,
  });

  async function refreshUnreadCount() {
    if (!isOnline || !canLoadPrivateData) {
      return;
    }

    await unreadCountQuery.refetch();
  }

  useRefreshOnFocus(refreshUnreadCount);

  useFocusEffect(
    useCallback(() => {
      if (authStatus !== "authenticated") {
        setAddress(null);
        setIsAddressLoading(false);
        return undefined;
      }

      let isActive = true;
      const requestId = addressRequestRef.current + 1;
      addressRequestRef.current = requestId;

      async function loadAddress() {
        try {
          setIsAddressLoading(true);
          setAddressError(null);

          const savedAddress = await citizenAddressService.getMyAddress();

          if (!isActive || addressRequestRef.current !== requestId) {
            return;
          }

          setAddress(savedAddress);
        } catch {
          if (!isActive || addressRequestRef.current !== requestId) {
            return;
          }

          setAddressError("Não foi possível atualizar seu endereço agora.");
        } finally {
          if (isActive && addressRequestRef.current === requestId) {
            setIsAddressLoading(false);
          }
        }
      }

      void loadAddress();

      return () => {
        isActive = false;
      };
    }, [authStatus]),
  );

  const firstName = user?.name?.split(" ")[0] ?? "cidadão";
  const addressSummary =
    isAddressLoading && !address
      ? "Atualizando endereço..."
      : getAddressSummary(address);
  const addressHelperText =
    addressError ??
    (isAddressLoading && address ? "Atualizando endereço..." : null);
  const unreadNotificationsCount = unreadCountQuery.data?.count ?? 0;
  const notificationAccessibilityLabel =
    unreadNotificationsCount > 0
      ? `Notificações. ${unreadNotificationsCount} não lidas`
      : "Notificações";

  return (
    <Screen>
      <View style={styles.container}>
        <View style={styles.locationCard}>
          <View style={styles.locationIcon}>
            <MaterialIcons
              color={colors.primary}
              name="location-on"
              size={22}
            />
          </View>

          <View style={styles.locationText}>
            <Text style={styles.locationLabel}>ESTOU EM</Text>
            <Text numberOfLines={2} style={styles.locationValue}>
              {addressSummary}
            </Text>

            {addressHelperText ? (
              <Text
                style={[
                  styles.locationHelper,
                  addressError ? styles.locationError : null,
                ]}
              >
                {addressHelperText}
              </Text>
            ) : null}
          </View>

          <NotificationBellButton
            accessibilityLabel={notificationAccessibilityLabel}
            count={unreadNotificationsCount}
            onPress={() =>
              router.push("/(citizen)/notifications" as Href)
            }
          />
        </View>

        <View style={styles.heroCard}>
          <View style={styles.heroAccentLarge} />
          <View style={styles.heroAccentSmall} />

          <View style={styles.heroTop}>
            <View style={styles.heroIcon}>
              <MaterialIcons
                color={colors.surface}
                name="location-city"
                size={24}
              />
            </View>

            <View style={styles.heroBadge}>
              <MaterialIcons
                color={colors.primaryDark}
                name="verified"
                size={15}
              />
              <Text style={styles.heroBadgeText}>Urbanize Cidadão</Text>
            </View>
          </View>

          <View style={styles.heroText}>
            <Text style={styles.greeting}>Olá, {firstName}</Text>
            <Text style={styles.title}>
              Como podemos ajudar sua cidade hoje?
            </Text>
            <Text style={styles.subtitle}>
              Registre problemas urbanos e acompanhe cada atualização em um só
              lugar.
            </Text>
          </View>
        </View>

        <PlatformDisclosure />

        <View style={styles.benefitsRow}>
          <BenefitCard
            description="Fotos e localização em um só lugar"
            icon="speed"
            title="Relatos organizados"
          />

          <BenefitCard
            description="Suas informações ficam protegidas"
            icon="security"
            title="Dados seguros"
          />
        </View>

        <View style={styles.actions}>
          <HomeActionCard
            description="Registre um problema urbano"
            icon="add-location-alt"
            onPress={() => router.push("/(citizen)/new-request" as Href)}
            title="Nova solicitação"
            variant="primary"
          />

          <HomeActionCard
            description="Acompanhe o andamento dos seus registros"
            icon="assignment"
            onPress={() => router.push("/(citizen)/(tabs)/my-requests" as Href)}
            title="Minhas solicitações"
            variant="secondary"
          />
        </View>

        <View style={styles.tipCard}>
          <View style={styles.tipIcon}>
            <MaterialIcons
              color={colors.primary}
              name="tips-and-updates"
              size={20}
            />
          </View>

          <Text style={styles.tipText}>
            Quanto mais detalhes você informar, mais fácil será compreender o
            problema registrado na plataforma.
          </Text>
        </View>
      </View>
    </Screen>
  );
}

function formatBadgeCount(count: number) {
  return count > 99 ? "99+" : String(count);
}

type BenefitCardProps = {
  description: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  title: string;
};

function BenefitCard({ description, icon, title }: BenefitCardProps) {
  return (
    <View
      accessibilityLabel={`${title}. ${description}`}
      accessible
      style={styles.benefitCard}
    >
      <View style={styles.benefitIcon}>
        <MaterialIcons color={colors.primary} name={icon} size={20} />
      </View>

      <View style={styles.benefitText}>
        <View style={styles.benefitTitleSlot}>
          <Text numberOfLines={2} style={styles.benefitTitle}>
            {title}
          </Text>
        </View>
        <Text style={styles.benefitDescription}>{description}</Text>
      </View>
    </View>
  );
}

type HomeActionCardProps = {
  description: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  onPress: () => void;
  title: string;
  variant: "primary" | "secondary";
};

function HomeActionCard({
  description,
  icon,
  onPress,
  title,
  variant,
}: HomeActionCardProps) {
  const isPrimary = variant === "primary";

  return (
    <Pressable
      accessibilityLabel={`${title}. ${description}`}
      accessibilityRole="button"
      android_ripple={{
        color: isPrimary ? colors.primaryDark : colors.primaryLight,
      }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionCard,
        isPrimary ? styles.primaryActionCard : styles.secondaryActionCard,
        pressed && styles.pressedCard,
      ]}
    >
      <View style={styles.actionHeader}>
        <View
          style={[
            styles.actionIcon,
            isPrimary ? styles.primaryActionIcon : styles.secondaryActionIcon,
          ]}
        >
          <MaterialIcons
            color={isPrimary ? colors.surface : colors.primary}
            name={icon}
            size={26}
          />
        </View>

        <View style={styles.actionArrow}>
          <MaterialIcons
            color={isPrimary ? colors.surface : colors.primary}
            name="arrow-forward"
            size={22}
          />
        </View>
      </View>

      <View style={styles.actionContent}>
        <Text
          style={[
            styles.actionTitle,
            isPrimary ? styles.primaryActionText : null,
          ]}
        >
          {title}
        </Text>
        <Text
          style={[
            styles.actionDescription,
            isPrimary ? styles.primaryActionDescription : null,
          ]}
        >
          {description}
        </Text>
      </View>
    </Pressable>
  );
}

function NotificationBellButton({
  accessibilityLabel,
  count,
  onPress,
}: {
  accessibilityLabel: string;
  count: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      android_ripple={{ color: colors.primaryLight, borderless: true }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.notificationButton,
        pressed && styles.notificationButtonPressed,
      ]}
    >
      <MaterialIcons
        color={colors.primary}
        name="notifications"
        size={24}
      />

      {count > 0 ? (
        <View style={styles.notificationBadge}>
          <Text
            adjustsFontSizeToFit
            numberOfLines={1}
            style={styles.notificationBadgeText}
          >
            {formatBadgeCount(count)}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  locationCard: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    elevation: 2,
    flexDirection: "row",
    gap: spacing.md,
    minHeight: 76,
    padding: spacing.md,
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
  },
  locationIcon: {
    alignItems: "center",
    backgroundColor: colors.primaryLight,
    borderRadius: radii.md,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  locationText: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  notificationButton: {
    alignItems: "center",
    backgroundColor: colors.primaryLight,
    borderRadius: radii.md,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  notificationButtonPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.98 }],
  },
  notificationBadge: {
    alignItems: "center",
    backgroundColor: colors.danger,
    borderColor: colors.surface,
    borderRadius: 999,
    borderWidth: 2,
    justifyContent: "center",
    minHeight: 20,
    minWidth: 20,
    paddingHorizontal: 5,
    position: "absolute",
    right: -4,
    top: -4,
  },
  notificationBadgeText: {
    color: colors.surface,
    fontSize: 10,
    fontWeight: "900",
    includeFontPadding: false,
    lineHeight: 12,
  },
  locationLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0,
  },
  locationValue: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "900",
    lineHeight: 20,
  },
  locationHelper: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 17,
  },
  locationError: {
    color: colors.warning,
  },
  heroCard: {
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    elevation: 6,
    gap: spacing.lg,
    overflow: "hidden",
    padding: spacing.lg,
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
  },
  heroAccentLarge: {
    backgroundColor: colors.primaryDark,
    borderRadius: radii.lg,
    height: 96,
    opacity: 0.18,
    position: "absolute",
    right: -24,
    top: -26,
    width: 96,
  },
  heroAccentSmall: {
    backgroundColor: colors.primaryLight,
    borderRadius: radii.lg,
    bottom: spacing.md,
    height: 42,
    opacity: 0.18,
    position: "absolute",
    right: spacing.lg,
    width: 42,
  },
  heroTop: {
    alignItems: "center",
    flexDirection: "row",
  },
  heroIcon: {
    alignItems: "center",
    backgroundColor: colors.primaryDark,
    borderColor: colors.primaryLight,
    borderRadius: radii.md,
    borderWidth: 1,
    height: 46,
    justifyContent: "center",
    width: 46,
  },
  heroBadge: {
    alignItems: "center",
    backgroundColor: colors.primaryLight,
    borderRadius: radii.lg,
    flexDirection: "row",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  heroBadgeText: {
    color: colors.primaryDark,
    fontSize: 12,
    fontWeight: "900",
  },
  heroText: {
    gap: spacing.sm,
  },
  greeting: {
    color: colors.primaryLight,
    fontSize: 15,
    fontWeight: "900",
  },
  title: {
    color: colors.surface,
    fontSize: 27,
    fontWeight: "900",
    lineHeight: 33,
  },
  subtitle: {
    color: colors.primaryLight,
    fontSize: 14,
    lineHeight: 21,
  },
  benefitsRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  benefitCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    elevation: 2,
    flex: 1,
    gap: spacing.sm,
    justifyContent: "space-between",
    minHeight: 118,
    padding: spacing.md,
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
  },
  benefitIcon: {
    alignItems: "center",
    backgroundColor: colors.primaryLight,
    borderRadius: radii.md,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  benefitText: {
    gap: spacing.xs,
  },
  benefitTitleSlot: {
    height: 36,
    justifyContent: "flex-start",
  },
  benefitTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "900",
    includeFontPadding: false,
    lineHeight: 18,
    textAlignVertical: "top",
  },
  benefitDescription: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  actions: {
    gap: spacing.md,
  },
  actionCard: {
    borderRadius: radii.lg,
    elevation: 4,
    gap: spacing.md,
    minHeight: 136,
    padding: spacing.lg,
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
  },
  primaryActionCard: {
    backgroundColor: colors.primary,
  },
  secondaryActionCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
  },
  pressedCard: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
  actionHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  actionIcon: {
    alignItems: "center",
    borderRadius: radii.md,
    height: 46,
    justifyContent: "center",
    width: 46,
  },
  primaryActionIcon: {
    backgroundColor: colors.primaryDark,
  },
  secondaryActionIcon: {
    backgroundColor: colors.primaryLight,
  },
  actionArrow: {
    alignItems: "center",
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  actionContent: {
    gap: spacing.xs,
  },
  actionTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "900",
    lineHeight: 25,
  },
  primaryActionText: {
    color: colors.surface,
  },
  actionDescription: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  primaryActionDescription: {
    color: colors.primaryLight,
  },
  tipCard: {
    alignItems: "center",
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
  },
  tipIcon: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  tipText: {
    color: colors.textMuted,
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
});
