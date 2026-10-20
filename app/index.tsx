import { Href, router } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

import { Button } from "@/src/components/Button";
import { Loading } from "@/src/components/Loading";
import { hasCompletedOnboarding } from "@/src/storage/onboardingStorage";
import { OpeningAnimation } from "@/src/components/OpeningAnimation";
import { Screen } from "@/src/components/Screen";
import { PlatformDisclosure } from "@/src/components/PlatformDisclosure";
import { citizenAddressService } from "@/src/services/citizenAddressService";
import { useAuthStore } from "@/src/store/authStore";
import { colors, radii, spacing } from "@/src/theme/theme";

export default function IndexScreen() {
  const { finishSignOutNavigation, isLoading, isSigningOut, status, user } =
    useAuthStore();
  const [hasOpeningAnimationFinished, setHasOpeningAnimationFinished] =
    useState(() => status !== "loading");
  const isNavigatingRef = useRef(false);

  const [onboardingStatus, setOnboardingStatus] = useState<
    "checking" | "completed" | "redirecting" | "error"
  >("checking");

  const [onboardingRetry, setOnboardingRetry] = useState(0);

  const handleOpeningAnimationFinish = useCallback(() => {
    setHasOpeningAnimationFinished(true);
  }, []);

  useEffect(() => {
    if (!hasOpeningAnimationFinished) {
      return;
    }

    let isMounted = true;

    void hasCompletedOnboarding()
      .then((completed) => {
        if (!isMounted) {
          return;
        }

        if (completed) {
          setOnboardingStatus("completed");
          return;
        }

        setOnboardingStatus("redirecting");
        router.replace("/onboarding" as Href);
      })
      .catch((error) => {
        if (!isMounted) {
          return;
        }

        console.warn("Falha ao verificar onboarding:", error);
        setOnboardingStatus("error");
      });

    return () => {
      isMounted = false;
    };
  }, [hasOpeningAnimationFinished, onboardingRetry]);

  useEffect(() => {
    let isMounted = true;

    async function prepareNavigation() {
      if (
        status === "loading" ||
        isLoading ||
        isSigningOut ||
        !hasOpeningAnimationFinished ||
        onboardingStatus !== "completed" ||
        isNavigatingRef.current
      ) {
        return;
      }

      if (status === "anonymous") {
        return;
      }

      isNavigatingRef.current = true;

      const address = await citizenAddressService.getMyAddress();

      if (!isMounted) {
        return;
      }

      router.replace((address ? "/home" : "/address-setup/map") as Href);
    }

    prepareNavigation();

    return () => {
      isMounted = false;
    };
  }, [
    hasOpeningAnimationFinished,
    onboardingStatus,
    isLoading,
    isSigningOut,
    status,
    user,
  ]);

  useEffect(() => {
    if (status === "anonymous" && isSigningOut) {
      finishSignOutNavigation();
    }
  }, [finishSignOutNavigation, isSigningOut, status]);

  if (!hasOpeningAnimationFinished) {
    return <OpeningAnimation onFinish={handleOpeningAnimationFinish} />;
  }

  if (isSigningOut) {
    return <Loading message="Saindo da sua conta..." />;
  }
  if (onboardingStatus === "error") {
    return (
      <Screen style={styles.screen}>
        <Text style={styles.sectionTitle}>
          Não foi possível preparar o aplicativo.
        </Text>

        <Text style={styles.publicDescription}>
          Tente novamente para continuar.
        </Text>

        <Button
          title="Tentar novamente"
          onPress={() => {
            setOnboardingStatus("checking");
            setOnboardingRetry((value) => value + 1);
          }}
        />
      </Screen>
    );
  }

  if (onboardingStatus !== "completed") {
    return <Loading message="Preparando sua experiência..." />;
  }

  if (status === "loading" || status === "authenticated") {
    return <Loading message="Preparando o Urbanize..." />;
  }

  return <VisitorHome />;
}

function VisitorHome() {
  return (
    <Screen style={styles.screen}>
      <View style={styles.header}>
        <Image
          accessibilityLabel="Urbanize"
          resizeMode="contain"
          source={require("../assets/images/urbanize-logo-login.png")}
          style={styles.logo}
        />

        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <MaterialIcons
              color={colors.surface}
              name="location-city"
              size={28}
            />
          </View>

          <Text style={styles.eyebrow}>Urbanize Cidadão</Text>
          <Text style={styles.title}>Acompanhe sua cidade com segurança</Text>
          <Text style={styles.subtitle}>
            Conheça o Urbanize, leia os documentos públicos e entre quando
            quiser abrir ou acompanhar uma solicitação urbana.
          </Text>
        </View>
      </View>

      <PlatformDisclosure />

      <View style={styles.actions}>
        <Button onPress={() => router.push("/login" as Href)} title="Entrar" />
        <Button
          onPress={() => router.push("/register" as Href)}
          title="Criar conta"
          variant="secondary"
        />
      </View>

      <View style={styles.publicSection}>
        <Text style={styles.sectionTitle}>Disponível sem login</Text>

        <PublicAction
          description="Veja as condições de uso do aplicativo."
          icon="gavel"
          onPress={() => router.push("/terms-of-use" as Href)}
          title="Termos de Uso"
        />
        <PublicAction
          description="Entenda como os dados são tratados."
          icon="privacy-tip"
          onPress={() => router.push("/privacy-policy" as Href)}
          title="Política de Privacidade"
        />
        <PublicAction
          description="Para enviar e acompanhar solicitações, entre na sua conta."
          icon="add-location-alt"
          onPress={() => router.push("/auth-required" as Href)}
          title="Abrir solicitação"
        />
      </View>
    </Screen>
  );
}

function PublicAction({
  description,
  icon,
  onPress,
  title,
}: {
  description: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  onPress: () => void;
  title: string;
}) {
  return (
    <Pressable
      accessibilityLabel={`${title}. ${description}`}
      accessibilityRole="button"
      android_ripple={{ color: colors.primaryLight }}
      onPress={onPress}
      style={({ pressed }) => [styles.publicAction, pressed && styles.pressed]}
    >
      <View style={styles.publicIcon}>
        <MaterialIcons color={colors.primary} name={icon} size={22} />
      </View>

      <View style={styles.publicText}>
        <Text style={styles.publicTitle}>{title}</Text>
        <Text style={styles.publicDescription}>{description}</Text>
      </View>

      <MaterialIcons color={colors.textMuted} name="chevron-right" size={24} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: spacing.lg,
  },
  header: {
    gap: spacing.lg,
  },
  logo: {
    alignSelf: "center",
    height: 116,
    width: 136,
  },
  hero: {
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  heroIcon: {
    alignItems: "center",
    backgroundColor: colors.primaryDark,
    borderRadius: radii.md,
    height: 50,
    justifyContent: "center",
    width: 50,
  },
  eyebrow: {
    color: colors.primaryLight,
    fontSize: 12,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  title: {
    color: colors.surface,
    fontSize: 27,
    fontWeight: "900",
    lineHeight: 33,
  },
  subtitle: {
    color: colors.primaryLight,
    fontSize: 15,
    lineHeight: 22,
  },
  actions: {
    gap: spacing.sm,
  },
  publicSection: {
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "900",
  },
  publicAction: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    minHeight: 78,
    padding: spacing.md,
  },
  pressed: {
    opacity: 0.86,
  },
  publicIcon: {
    alignItems: "center",
    backgroundColor: colors.primaryLight,
    borderRadius: radii.md,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  publicText: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  publicTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "900",
  },
  publicDescription: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
});
