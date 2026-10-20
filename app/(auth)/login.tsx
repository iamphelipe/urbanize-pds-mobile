import {
  Href,
  Link,
  useRouter,
} from "expo-router";
import { useEffect, useState } from "react";
import * as AppleAuthentication from "expo-apple-authentication";
import { isAppleSignInCancelledError } from "@/src/services/appleSignInService";
import type { SocialAuthProvider } from "@/src/types";
import {
  Image,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  GoogleSignInButton,
  isErrorWithCode,
  statusCodes,
} from "react-native-nitro-google-signin";

import { AccountDeletionScheduledModal } from "@/src/components/AccountDeletionScheduledModal";
import { Button } from "@/src/components/Button";
import { Input } from "@/src/components/Input";
import { Screen } from "@/src/components/Screen";
import { PlatformDisclosure } from "@/src/components/PlatformDisclosure";
import { isApiRequestError } from "@/src/lib/api";
import {
  isGoogleSignInCancelledError,
} from "@/src/services/googleSignInService";
import { useAccountDeletionNoticeStore } from "@/src/store/accountDeletionNoticeStore";
import { useAuthStore } from "@/src/store/authStore";
import { useSocialAuthStore } from "@/src/store/socialAuthStore";
import {
  colors,
  spacing,
} from "@/src/theme/theme";

