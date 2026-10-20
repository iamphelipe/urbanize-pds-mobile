import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { isApiRequestError } from "@/src/lib/api";

import { Button } from "@/src/components/Button";
import { Input } from "@/src/components/Input";
import { Screen } from "@/src/components/Screen";
import { authService } from "@/src/services/authService";
import { useAuthStore } from "@/src/store/authStore";
import { colors, radii, spacing } from "@/src/theme/theme";

type VerificationRouteParams = {
  email?: string | string[];
  expiresInSeconds?: string | string[];
  resendAvailableInSeconds?: string | string[];
};

function getSingleParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function parsePositiveSeconds(
  value: string | string[] | undefined,
  fallback: number,
) {
  const parsed = Number(getSingleParam(value));

  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function parseNonNegativeSeconds(
  value: string | string[] | undefined,
  fallback: number,
) {
  const parsed = Number(getSingleParam(value));

  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

function formatRemainingTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
}

function getResendRetrySeconds(error: unknown) {
  if (!isApiRequestError(error) || error.status !== 429) {
    return null;
  }

  const secondsMatch = error.message.match(/(\d+)\s+segundos?/i);

  if (!secondsMatch) {
    return 60;
  }

  const seconds = Number(secondsMatch[1]);

  return Number.isInteger(seconds) && seconds > 0 ? seconds : 60;
}

export default function VerifyEmailScreen() {
  const router = useRouter();

  const params = useLocalSearchParams<VerificationRouteParams>();

  const verifyEmail = useAuthStore((state) => state.verifyEmail);

  const isVerifying = useAuthStore((state) => state.isLoading);

  const email = getSingleParam(params.email).trim().toLowerCase();

  const expiresInSeconds = parsePositiveSeconds(
    params.expiresInSeconds,
    10 * 60,
  );

  const initialResendSeconds = parseNonNegativeSeconds(
    params.resendAvailableInSeconds,
    60,
  );

  const [code, setCode] = useState("");
  const [isResending, setIsResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [resendAvailableAt, setResendAvailableAt] = useState(
    () => Date.now() + initialResendSeconds * 1000,
  );

  const [remainingSeconds, setRemainingSeconds] =
    useState(initialResendSeconds);

  useEffect(() => {
    function updateRemainingTime() {
      setRemainingSeconds(
        Math.max(0, Math.ceil((resendAvailableAt - Date.now()) / 1000)),
      );
    }

    updateRemainingTime();

    const interval = setInterval(updateRemainingTime, 1000);

    return () => clearInterval(interval);
  }, [resendAvailableAt]);

  function handleCodeChange(value: string) {
    setCode(value.replace(/\D/g, "").slice(0, 6));
    setError(null);
    setNotice(null);
  }

  async function handleVerify() {
    setError(null);
    setNotice(null);

    if (!email) {
      setError("E-mail de verificação ausente. Volte ao cadastro.");
      return;
    }

    if (!/^\d{6}$/.test(code)) {
      setError("Informe o código de verificação com seis dígitos.");
      return;
    }

    try {
      await verifyEmail({
        email,
        code,
      });

      router.replace("/address-setup/map");
    } catch (verificationError) {
      setError(
        verificationError instanceof Error
          ? verificationError.message
          : "Não foi possível confirmar seu e-mail.",
      );
    }
  }

  async function handleResend() {
    if (!email || remainingSeconds > 0 || isResending || isVerifying) {
      return;
    }

    setError(null);
    setNotice(null);
    setIsResending(true);

    try {
      const result = await authService.resendVerificationCode({
        email,
      });

      setCode("");
      setResendAvailableAt(Date.now() + result.resendAvailableInSeconds * 1000);
      setNotice(result.message);
    } catch (resendError) {
      const retrySeconds = getResendRetrySeconds(resendError);

      if (retrySeconds) {
        setResendAvailableAt(Date.now() + retrySeconds * 1000);
      }

      setError(
        resendError instanceof Error
          ? resendError.message
          : "Não foi possível reenviar o código.",
      );
    } finally {
      setIsResending(false);
    }
  }

  const isBusy = isVerifying || isResending;
  const expirationMinutes = Math.max(1, Math.ceil(expiresInSeconds / 60));

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.brand}>Urbanize</Text>

        <Text style={styles.title}>Confirme seu e-mail</Text>

        <Text style={styles.subtitle}>
          Enviamos um código de seis dígitos para:
        </Text>

        <Text selectable style={styles.email}>
          {email || "E-mail não informado"}
        </Text>
      </View>

      <View style={styles.form}>
        <Input
          autoComplete="one-time-code"
          editable={!isBusy}
          importantForAutofill="yes"
          keyboardType="number-pad"
          label="Código de verificação"
          maxLength={6}
          onChangeText={handleCodeChange}
          onSubmitEditing={() => void handleVerify()}
          placeholder="000000"
          returnKeyType="done"
          style={styles.codeInput}
          textContentType="oneTimeCode"
          value={code}
        />

        <Text style={styles.helper}>
          O código expira em até {expirationMinutes} minutos após o envio.
        </Text>

        {notice ? (
          <View style={styles.noticeBox}>
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.actions}>
          <Button
            disabled={code.length !== 6 || isResending}
            isLoading={isVerifying}
            onPress={() => void handleVerify()}
            title="Confirmar e-mail"
          />

          <Button
            disabled={
              remainingSeconds > 0 || isVerifying || isResending || !email
            }
            isLoading={isResending}
            onPress={() => void handleResend()}
            title={
              remainingSeconds > 0
                ? `Reenviar código em ${formatRemainingTime(remainingSeconds)}`
                : "Reenviar código"
            }
            variant="secondary"
          />
        </View>
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>Digitou o e-mail errado?</Text>

        <Button
          disabled={isBusy}
          onPress={() => router.replace("/register")}
          title="Voltar ao cadastro"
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
    backgroundColor: colors.successLight,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  noticeText: {
    color: colors.success,
    fontSize: 14,
    lineHeight: 20,
  },
  errorBox: {
    backgroundColor: colors.dangerLight,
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
