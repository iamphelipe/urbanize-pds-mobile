import { Href, Stack, router, usePathname } from "expo-router";
import { useEffect } from "react";

import { useOnlineStatus } from "@/hooks/useOnlineStatus";

import { Loading } from "@/src/components/Loading";
import { PushNotificationsProvider } from "@/src/providers/PushNotificationsProvider";
import { SupportRealtimeProvider } from "@/src/providers/SupportRealtimeProvider";
import { citizenAddressService } from "@/src/services/citizenAddressService";
import { useAuthStore } from "@/src/store/authStore";
import { colors } from "@/src/theme/theme";

export default function CitizenLayout() {
  const { isSigningOut, status, user } = useAuthStore();
  const pathname = usePathname();
  const isOnline = useOnlineStatus();

  useEffect(() => {
    let isMounted = true;

    async function protectCitizenRoutes() {
      if (status === "loading" || isSigningOut) {
        return;
      }

      if (status === "anonymous") {
        router.replace("/auth-required" as Href);
        return;
      }

      const isAddressSetupRoute = pathname.startsWith("/address-setup");

      if (isAddressSetupRoute || !isOnline) {
        return;
      }

      let address;

      try {
        address = await citizenAddressService.getMyAddress();
      } catch {
        return;
      }

      if (!isMounted) {
        return;
      }

      if (!address) {
        router.replace("/address-setup/map" as Href);
      }
    }

    protectCitizenRoutes();

    return () => {
      isMounted = false;
    };
  }, [isOnline, isSigningOut, pathname, status, user]);

  if (isSigningOut) {
    return <Loading message="Saindo da sua conta..." />;
  }

  if (status !== "authenticated" || !user) {
    return <Loading />;
  }

  return (
    <PushNotificationsProvider>
      <SupportRealtimeProvider>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.surface },
            headerShadowVisible: false,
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
        name="address-setup/map"
        options={{
          title: "Confirmar endereço",
          headerBackVisible: false,
        }}
      />

      <Stack.Screen
        name="address-setup/form"
        options={{
          title: "Preencher endereço",
          headerBackTitle: "Voltar",
        }}
      />

      <Stack.Screen
        name="(tabs)"
        options={{ headerShown: false, title: "Início" }}
      />

      <Stack.Screen
        name="new-request"
        options={{
          title: "Nova solicitação",
          headerBackTitle: "Voltar",
        }}
      />

      <Stack.Screen
        name="request-location-picker"
        options={{
          title: "Escolher local",
          headerBackTitle: "Voltar",
        }}
      />

      <Stack.Screen
        name="notifications"
        options={{
          title: "Notificações",
          headerBackTitle: "Voltar",
        }}
      />

      <Stack.Screen
        name="requests/[id]"
        options={{
          title: "Detalhes",
          headerBackTitle: "Voltar",
        }}
      />

      <Stack.Screen
        name="support/index"
        options={{
          title: "Atendimento e Suporte",
          headerBackTitle: "Voltar",
        }}
      />

      <Stack.Screen
        name="support/new"
        options={{
          title: "Novo atendimento",
          headerBackTitle: "Voltar",
        }}
      />

      <Stack.Screen
        name="support/[id]"
        options={{
          title: "Conversa com o atendimento",
          headerBackTitle: "Voltar",
        }}
      />

      <Stack.Screen
        name="settings"
        options={{
          title: "Configurações",
          headerBackTitle: "Voltar",
        }}
      />

      <Stack.Screen
        name="account-data"
        options={{
          title: "Dados da conta",
          headerBackTitle: "Voltar",
        }}
      />

      <Stack.Screen
        name="change-email"
        options={{
          title: "Alterar e-mail",
          headerBackTitle: "Voltar",
        }}
      />

      <Stack.Screen
        name="account-deletion"
        options={{
          title: "Excluir conta",
          headerBackTitle: "Voltar",
        }}
      />
        </Stack>
      </SupportRealtimeProvider>
    </PushNotificationsProvider>
  );
}
