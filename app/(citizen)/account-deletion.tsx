import { MaterialIcons } from '@expo/vector-icons';
import { Href, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/src/components/Button';
import { ConfirmModal } from '@/src/components/ConfirmModal';
import { Input } from '@/src/components/Input';
import { Screen } from '@/src/components/Screen';
import { isApiRequestError } from '@/src/lib/api';
import { citizenAccountDeletionService } from '@/src/services/citizenAccountDeletionService';
import { useAccountDeletionNoticeStore } from '@/src/store/accountDeletionNoticeStore';
import { useAuthStore } from '@/src/store/authStore';
import { colors, radii, spacing } from '@/src/theme/theme';

type DeletionStep = 'overview' | 'code';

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

export default function AccountDeletionScreen() {
  const user = useAuthStore((state) => state.user);
  const signOut = useAuthStore((state) => state.signOut);
  const showScheduledNotice = useAccountDeletionNoticeStore(
    (state) => state.showNotice,
  );

  const [step, setStep] = useState<DeletionStep>('overview');
  const [code, setCode] = useState('');
  const [expiresInSeconds, setExpiresInSeconds] = useState(10 * 60);
  const [resendAvailableAt, setResendAvailableAt] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isRequesting, setIsRequesting] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isConfirmationVisible, setIsConfirmationVisible] =
    useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  function handleCodeChange(value: string) {
    setCode(value.replace(/\D/g, '').slice(0, 6));
    setError(null);
    setNotice(null);
  }

  async function handleRequestCode() {
    if (isRequesting || isConfirming) {
      return;
    }

    setError(null);
    setNotice(null);
    setIsRequesting(true);

    try {
      const result =
        await citizenAccountDeletionService.requestCode();

      setStep('code');
      setCode('');
      setExpiresInSeconds(result.expiresInSeconds);
      setResendAvailableAt(
        Date.now() + result.resendAvailableInSeconds * 1000,
      );
      setNotice(result.message);
    } catch (requestError) {
      const retrySeconds = getResendRetrySeconds(requestError);

      if (retrySeconds && step === 'code') {
        setResendAvailableAt(
          Date.now() + retrySeconds * 1000,
        );
      }

      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Não foi possível enviar o código de exclusão.',
      );
    } finally {
      setIsRequesting(false);
    }
  }

  function handleOpenConfirmation() {
    setError(null);
    setNotice(null);

    if (!/^\d{6}$/.test(code)) {
      setError('Informe o código de confirmação com seis dígitos.');
      return;
    }

    setIsConfirmationVisible(true);
  }

  async function handleConfirmDeletion() {
    setIsConfirmationVisible(false);
    setError(null);
    setNotice(null);
    setIsConfirming(true);

    try {
      const result = await citizenAccountDeletionService.confirm(code);

      showScheduledNotice({
        recoveryPeriodDays: result.recoveryPeriodDays,
        scheduledFor: result.scheduledFor,
      });

      const signOutPromise = signOut();

      router.replace('/' as Href);
      await signOutPromise;
    } catch (confirmationError) {
      setError(
        confirmationError instanceof Error
          ? confirmationError.message
          : 'Não foi possível confirmar a exclusão da conta.',
      );
      setIsConfirming(false);
    }
  }

  const expirationMinutes = Math.max(
    1,
    Math.ceil(expiresInSeconds / 60),
  );

  return (
    <Screen>
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerIcon}>
            <MaterialIcons
              color={colors.danger}
              name="delete-forever"
              size={32}
            />
          </View>

          <Text style={styles.eyebrow}>Segurança da conta</Text>
          <Text style={styles.title}>Excluir sua conta?</Text>

          <Text style={styles.description}>
            Esta ação inicia um período de recuperação antes da
            exclusão definitiva dos seus dados.
          </Text>
        </View>

        {step === 'overview' ? (
          <>
            <View style={styles.warningBox}>
              <MaterialIcons
                color={colors.warning}
                name="warning-amber"
                size={24}
              />

              <View style={styles.warningContent}>
                <Text style={styles.warningTitle}>
                  Leia antes de continuar
                </Text>
                <Text style={styles.warningText}>
                  A conta será bloqueada somente após você informar o
                  código enviado ao seu e-mail e confirmar a exclusão.
                </Text>
              </View>
            </View>

            <View style={styles.detailsCard}>
              <DeletionDetail
                icon="lock-clock"
                text="Após a confirmação, sua conta será bloqueada imediatamente."
                title="Bloqueio imediato"
              />

              <View style={styles.divider} />

              <DeletionDetail
                icon="mark-email-read"
                text="Durante sete dias, você poderá cancelar a exclusão pelo link enviado ao seu e-mail."
                title="Período de recuperação"
              />

              <View style={styles.divider} />

              <DeletionDetail
                icon="person-remove"
                text="Ao fim do prazo, seus dados pessoais serão excluídos definitivamente."
                title="Exclusão definitiva"
              />
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <View style={styles.actions}>
              <Button
                isLoading={isRequesting}
                onPress={() => void handleRequestCode()}
                title="Enviar código de confirmação"
              />

              <Button
                disabled={isRequesting}
                onPress={() => router.back()}
                title="Agora não"
                variant="ghost"
              />
            </View>
          </>
        ) : (
          <>
            <View style={styles.emailCard}>
              <Text style={styles.emailLabel}>
                Código enviado para
              </Text>
              <Text selectable style={styles.email}>
                {user?.email ?? 'seu e-mail cadastrado'}
              </Text>
            </View>

            <View style={styles.codeForm}>
              <Input
                autoComplete="one-time-code"
                editable={!isRequesting && !isConfirming}
                importantForAutofill="yes"
                keyboardType="number-pad"
                label="Código de confirmação"
                maxLength={6}
                onChangeText={handleCodeChange}
                onSubmitEditing={handleOpenConfirmation}
                placeholder="000000"
                returnKeyType="done"
                style={styles.codeInput}
                textContentType="oneTimeCode"
                value={code}
              />

              <Text style={styles.helper}>
                O código expira em até {expirationMinutes} minutos após
                cada envio.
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
                  onPress={handleOpenConfirmation}
                  title="Confirmar exclusão"
                />

                <Button
                  disabled={
                    remainingSeconds > 0 ||
                    isRequesting ||
                    isConfirming
                  }
                  isLoading={isRequesting}
                  onPress={() => void handleRequestCode()}
                  title={
                    remainingSeconds > 0
                      ? `Reenviar código em ${formatRemainingTime(remainingSeconds)}`
                      : 'Reenviar código'
                  }
                  variant="secondary"
                />

                <Button
                  disabled={isRequesting || isConfirming}
                  onPress={() => router.back()}
                  title="Cancelar"
                  variant="ghost"
                />
              </View>
            </View>
          </>
        )}
      </View>

      <ConfirmModal
        cancelLabel="Voltar"
        confirmLabel="Bloquear e excluir"
        description="Sua conta será bloqueada imediatamente. Você terá sete dias para reativá-la pelo link enviado ao seu e-mail."
        onCancel={() => setIsConfirmationVisible(false)}
        onConfirm={() => void handleConfirmDeletion()}
        title="Confirmar exclusão da conta?"
        visible={isConfirmationVisible}
      />
    </Screen>
  );
}

