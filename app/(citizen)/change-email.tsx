import { MaterialIcons } from '@expo/vector-icons';
import { Href, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/src/components/Button';
import { Input } from '@/src/components/Input';
import { Screen } from '@/src/components/Screen';
import { isApiRequestError } from '@/src/lib/api';
import { citizenProfileService } from '@/src/services/citizenProfileService';
import { useAuthStore } from '@/src/store/authStore';
import { colors, radii, spacing } from '@/src/theme/theme';

type EmailChangeStep = 'email' | 'code' | 'success';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function formatRemainingTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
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

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function getEmailValidationError(
  value: string,
  currentEmail?: string,
) {
  const cleanEmail = normalizeEmail(value);
  const normalizedCurrentEmail = normalizeEmail(currentEmail ?? '');

  if (!EMAIL_PATTERN.test(cleanEmail)) {
    return 'Informe um e-mail válido.';
  }

  if (cleanEmail === normalizedCurrentEmail) {
    return 'Informe um e-mail diferente do atual.';
  }

  return null;
}

export default function ChangeEmailScreen() {
  const user = useAuthStore((state) => state.user);
  const updateUser = useAuthStore((state) => state.updateUser);

  const [step, setStep] = useState<EmailChangeStep>('email');
  const [email, setEmail] = useState('');
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [confirmedEmail, setConfirmedEmail] = useState('');
  const [code, setCode] = useState('');
  const [expiresInSeconds, setExpiresInSeconds] = useState(10 * 60);
  const [resendAvailableAt, setResendAvailableAt] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isRequesting, setIsRequesting] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const isMountedRef = useRef(true);
  const isConfirmingCodeRef = useRef(false);
  const isRequestingCodeRef = useRef(false);
  const isResendingCodeRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (step !== 'code') {
      return;
    }

    function updateRemainingTime() {
      setRemainingSeconds(
        Math.max(
          0,
          Math.ceil((resendAvailableAt - Date.now()) / 1000),
        ),
      );
    }

    updateRemainingTime();

    const interval = setInterval(updateRemainingTime, 1000);

    return () => clearInterval(interval);
  }, [resendAvailableAt, step]);

  const currentEmail = user?.email ?? '';
  const normalizedEmail = normalizeEmail(email);
  const emailValidationError = getEmailValidationError(
    email,
    currentEmail,
  );
  const isBusy = isRequesting || isConfirming;
  const expirationMinutes = Math.max(
    1,
    Math.ceil(expiresInSeconds / 60),
  );

  function handleEmailChange(value: string) {
    setEmail(value);
    setError(null);
    setNotice(null);
    setSyncWarning(null);
  }

  function handleCodeChange(value: string) {
    setCode(value.replace(/\D/g, '').slice(0, 6));
    setError(null);
    setNotice(null);
    setSyncWarning(null);
  }

  async function requestCode(nextEmail: string) {
    return citizenProfileService.requestEmailChange({
      email: nextEmail,
    });
  }

  async function handleRequestCode() {
    if (
      isRequestingCodeRef.current ||
      isResendingCodeRef.current ||
      isConfirmingCodeRef.current
    ) {
      return;
    }

    setError(null);
    setNotice(null);
    setSyncWarning(null);

    if (!currentEmail) {
      setError('Não foi possível identificar seu e-mail atual.');
      return;
    }

    if (emailValidationError) {
      setError(emailValidationError);
      return;
    }

    isRequestingCodeRef.current = true;

    try {
      setIsRequesting(true);
      const result = await requestCode(normalizedEmail);

      if (!isMountedRef.current) {
        return;
      }

      setSubmittedEmail(result.email);
      setEmail(result.email);
      setCode('');
      setExpiresInSeconds(result.expiresInSeconds);
      setResendAvailableAt(
        Date.now() + result.resendAvailableInSeconds * 1000,
      );
      setStep('code');
      setNotice(result.message);
    } catch (requestError) {
      if (!isMountedRef.current) {
        return;
      }

      const retrySeconds = getResendRetrySeconds(requestError);

      if (retrySeconds) {
        setResendAvailableAt(Date.now() + retrySeconds * 1000);
      }

      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Não foi possível enviar o código.',
      );
    } finally {
      isRequestingCodeRef.current = false;

      if (isMountedRef.current) {
        setIsRequesting(false);
      }
    }
  }

  async function handleResend() {
    if (
      !submittedEmail ||
      remainingSeconds > 0 ||
      isRequesting ||
      isConfirming
    ) {
      return;
    }

    if (
      isRequestingCodeRef.current ||
      isResendingCodeRef.current ||
      isConfirmingCodeRef.current
    ) {
      return;
    }

    setError(null);
    setNotice(null);
    setSyncWarning(null);

    isResendingCodeRef.current = true;

    try {
      setIsRequesting(true);
      const result = await requestCode(submittedEmail);

      if (!isMountedRef.current) {
        return;
      }

      setSubmittedEmail(result.email);
      setEmail(result.email);
      setCode('');
      setExpiresInSeconds(result.expiresInSeconds);
      setResendAvailableAt(
        Date.now() + result.resendAvailableInSeconds * 1000,
      );
      setStep('code');
      setNotice(result.message);
    } catch (resendError) {
      if (!isMountedRef.current) {
        return;
      }

      const retrySeconds = getResendRetrySeconds(resendError);

      if (retrySeconds) {
        setResendAvailableAt(Date.now() + retrySeconds * 1000);
      }

      setError(
        resendError instanceof Error
          ? resendError.message
          : 'Não foi possível reenviar o código.',
      );
    } finally {
      isResendingCodeRef.current = false;

      if (isMountedRef.current) {
        setIsRequesting(false);
      }
    }
  }

  async function handleConfirm() {
    let backendConfirmed = false;

    if (
      isRequestingCodeRef.current ||
      isResendingCodeRef.current ||
      isConfirmingCodeRef.current
    ) {
      return;
    }

    setError(null);
    setNotice(null);
    setSyncWarning(null);

    if (!/^\d{6}$/.test(code)) {
      setError('Informe o código de confirmação com seis dígitos.');
      return;
    }

    isConfirmingCodeRef.current = true;

    try {
      setIsConfirming(true);

      const result =
        await citizenProfileService.confirmEmailChange({
          code,
        });

      backendConfirmed = true;

      if (isMountedRef.current) {
        setConfirmedEmail(result.email);
        setStep('success');
        setNotice(result.message);
        setIsConfirming(false);
      }

      await updateUser({
        email: result.email,
      });
    } catch (confirmationError) {
      if (!isMountedRef.current) {
        return;
      }

      if (backendConfirmed) {
        setSyncWarning(
          'E-mail atualizado no servidor, mas não foi possível atualizar os dados salvos neste dispositivo.',
        );
        return;
      }

      setError(
        confirmationError instanceof Error
          ? confirmationError.message
          : 'Não foi possível confirmar a alteração de e-mail.',
      );
    } finally {
      isConfirmingCodeRef.current = false;

      if (isMountedRef.current) {
        setIsConfirming(false);
      }
    }
  }

  function handleEditEmail() {
    if (isBusy) {
      return;
    }

    setStep('email');
    setError(null);
    setNotice(null);
    setSyncWarning(null);
  }

  function handleReturnToAccountData() {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace('/account-data' as Href);
  }

  return (
    <Screen>
      <View style={styles.container}>
        {step === 'email' ? (
          <>
            <View style={styles.header}>
              <Text style={styles.title}>Informe o novo e-mail</Text>
              <Text style={styles.description}>
                Vamos enviar um código para confirmar o novo endereço.
              </Text>
            </View>

            <View style={styles.currentEmailBox}>
              <Text style={styles.label}>E-mail atual</Text>
              <Text selectable style={styles.currentEmail}>
                {currentEmail || 'Não informado'}
              </Text>
            </View>

            <View style={styles.form}>
              <Input
                autoCapitalize="none"
                autoComplete="email"
                editable={!isRequesting}
                error={
                  email ? (emailValidationError ?? undefined) : undefined
                }
                keyboardType="email-address"
                label="Novo e-mail"
                onChangeText={handleEmailChange}
                onSubmitEditing={() => void handleRequestCode()}
                placeholder="voce@email.com"
                returnKeyType="send"
                value={email}
              />

              {error ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              <Button
                disabled={!email || Boolean(emailValidationError)}
                isLoading={isRequesting}
                onPress={() => void handleRequestCode()}
                title="Enviar código"
              />
            </View>
          </>
        ) : null}

        {step === 'code' ? (
          <>
            <View style={styles.header}>
              <Text style={styles.title}>Confirme o código</Text>
              <Text style={styles.description}>
                Enviamos um código de seis dígitos para:
              </Text>
              <Text selectable style={styles.emailHighlight}>
                {submittedEmail}
              </Text>
            </View>

            <View style={styles.form}>
              <Input
                autoComplete="one-time-code"
                editable={!isBusy}
                importantForAutofill="yes"
                keyboardType="number-pad"
                label="Código de confirmação"
                maxLength={6}
                onChangeText={handleCodeChange}
                onSubmitEditing={() => void handleConfirm()}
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
                  disabled={code.length !== 6 || isRequesting}
                  isLoading={isConfirming}
                  onPress={() => void handleConfirm()}
                  title="Confirmar alteração"
                />

                <Button
                  disabled={
                    remainingSeconds > 0 ||
                    isRequesting ||
                    isConfirming
                  }
                  isLoading={isRequesting}
                  onPress={() => void handleResend()}
                  title={
                    remainingSeconds > 0
                      ? `Reenviar código em ${formatRemainingTime(remainingSeconds)}`
                      : 'Reenviar código'
                  }
                  variant="secondary"
                />

                <Button
                  disabled={isBusy}
                  onPress={handleEditEmail}
                  title="Corrigir e-mail"
                  variant="ghost"
                />
              </View>
            </View>
          </>
        ) : null}

        {step === 'success' ? (
          <View style={styles.successState}>
            <View style={styles.successIcon}>
              <MaterialIcons
                color={colors.success}
                name="check-circle"
                size={42}
              />
            </View>

            <Text style={styles.successTitle}>E-mail atualizado</Text>
            <Text selectable style={styles.successEmail}>
              {confirmedEmail}
            </Text>
            <Text style={styles.successDescription}>
              Sua sessão permanece ativa neste dispositivo.
            </Text>

            {notice ? (
              <View style={styles.noticeBox}>
                <Text style={styles.noticeText}>{notice}</Text>
              </View>
            ) : null}

            {syncWarning ? (
              <View style={styles.warningBox}>
                <Text style={styles.warningText}>{syncWarning}</Text>
              </View>
            ) : null}

            <Button
              onPress={handleReturnToAccountData}
              title="Voltar aos dados da conta"
            />
          </View>
        ) : null}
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
    gap: spacing.xs,
    marginTop: 0,
  },
  title: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '900',
    lineHeight: 28,
  },
  description: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  currentEmailBox: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.md,
  },
  label: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  currentEmail: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
  },
  emailHighlight: {
    color: colors.primaryDark,
    fontSize: 15,
    fontWeight: '900',
  },
  form: {
    gap: spacing.md,
  },
  helper: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  codeInput: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 10,
    textAlign: 'center',
  },
  actions: {
    gap: spacing.sm,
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
  warningBox: {
    backgroundColor: colors.infoLight,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  warningText: {
    color: colors.info,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  successState: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.md,
    marginTop: spacing.md,
    padding: spacing.lg,
  },
  successIcon: {
    alignItems: 'center',
    backgroundColor: colors.successLight,
    borderRadius: 24,
    height: 58,
    justifyContent: 'center',
    width: 58,
  },
  successTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '900',
    lineHeight: 28,
    textAlign: 'center',
  },
  successEmail: {
    color: colors.primaryDark,
    fontSize: 16,
    fontWeight: '900',
    textAlign: 'center',
  },
  successDescription: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
