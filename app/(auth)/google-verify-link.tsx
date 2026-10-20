import { Href, useRouter } from "expo-router";
import {
  useEffect,
  useRef,
  useState,
} from "react";
import {
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Button } from "@/src/components/Button";
import { Input } from "@/src/components/Input";
import { Loading } from "@/src/components/Loading";
import { Screen } from "@/src/components/Screen";
import { isApiRequestError } from "@/src/lib/api";
import { useSocialAuthStore } from "@/src/store/socialAuthStore";
import {
  colors,
  radii,
  spacing,
} from "@/src/theme/theme";

function formatRemainingTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  return `${minutes}:${remainingSeconds
    .toString()
    .padStart(2, "0")}`;
}

function getResendRetrySeconds(error: unknown) {
  if (
    !isApiRequestError(error) ||
    error.status !== 429
  ) {
    return null;
  }

  const secondsMatch =
    error.message.match(
      /(\d+)\s+segundos?/i,
    );

  if (!secondsMatch) {
    return 60;
  }

  const seconds = Number(secondsMatch[1]);

  return Number.isInteger(seconds) &&
    seconds > 0
    ? seconds
    : 60;
}

export default function GoogleVerifyLinkScreen() {
  const router = useRouter();

  const flow = useSocialAuthStore(
    (state) => state.flow,
  );

  const isLoading = useSocialAuthStore(
    (state) => state.isLoading,
  );

  const verifySocialAccountLink =
    useSocialAuthStore(
      (state) =>
        state.verifySocialAccountLink,
    );

  const resendSocialAccountLinkCode =
    useSocialAuthStore(
      (state) =>
        state.resendSocialAccountLinkCode,
    );

  const cancelSocialAuthentication =
    useSocialAuthStore(
      (state) =>
        state.cancelSocialAuthentication,
    );

  const linkFlow =
    flow?.nextStep ===
    "VERIFY_ACCOUNT_LINK"
      ? flow
      : null;

  const isVerifyingRef = useRef(false);

  const [code, setCode] = useState("");
  const [isResending, setIsResending] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const [notice, setNotice] =
    useState<string | null>(null);

  const [currentTime, setCurrentTime] =
    useState<number | null>(null);

  const [
    retryResendAvailableAt,
    setRetryResendAvailableAt,
  ] = useState<number | null>(null);

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      setCurrentTime(Date.now());
    }, 0);

    const interval = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    const flowIsValid =
      linkFlow &&
      (currentTime === null ||
        linkFlow.expiresAt > currentTime);

    if (
      flowIsValid ||
      isVerifyingRef.current
    ) {
      return;
    }

    void cancelSocialAuthentication().finally(
      () => {
        router.replace("/login");
      },
    );
  }, [
    cancelSocialAuthentication,
    currentTime,
    linkFlow,
    router,
  ]);

  function handleCodeChange(value: string) {
    setCode(
      value
        .replace(/\D/g, "")
        .slice(0, 6),
    );

    setError(null);
    setNotice(null);
  }

  async function handleVerify() {
    setError(null);
    setNotice(null);

    if (!linkFlow) {
      await cancelSocialAuthentication();

      router.replace("/login");

      return;
    }

    if (!/^\d{6}$/.test(code)) {
      setError(
        "Informe o código de vinculação com seis dígitos.",
      );

      return;
    }

    isVerifyingRef.current = true;

    try {
      await verifySocialAccountLink(code);
    } catch (verificationError) {
      isVerifyingRef.current = false;

      const activeFlow =
        useSocialAuthStore.getState().flow;

      if (
        !activeFlow ||
        activeFlow.nextStep !==
          "VERIFY_ACCOUNT_LINK"
      ) {
        await cancelSocialAuthentication();

        router.replace("/login");

        return;
      }

      setError(
        verificationError instanceof Error
          ? verificationError.message
          : "Não foi possível confirmar a vinculação.",
      );

      return;
    }

    router.replace("/" as Href);
  }

  async function handleResend() {
    if (
      !linkFlow ||
      currentTime === null ||
      isLoading ||
      isResending
    ) {
      return;
    }

    const effectiveResendAvailableAt =
      Math.max(
        linkFlow.resendAvailableAt,
        retryResendAvailableAt ?? 0,
      );

    if (
      effectiveResendAvailableAt >
      currentTime
    ) {
      return;
    }

    setError(null);
    setNotice(null);
    setIsResending(true);

    try {
      const result =
        await resendSocialAccountLinkCode();

      setCode("");
      setRetryResendAvailableAt(null);
      setNotice(result.message);
    } catch (resendError) {
      const retrySeconds =
        getResendRetrySeconds(resendError);

      if (retrySeconds) {
        setRetryResendAvailableAt(
          Date.now() +
            retrySeconds * 1000,
        );
      }

      setError(
        resendError instanceof Error
          ? resendError.message
          : "Não foi possível reenviar o código de vinculação.",
      );
    } finally {
      setIsResending(false);
    }
  }

  async function handleCancel() {
    if (isLoading || isResending) {
      return;
    }

    await cancelSocialAuthentication();

    router.replace("/login");
  }

  if (!linkFlow) {
    return (
      <Loading message="Preparando confirmação..." />
    );
  }

  const effectiveResendAvailableAt =
    Math.max(
      linkFlow.resendAvailableAt,
      retryResendAvailableAt ?? 0,
    );

  const remainingSeconds =
    currentTime === null
      ? null
      : Math.max(
          0,
          Math.ceil(
            (effectiveResendAvailableAt -
              currentTime) /
              1000,
          ),
        );

  const expiresInMinutes =
    currentTime === null
      ? null
      : Math.max(
          0,
          Math.ceil(
            (linkFlow.expiresAt -
              currentTime) /
              60000,
          ),
        );

  const isVerifying =
    isLoading && !isResending;

  const isBusy =
    isLoading || isResending;

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.brand}>
          Urbanize
        </Text>

        <Text style={styles.title}>
          Confirme a vinculação
        </Text>

        <Text style={styles.subtitle}>
          Já existe uma conta Urbanize com
          este e-mail. Enviamos um código
          para confirmar que ela pertence a
          você antes de vinculá-la ao login {linkFlow.provider === "APPLE" ? "Apple" : "Google"}.
        </Text>

        <Text
          selectable
          style={styles.email}
        >
          {linkFlow.email}
        </Text>
      </View>

      <View style={styles.form}>
        <Input
          autoComplete="one-time-code"
          editable={!isBusy}
          importantForAutofill="yes"
          keyboardType="number-pad"
          label="Código de vinculação"
          maxLength={6}
          onChangeText={handleCodeChange}
          onSubmitEditing={() =>
            void handleVerify()
          }
          placeholder="000000"
          returnKeyType="done"
          style={styles.codeInput}
          textContentType="oneTimeCode"
          value={code}
        />

        {expiresInMinutes !== null ? (
          <Text style={styles.helper}>
            O código expira em
            aproximadamente{" "}
            {expiresInMinutes} minuto(s).
          </Text>
        ) : null}

        {notice ? (
          <View style={styles.noticeBox}>
            <Text
              style={styles.noticeText}
            >
              {notice}
            </Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBox}>
            <Text
              style={styles.errorText}
            >
              {error}
            </Text>
          </View>
        ) : null}

        <View style={styles.actions}>
          <Button
            disabled={
              code.length !== 6 ||
              isResending
            }
            isLoading={isVerifying}
            onPress={() =>
              void handleVerify()
            }
            title="Confirmar vinculação"
          />

          <Button
            disabled={
              remainingSeconds === null ||
              remainingSeconds > 0 ||
              isLoading ||
              isResending
            }
            isLoading={isResending}
            onPress={() =>
              void handleResend()
            }
            title={
              remainingSeconds === null
                ? "Preparando reenvio..."
                : remainingSeconds > 0
                  ? `Reenviar código em ${formatRemainingTime(
                      remainingSeconds,
                    )}`
                  : "Reenviar código"
            }
            variant="secondary"
          />
        </View>
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>
          Não reconhece esta conta?
        </Text>

        <Button
          disabled={isBusy}
          onPress={() =>
            void handleCancel()
          }
          title="Cancelar e voltar"
          variant="ghost"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.sm,
    marginTop: spacing.xl,
  },
  brand: {
    color: colors.primary,
    fontSize: 18,
    fontWeight: "900",
  },
  title: {
    color: colors.text,
    fontSize: 29,
    fontWeight: "900",
    lineHeight: 36,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 16,
    lineHeight: 23,
  },
  email: {
    color: colors.primaryDark,
    fontSize: 16,
    fontWeight: "800",
  },
  form: {
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  codeInput: {
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: 10,
    textAlign: "center",
  },
  helper: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  noticeBox: {
    backgroundColor:
      colors.successLight,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  noticeText: {
    color: colors.success,
    fontSize: 14,
    lineHeight: 20,
  },
  errorBox: {
    backgroundColor:
      colors.dangerLight,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorText: {
    color: colors.danger,
    fontSize: 14,
    lineHeight: 20,
  },
  actions: {
    gap: spacing.sm,
  },
  footer: {
    alignItems: "center",
    marginTop: "auto",
  },
  footerText: {
    color: colors.textMuted,
    fontSize: 14,
  },
});
