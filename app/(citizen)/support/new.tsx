import { MaterialIcons } from '@expo/vector-icons';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Href, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Button } from '@/src/components/Button';
import { EmptyState } from '@/src/components/EmptyState';
import { Screen } from '@/src/components/Screen';
import { PlatformDisclosure } from '@/src/components/PlatformDisclosure';
import { isApiRequestError } from '@/src/lib/api';
import { queryClient } from '@/src/lib/queryClient';
import {
  municipalSupportCategories,
  platformSupportCategories,
  supportCategoryRequiresRequest,
} from '@/src/lib/support';
import { serviceRequestService } from '@/src/services/serviceRequestService';
import { supportService } from '@/src/services/supportService';
import { useAuthStore } from '@/src/store/authStore';
import { colors, radii, spacing } from '@/src/theme/theme';
import type {
  ServiceRequest,
  SupportTicketCategory,
  SupportTicketScope,
} from '@/src/types';
import { createSupportTicketSchema } from '@/src/validators/supportValidator';

type CategoryOption = {
  value: SupportTicketCategory;
  label: string;
  description: string;
  icon: keyof typeof MaterialIcons.glyphMap;
};

export default function NewSupportTicketScreen() {
  const params = useLocalSearchParams<{ serviceRequestId?: string }>();
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const authStatus = useAuthStore((state) => state.status);
  const canLoadPrivateData =
    authStatus === 'authenticated' && Boolean(userId);
  const initialRequestId = Array.isArray(params.serviceRequestId)
    ? params.serviceRequestId[0]
    : params.serviceRequestId;
  const [scope, setScope] = useState<SupportTicketScope>(
    initialRequestId ? 'MUNICIPAL_SERVICE' : 'PLATFORM',
  );
  const [category, setCategory] = useState<SupportTicketCategory | null>(null);
  const [selectedRequestId, setSelectedRequestId] = useState<string | undefined>(
    initialRequestId,
  );
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const requiresRequest = supportCategoryRequiresRequest(category);
  const requestsQuery = useQuery({
    enabled:
      canLoadPrivateData &&
      scope === 'MUNICIPAL_SERVICE' &&
      requiresRequest,
    queryKey: ['service-requests', userId, 'support-picker'],
    queryFn: serviceRequestService.list,
  });
  const createMutation = useMutation({
    mutationFn: supportService.create,
    onSuccess: (ticket) => {
      if (useAuthStore.getState().user?.id !== userId) {
        return;
      }

      void queryClient.invalidateQueries({ queryKey: ['support-tickets', userId] });
      void queryClient.invalidateQueries({ queryKey: ['support-ticket-unread', userId] });

      router.replace({
        pathname: '/support/[id]',
        params: { id: ticket.id },
      } as unknown as Href);
    },
    onError: (error) => {
      setFormError(
        isApiRequestError(error)
          ? error.message
          : 'Não foi possível abrir o atendimento. Tente novamente.',
      );
    },
  });

  const categoryOptions = useMemo<CategoryOption[]>(
    () =>
      scope === 'PLATFORM'
        ? platformSupportCategories
        : municipalSupportCategories,
    [scope],
  );

  function handleScopeChange(nextScope: SupportTicketScope) {
    setScope(nextScope);
    setCategory(null);
    setSelectedRequestId(
      nextScope === 'MUNICIPAL_SERVICE' ? initialRequestId : undefined,
    );
    setFormError(null);
  }

  function handleCategoryChange(nextCategory: SupportTicketCategory) {
    setCategory(nextCategory);

    if (!supportCategoryRequiresRequest(nextCategory)) {
      setSelectedRequestId(undefined);
    } else if (initialRequestId) {
      setSelectedRequestId(initialRequestId);
    }

    setFormError(null);
  }

  function handleSubmit() {
    setFormError(null);

    if (!canLoadPrivateData) {
      setFormError('Entre novamente para abrir um atendimento.');
      return;
    }

    if (!category) {
      setFormError('Selecione o assunto do atendimento.');
      return;
    }

    const result = createSupportTicketSchema.safeParse({
      scope,
      category,
      ...(scope === 'MUNICIPAL_SERVICE' && selectedRequestId
        ? { serviceRequestId: selectedRequestId }
        : {}),
      message,
    });

    if (!result.success) {
      setFormError(
        result.error.issues[0]?.message ?? 'Revise os dados informados.',
      );
      return;
    }

    createMutation.mutate(result.data);
  }

  return (
    <Screen scroll>
      <View style={styles.container}>
        <PlatformDisclosure />

        <View style={styles.introCard}>
          <View style={styles.introIcon}>
            <MaterialIcons color={colors.surface} name="forum" size={26} />
          </View>
          <View style={styles.introText}>
            <Text style={styles.introTitle}>Como podemos ajudar?</Text>
            <Text style={styles.introDescription}>
              Suas respostas direcionam a conversa automaticamente para a equipe
              responsável.
            </Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.step}>1. Escolha o tipo de ajuda</Text>

          <View style={styles.scopeGrid}>
            <ScopeCard
              description="Conta, cadastro ou erro técnico"
              icon="smartphone"
              label="Aplicativo Urbanize"
              onPress={() => handleScopeChange('PLATFORM')}
              selected={scope === 'PLATFORM'}
            />
            <ScopeCard
              description="Ajuda sobre um registro no Urbanize"
              icon="location-city"
              label="Solicitação urbana"
              onPress={() => handleScopeChange('MUNICIPAL_SERVICE')}
              selected={scope === 'MUNICIPAL_SERVICE'}
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.step}>2. Selecione o assunto</Text>

          <View style={styles.optionsList}>
            {categoryOptions.map((option) => (
              <CategoryCard
                key={option.value}
                onPress={() => handleCategoryChange(option.value)}
                option={option}
                selected={category === option.value}
              />
            ))}
          </View>
        </View>

        {scope === 'MUNICIPAL_SERVICE' && requiresRequest ? (
          <View style={styles.section}>
            <Text style={styles.step}>3. Selecione a solicitação relacionada</Text>
            <Text style={styles.helper}>
              Isso evita que a equipe precise procurar o registro manualmente.
            </Text>

            {requestsQuery.isLoading ? (
              <View style={styles.feedbackCard}>
                <Text style={styles.helper}>Carregando solicitações...</Text>
              </View>
            ) : null}

            {requestsQuery.isError ? (
              <View style={styles.feedbackCard}>
                <EmptyState
                  description="Atualize a lista para escolher o registro relacionado."
                  title="Não foi possível carregar"
                />
                <Button
                  onPress={() => requestsQuery.refetch()}
                  title="Tentar novamente"
                  variant="secondary"
                />
              </View>
            ) : null}

            {!requestsQuery.isLoading && !requestsQuery.isError ? (
              <View style={styles.requestList}>
                {(requestsQuery.data ?? []).map((request) => (
                  <RequestOption
                    key={request.id}
                    onPress={() => {
                      setSelectedRequestId(request.id);
                      setFormError(null);
                    }}
                    request={request}
                    selected={selectedRequestId === request.id}
                  />
                ))}

                {(requestsQuery.data ?? []).length === 0 ? (
                  <View style={styles.feedbackCard}>
                    <EmptyState
                      description="Abra primeiro uma solicitação urbana para relacioná-la ao atendimento."
                      title="Nenhuma solicitação encontrada"
                    />
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.section}>
          <View style={styles.messageHeader}>
            <Text style={styles.step}>
              {requiresRequest ? '4.' : '3.'} Explique o que aconteceu
            </Text>
            <Text style={styles.counter}>{message.length}/4000</Text>
          </View>

          <TextInput
            accessibilityLabel="Mensagem inicial do atendimento"
            maxLength={4000}
            multiline
            onChangeText={(value) => {
              setMessage(value);
              setFormError(null);
            }}
            placeholder="Conte os detalhes para que a equipe possa entender e ajudar..."
            placeholderTextColor={colors.textMuted}
            style={styles.messageInput}
            textAlignVertical="top"
            value={message}
          />
          <Text style={styles.helper}>Mínimo de 5 caracteres.</Text>
        </View>

        {formError ? (
          <View style={styles.errorCard}>
            <MaterialIcons color={colors.danger} name="error-outline" size={20} />
            <Text style={styles.errorText}>{formError}</Text>
          </View>
        ) : null}

        <View style={styles.routingNotice}>
          <MaterialIcons color={colors.info} name="alt-route" size={21} />
          <Text style={styles.routingText}>
            O atendimento será enviado diretamente para a equipe adequada. Se
            necessário, ela poderá encaminhá-lo sem perder o histórico.
          </Text>
        </View>

        <Button
          disabled={
            createMutation.isPending ||
            (requiresRequest && (requestsQuery.data?.length ?? 0) === 0)
          }
          isLoading={createMutation.isPending}
          onPress={handleSubmit}
          title="Abrir atendimento"
        />
      </View>
    </Screen>
  );
}

function ScopeCard({
  description,
  icon,
  label,
  onPress,
  selected,
}: {
  description: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  onPress: () => void;
  selected: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.scopeCard,
        selected && styles.optionSelected,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.optionIcon, selected && styles.optionIconSelected]}>
        <MaterialIcons
          color={selected ? colors.surface : colors.primary}
          name={icon}
          size={23}
        />
      </View>
      <Text style={styles.scopeLabel}>{label}</Text>
      <Text style={styles.scopeDescription}>{description}</Text>
      <MaterialIcons
        color={selected ? colors.primary : colors.border}
        name={selected ? 'radio-button-checked' : 'radio-button-unchecked'}
        size={21}
      />
    </Pressable>
  );
}

function CategoryCard({
  onPress,
  option,
  selected,
}: {
  onPress: () => void;
  option: CategoryOption;
  selected: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.categoryCard,
        selected && styles.optionSelected,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.optionIcon, selected && styles.optionIconSelected]}>
        <MaterialIcons
          color={selected ? colors.surface : colors.primary}
          name={option.icon}
          size={22}
        />
      </View>

      <View style={styles.optionText}>
        <Text style={styles.optionTitle}>{option.label}</Text>
        <Text style={styles.optionDescription}>{option.description}</Text>
      </View>

      <MaterialIcons
        color={selected ? colors.primary : colors.border}
        name={selected ? 'check-circle' : 'radio-button-unchecked'}
        size={22}
      />
    </Pressable>
  );
}