type DeletionDetailProps = {
  icon: keyof typeof MaterialIcons.glyphMap;
  text: string;
  title: string;
};

function DeletionDetail({
  icon,
  text,
  title,
}: DeletionDetailProps) {
  return (
    <View style={styles.detailRow}>
      <View style={styles.detailIcon}>
        <MaterialIcons
          color={colors.danger}
          name={icon}
          size={22}
        />
      </View>

      <View style={styles.detailText}>
        <Text style={styles.detailTitle}>{title}</Text>
        <Text style={styles.detailDescription}>{text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
    paddingBottom: spacing.xl,
  },
  header: {
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  headerIcon: {
    alignItems: 'center',
    backgroundColor: colors.dangerLight,
    borderRadius: 24,
    height: 64,
    justifyContent: 'center',
    marginBottom: spacing.xs,
    width: 64,
  },
  eyebrow: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '900',
    lineHeight: 34,
    textAlign: 'center',
  },
  description: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 22,
    maxWidth: 440,
    textAlign: 'center',
  },
  warningBox: {
    alignItems: 'flex-start',
    backgroundColor: colors.warningLight,
    borderColor: '#FEC84B',
    borderRadius: radii.lg,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
  },
  warningContent: {
    flex: 1,
    gap: spacing.xs,
  },
  warningTitle: {
    color: colors.warning,
    fontSize: 15,
    fontWeight: '900',
  },
  warningText: {
    color: colors.warning,
    fontSize: 14,
    lineHeight: 20,
  },
  detailsCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.md,
  },
  detailRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: spacing.md,
  },
  detailIcon: {
    alignItems: 'center',
    backgroundColor: colors.dangerLight,
    borderRadius: 15,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  detailText: {
    flex: 1,
    gap: spacing.xs,
  },
  detailTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
  },
  detailDescription: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  divider: {
    backgroundColor: colors.border,
    height: 1,
    marginVertical: spacing.md,
  },
  emailCard: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.md,
  },
  emailLabel: {
    color: colors.textMuted,
    fontSize: 13,
  },
  email: {
    color: colors.primaryDark,
    fontSize: 15,
    fontWeight: '900',
    textAlign: 'center',
  },
  codeForm: {
    gap: spacing.md,
  },
  codeInput: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 10,
    textAlign: 'center',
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
});