function getLoginErrorMessage(error: unknown) {
  if (
    isApiRequestError(error) &&
    error.status === 401
  ) {
    return "E-mail ou senha inválidos.";
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Não foi possível entrar.";
}

function getGoogleLoginErrorMessage(
  error: unknown,
) {
  if (isErrorWithCode(error)) {
    switch (error.code) {
      case statusCodes
        .PLAY_SERVICES_NOT_AVAILABLE:
        return "Atualize o Google Play Services para entrar com Google.";

      case statusCodes.DEVELOPER_ERROR:
        return "O login com Google não está configurado corretamente neste aplicativo.";

      case statusCodes.IN_PROGRESS:
        return "Já existe uma tentativa de login com Google em andamento.";

      case statusCodes.ONE_TAP_START_FAILED:
        return "Não foi possível abrir o login com Google. Tente novamente.";

      default:
        return "Não foi possível entrar com Google.";
    }
  }

  if (isApiRequestError(error)) {
    return error.message;
  }

  return "Não foi possível entrar com Google.";
}

function isEmailVerificationRequired(
  error: unknown,
) {
  return (
    isApiRequestError(error) &&
    error.status === 403 &&
    error.message
      .toLocaleLowerCase("pt-BR")
      .includes(
        "e-mail ainda não verificado",
      )
  );
}

export default function LoginScreen() {
  const router = useRouter();

  const signIn = useAuthStore(
    (state) => state.signIn,
  );

  const isPasswordLoading = useAuthStore(
    (state) => state.isLoading,
  );

  const startSocialAuthentication =
    useSocialAuthStore(
      (state) =>
        state.startSocialAuthentication,
    );

  const isGoogleLoading =
    useSocialAuthStore(
      (state) => state.isLoading,
    );

  const accountDeletionNotice =
    useAccountDeletionNoticeStore(
      (state) => state.notice,
    );

  const clearAccountDeletionNotice =
    useAccountDeletionNoticeStore(
      (state) => state.clearNotice,
    );

  const [email, setEmail] =
    useState("");

  const [password, setPassword] =
    useState("");

  const [error, setError] =
    useState<string | null>(null);

  const [isAppleAvailable, setIsAppleAvailable] = useState(false);
  const [activeProvider, setActiveProvider] = useState<SocialAuthProvider | null>(null);

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    let mounted = true;
    void AppleAuthentication.isAvailableAsync().then(value => {
      if (mounted) setIsAppleAvailable(value);
    }).catch(() => undefined);
    return () => { mounted = false; };
  }, []);

  const isBusy =
    isPasswordLoading || isGoogleLoading;

  async function handleSubmit() {
    if (isGoogleLoading) {
      return;
    }

    setError(null);

    const normalizedEmail =
      email.trim().toLowerCase();

    try {
      await signIn({
        email: normalizedEmail,
        password,
      });
    } catch (signInError) {
      if (
        normalizedEmail &&
        isEmailVerificationRequired(
          signInError,
        )
      ) {
        router.push({
          pathname: "/verify-email",
          params: {
            email: normalizedEmail,
            expiresInSeconds: "600",
            resendAvailableInSeconds: "0",
          },
        });

        return;
      }

      setError(
        getLoginErrorMessage(signInError),
      );
    }
  }

  async function handleSocialSignIn(provider: SocialAuthProvider) {
    if (isBusy) {
      return;
    }

    setError(null);
    setActiveProvider(provider);

    try {
      const nextStep =
        await startSocialAuthentication(provider);

      switch (nextStep) {
        case "COMPLETE_REGISTRATION":
          router.push(
            "/google-complete-registration" as Href,
          );
          return;

        case "VERIFY_ACCOUNT_LINK":
          router.push(
            "/google-verify-link" as Href,
          );
          return;

        case "AUTHENTICATED":
          return;
      }
    } catch (googleError) {
      if (
        isGoogleSignInCancelledError(
          googleError,
        ) || isAppleSignInCancelledError(googleError)
      ) {
        return;
      }

      setError(
        provider === "APPLE"
          ? (googleError instanceof Error ? googleError.message : "Não foi possível entrar com Apple.")
          : getGoogleLoginErrorMessage(googleError),
      );
    } finally {
      setActiveProvider(null);
    }
  }

  return (
    <Screen>
      <View style={styles.header}>
        <Image
          accessibilityLabel="Urbanize — Sistema de Gestão Urbana"
          resizeMode="contain"
          source={require("../../assets/images/urbanize-logo-login.png")}
          style={styles.logo}
        />

        <Text style={styles.title}>
          Acompanhe sua cidade mais de perto
        </Text>

        <Text style={styles.subtitle}>
          Entre para abrir e acompanhar
          solicitações urbanas.
        </Text>
      </View>

      <PlatformDisclosure />

      <View style={styles.form}>
        <Input
          autoCapitalize="none"
          autoComplete="email"
          editable={!isBusy}
          keyboardType="email-address"
          label="E-mail"
          onChangeText={setEmail}
          placeholder="voce@email.com"
          value={email}
        />

        <Input
          autoCapitalize="none"
          autoComplete="current-password"
          autoCorrect={false}
          editable={!isBusy}
          label="Senha"
          onChangeText={setPassword}
          onSubmitEditing={() =>
            void handleSubmit()
          }
          placeholder="Sua senha"
          returnKeyType="done"
          secureTextEntry
          showPasswordToggle
          value={password}
        />

        <Link
          href={"/password-recovery" as Href}
          style={styles.forgotPasswordLink}
        >
          Esqueci minha senha
        </Link>

        <Button
          disabled={isGoogleLoading}
          isLoading={isPasswordLoading}
          onPress={() =>
            void handleSubmit()
          }
          title="Entrar"
        />

        <View style={styles.divider}>
          <View style={styles.dividerLine} />

          <Text style={styles.dividerText}>
            ou
          </Text>

          <View style={styles.dividerLine} />
        </View>

        <GoogleSignInButton
          accessibilityLabel="Entrar com Google"
          colorScheme="light"
          contentAlignment="center"
          disabled={isBusy}
          loading={isGoogleLoading && activeProvider === "GOOGLE"}
          onPress={() => void handleSocialSignIn("GOOGLE")}
          signInBehavior="none"
          size="wide"
          style={styles.googleButton}
        />

        {isAppleAvailable ? (
          <View pointerEvents={isBusy ? "none" : "auto"} accessibilityState={{ disabled: isBusy, busy: isGoogleLoading && activeProvider === "APPLE" }}>
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={8}
              style={styles.appleButton}
              onPress={() => void handleSocialSignIn("APPLE")}
            />
          </View>
        ) : null}

        {error ? (
          <Text style={styles.error}>
            {error}
          </Text>
        ) : null}
      </View>

      <Text style={styles.footer}>
        Ainda não tem conta?{" "}
        <Link
          href={"/register" as Href}
          style={styles.link}
        >
          Criar cadastro
        </Link>
      </Text>

      <Link
        href={"/" as Href}
        style={styles.visitorLink}
      >
        Continuar como visitante
      </Link>

      <AccountDeletionScheduledModal
        onClose={
          clearAccountDeletionNotice
        }
        recoveryPeriodDays={
          accountDeletionNotice
            ?.recoveryPeriodDays ?? 7
        }
        scheduledFor={
          accountDeletionNotice
            ?.scheduledFor ?? null
        }
        visible={Boolean(
          accountDeletionNotice,
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.sm,
  },
  logo: {
    alignSelf: "center",
    height: 125,
    marginBottom: spacing.xs,
    width: 140,
  },
  title: {
    color: colors.text,
    fontSize: 30,
    fontWeight: "900",
    lineHeight: 36,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 16,
    lineHeight: 23,
  },
  form: {
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  forgotPasswordLink: {
    alignSelf: "flex-end",
    color: colors.primary,
    fontSize: 14,
    fontWeight: "800",
  },
  divider: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
  },
  dividerLine: {
    backgroundColor: colors.border,
    flex: 1,
    height: 1,
  },
  dividerText: {
    color: colors.textMuted,
    fontSize: 14,
  },
  appleButton: {
    alignSelf: "center",
    width: 312,
    maxWidth: "100%",
    height: 48,
  },
  googleButton: {
    alignSelf: "center",
  },
  error: {
    color: colors.danger,
    fontSize: 14,
    lineHeight: 20,
  },
  footer: {
    color: colors.textMuted,
    fontSize: 15,
    marginTop: "auto",
    textAlign: "center",
  },
  visitorLink: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: "800",
    marginTop: spacing.md,
    textAlign: "center",
  },
  link: {
    color: colors.primary,
    fontWeight: "800",
  },
});
