import { Stack } from "expo-router";

import { colors } from "@/src/theme/theme";

export default function LegalLayout() {
  return (
    <Stack
      screenOptions={{
        headerBackTitle: "Voltar",
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerTitleStyle: {
          color: colors.text,
          fontSize: 16,
          fontWeight: "900",
        },
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen
        name="about-urbanize"
        options={{ title: "Sobre o Urbanize" }}
      />

      <Stack.Screen
        name="terms-of-use"
        options={{
          title: "Termos de Uso",
        }}
      />

      <Stack.Screen
        name="privacy-policy"
        options={{
          title: "Política de Privacidade",
        }}
      />
    </Stack>
  );
}
