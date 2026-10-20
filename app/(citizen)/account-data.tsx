import { Href, router, useFocusEffect } from 'expo-router';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/src/components/Button';
import { Input } from '@/src/components/Input';
import { Screen } from '@/src/components/Screen';
import { citizenProfileService } from '@/src/services/citizenProfileService';
import { useAuthStore } from '@/src/store/authStore';
import { colors, radii, spacing } from '@/src/theme/theme';
import { formatCpf } from '@/src/utils/citizenRegistration';

function getNameValidationError(value: string) {
  const cleanName = value.trim();

  if (cleanName.length < 3) {
    return 'Informe um nome com pelo menos 3 caracteres.';
  }

  if (cleanName.length > 120) {
    return 'Informe um nome com no máximo 120 caracteres.';
  }

  return null;
}

function getDisplayCpf(value?: string | null) {
  const formattedCpf = formatCpf(value ?? '');

  return formattedCpf || 'Não informado';
}

export default function AccountDataScreen() {
  const user = useAuthStore((state) => state.user);
  const refreshUser = useAuthStore((state) => state.refreshUser);
  const updateUser = useAuthStore((state) => state.updateUser);
  const initialName = user?.name ?? '';

  const [name, setName] = useState(initialName);
  const [savedName, setSavedName] = useState(initialName);
  const [isSaving, setIsSaving] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshNotice, setRefreshNotice] = useState<string | null>(null);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const isSavingRef = useRef(false);
  const nameEditVersionRef = useRef(0);
  const savedNameRef = useRef(initialName);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  function commitSavedName(value: string) {
    savedNameRef.current = value;
    setSavedName(value);
  }

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      async function loadFreshUser() {
        const currentUser = useAuthStore.getState().user;

        if (!currentUser) {
          return;
        }

        const editVersionAtStart = nameEditVersionRef.current;
        const savedNameAtStart = savedNameRef.current.trim();

        setIsRefreshing(true);
        setRefreshNotice(null);

        try {
          const refreshedUser = await refreshUser();

          if (!isActive || !isMountedRef.current) {
            return;
          }

          commitSavedName(refreshedUser.name);
          setName((currentName) =>
            nameEditVersionRef.current === editVersionAtStart &&
            currentName.trim() === savedNameAtStart
              ? refreshedUser.name
              : currentName,
          );
        } catch {
          if (
            isActive &&
            isMountedRef.current &&
            useAuthStore.getState().user
          ) {
            setRefreshNotice(
              'Não foi possível atualizar seus dados agora. Exibindo as informações salvas neste dispositivo.',
            );
          }
        } finally {
          if (isActive && isMountedRef.current) {
            setIsRefreshing(false);
          }
        }
      }

      void loadFreshUser();

      return () => {
        isActive = false;
      };
    }, [refreshUser]),
  );

  const cleanName = name.trim();
  const savedCleanName = savedName.trim();
  const nameValidationError = useMemo(
    () => getNameValidationError(name),
    [name],
  );
  const nameChanged = cleanName !== savedCleanName;
  const canSave =
    nameChanged && !nameValidationError && !isSaving && !isRefreshing;

  async function handleSave() {
    if (isSavingRef.current || isRefreshing) {
      return;
    }

    const validationError = getNameValidationError(name);

    setError(null);
    setNotice(null);
    setSyncWarning(null);

    if (validationError) {
      setError(validationError);
      return;
    }

    isSavingRef.current = true;
    try {
      setIsSaving(true);

      const updatedUser = await citizenProfileService.updateMyProfile({
        name: cleanName,
      });

      if (isMountedRef.current) {
        setName(updatedUser.name);
        commitSavedName(updatedUser.name);
        setNotice('Alterações salvas com sucesso.');
      }

      let localSyncWarning: string | null = null;

      try {
        await updateUser({
          birthDate: updatedUser.birthDate,
          cpf: updatedUser.cpf,
          email: updatedUser.email,
          name: updatedUser.name,
          phone: updatedUser.phone,
        });
      } catch {
        localSyncWarning =
          'Alteração salva no servidor, mas não foi possível atualizar os dados salvos neste dispositivo.';
      }

      if (isMountedRef.current) {
        setSyncWarning(localSyncWarning);
      }
    } catch (saveError) {
      if (isMountedRef.current) {
        setError(
          saveError instanceof Error
            ? saveError.message
            : 'Não foi possível salvar seus dados.',
        );
      }
    } finally {
      isSavingRef.current = false;

      if (isMountedRef.current) {
        setIsSaving(false);
      }
    }
  }

  function handleChangeEmail() {
    if (isRefreshing) {
      return;
    }

    router.push('/change-email' as Href);
  }

  return (
    <Screen>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Informações pessoais</Text>
          <Text style={styles.description}>
            Confira seus dados de identificação e atualize o nome exibido no app.
          </Text>
        </View>

        {refreshNotice ? (
          <View style={styles.noticeBox}>
            <Text style={styles.noticeText}>{refreshNotice}</Text>
          </View>
        ) : null}

        <View style={styles.formSurface}>
          <Input
            autoCapitalize="words"
            error={nameChanged ? (nameValidationError ?? undefined) : undefined}
            editable={!isSaving}
            label="Nome"
            maxLength={120}
            onChangeText={(value) => {
              nameEditVersionRef.current += 1;
              setName(value);
              setError(null);
              setNotice(null);
              setSyncWarning(null);
            }}
            placeholder="Seu nome completo"
            returnKeyType="done"
            value={name}
          />

          <View style={styles.readOnlyField}>
            <Input
              editable={false}
              label="CPF"
              value={getDisplayCpf(user?.cpf)}
            />
            <Text style={styles.helper}>
              O CPF não pode ser alterado pelo aplicativo.
            </Text>
          </View>

          <View style={styles.emailBlock}>
            <Input
              editable={false}
              label="E-mail"
              value={user?.email ?? 'Não informado'}
            />

            <Button
              disabled={isSaving || isRefreshing}
              onPress={handleChangeEmail}
              title="Alterar e-mail"
              variant="secondary"
            />
          </View>
        </View>

        {isRefreshing ? (
          <Text style={styles.syncText}>Atualizando dados em segundo plano...</Text>
        ) : null}

        {notice ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{notice}</Text>
          </View>
        ) : null}

        {syncWarning ? (
          <View style={styles.noticeBox}>
            <Text style={styles.noticeText}>{syncWarning}</Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <Button
          disabled={!canSave}
          isLoading={isSaving}
          onPress={() => void handleSave()}
          title="Salvar alterações"
        />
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
  formSurface: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.md,
  },
  readOnlyField: {
    gap: spacing.xs,
  },
  helper: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  emailBlock: {
    gap: spacing.sm,
  },
  syncText: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  noticeBox: {
    backgroundColor: colors.infoLight,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  noticeText: {
    color: colors.info,
    fontSize: 14,
    lineHeight: 20,
  },
  successBox: {
    backgroundColor: colors.successLight,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  successText: {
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
});
