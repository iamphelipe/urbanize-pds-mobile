import { MaterialIcons } from "@expo/vector-icons";
import { Href, router } from "expo-router";
import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/src/components/Button";
import { Screen } from "@/src/components/Screen";
import { useAuthStore } from "@/src/store/authStore";
import { colors, radii, spacing } from "@/src/theme/theme";

export default function AuthRequiredScreen() {
  const authStatus = useAuthStore((state) => state.status);

  useEffect(() => {
    if (authStatus === "authenticated") {
      router.replace("/home" as Href);
    }
  }, [authStatus]);

  return (
    <Screen>
      <View style={styles.container}>
        <View style={styles.icon}>
          <MaterialIcons color={colors.primary} name="lock" size={34} />
        </View>

        <View style={styles.text}>
          <Text style={styles.title}>Entre para continuar</Text>
          <Text style={styles.description}>
            Para enviar ou acompanhar uma solicitação, você precisa estar conectado ao Urbanize.
          </Text>
        </View>

        <View style={styles.actions}>
          <Button
            onPress={() => router.push("/login" as Href)}
            title="Entrar"
          />
          <Button
            onPress={() => router.push("/register" as Href)}
            title="Criar conta"
            variant="secondary"
          />
          <Button
            onPress={() => router.replace("/" as Href)}
            title="Agora não"
            variant="ghost"
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.lg,
    padding: spacing.lg,
  },
  icon: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: colors.primaryLight,
    borderRadius: radii.lg,
    height: 62,
    justifyContent: "center",
    width: 62,
  },
  text: {
    gap: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: 26,
    fontWeight: "900",
    lineHeight: 32,
  },
  description: {
    color: colors.textMuted,
    fontSize: 16,
    lineHeight: 23,
  },
  actions: {
    gap: spacing.sm,
  },
});