function RequestOption({
  onPress,
  request,
  selected,
}: {
  onPress: () => void;
  request: ServiceRequest;
  selected: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.requestCard,
        selected && styles.optionSelected,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.requestText}>
        <Text style={styles.requestCategory}>
          {request.categoryName || 'Solicitação urbana'}
        </Text>
        <Text numberOfLines={2} style={styles.requestDescription}>
          {request.description}
        </Text>
        <Text style={styles.requestDate}>
          Criada em {new Date(request.createdAt).toLocaleDateString('pt-BR')}
        </Text>
      </View>

      <MaterialIcons
        color={selected ? colors.primary : colors.border}
        name={selected ? 'check-circle' : 'radio-button-unchecked'}
        size={23}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
    paddingBottom: spacing.xl,
  },
  introCard: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 24,
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
  },
  introIcon: {
    alignItems: 'center',
    backgroundColor: colors.primaryDark,
    borderRadius: radii.lg,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  introText: {
    flex: 1,
    gap: spacing.xs,
  },
  introTitle: {
    color: colors.surface,
    fontSize: 20,
    fontWeight: '900',
  },
  introDescription: {
    color: colors.primaryLight,
    fontSize: 13,
    lineHeight: 19,
  },
  section: {
    gap: spacing.sm,
  },
  step: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '900',
  },
  scopeGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  scopeCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    flex: 1,
    gap: spacing.sm,
    minHeight: 174,
    padding: spacing.md,
  },
  scopeLabel: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
  },
  scopeDescription: {
    color: colors.textMuted,
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
  },
  optionsList: {
    gap: spacing.sm,
  },
  categoryCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
  },
  optionSelected: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.primary,
    borderWidth: 2,
  },
  pressed: {
    opacity: 0.86,
  },
  optionIcon: {
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    borderRadius: radii.md,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  optionIconSelected: {
    backgroundColor: colors.primary,
  },
  optionText: {
    flex: 1,
    gap: 3,
  },
  optionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
  },
  optionDescription: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  helper: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 18,
  },
  requestList: {
    gap: spacing.sm,
  },
  requestCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
  },
  requestText: {
    flex: 1,
    gap: 3,
  },
  requestCategory: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '900',
  },
  requestDescription: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 19,
  },
  requestDate: {
    color: colors.textMuted,
    fontSize: 11,
  },
  feedbackCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.md,
  },
  messageHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  counter: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  messageInput: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    color: colors.text,
    fontSize: 15,
    lineHeight: 21,
    minHeight: 150,
    padding: spacing.md,
  },
  errorCard: {
    alignItems: 'flex-start',
    backgroundColor: colors.dangerLight,
    borderRadius: radii.md,
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
  },
  errorText: {
    color: colors.danger,
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 19,
  },
  routingNotice: {
    alignItems: 'flex-start',
    backgroundColor: colors.infoLight,
    borderRadius: radii.md,
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
  },
  routingText: {
    color: colors.info,
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 19,
  },
});
