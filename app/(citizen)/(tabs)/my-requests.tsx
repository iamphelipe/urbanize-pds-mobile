import { MaterialIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Href, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { useRefreshOnFocus } from '@/hooks/useRefreshOnFocus';

import { Button } from '@/src/components/Button';
import { EmptyState } from '@/src/components/EmptyState';
import { Loading } from '@/src/components/Loading';
import { Screen } from '@/src/components/Screen';
import { StatusBadge } from '@/src/components/StatusBadge';
import { getPendingServiceRequests } from '@/src/offline/pendingServiceRequestStorage';
import { syncPendingServiceRequest } from '@/src/offline/pendingServiceRequestSync';
import type { PendingServiceRequest } from '@/src/offline/types';
import { serviceRequestService } from '@/src/services/serviceRequestService';
import { useAuthStore } from '@/src/store/authStore';
import { colors, radii, spacing } from '@/src/theme/theme';
import { ServiceRequest } from '@/src/types';

export default function MyRequestsScreen() {
  const isOnline = useOnlineStatus();
  const userId = useAuthStore(
    (state) => state.user?.id ?? null,
  );
  const authStatus = useAuthStore((state) => state.status);
  const canLoadPrivateData =
    authStatus === 'authenticated' && Boolean(userId);

  const requestsQuery = useQuery({
    queryKey: ['service-requests', userId],
    queryFn: serviceRequestService.list,
    enabled: isOnline && canLoadPrivateData,
  });

  const pendingRequestsQuery = useQuery({
    queryKey: ['pending-service-requests', userId],
    queryFn: () =>
      userId
        ? getPendingServiceRequests(userId)
        : Promise.resolve([]),
    enabled: canLoadPrivateData,
    networkMode: 'always',
    staleTime: 0,
  });

  async function refreshRequests() {
    await pendingRequestsQuery.refetch();

    if (isOnline && canLoadPrivateData) {
      await requestsQuery.refetch();
    }
  }

  useRefreshOnFocus(refreshRequests);

  const [sendingRequestId, setSendingRequestId] =
    useState<string | null>(null);

  async function sendPendingRequest(localId: string) {
    if (
      !isOnline ||
      !userId ||
      sendingRequestId
    ) {
      return;
    }

    setSendingRequestId(localId);

    try {
      const result =
        await syncPendingServiceRequest(
          userId,
          localId,
        );

      await pendingRequestsQuery.refetch();

      if (result.outcome !== 'FAILED') {
        await requestsQuery.refetch();
      }
    } catch (error) {
      console.log(
        '[Urbanize Offline Sync] Não foi possível enviar a solicitação salva.',
        error,
      );

      await pendingRequestsQuery
        .refetch()
        .catch(() => undefined);
    } finally {
      setSendingRequestId(null);
    }
  }

  const [fadeAnim] = useState(() => new Animated.Value(0));
  const [translateAnim] = useState(() => new Animated.Value(22));

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 420,
        useNativeDriver: true,
      }),
      Animated.timing(translateAnim, {
        toValue: 0,
        duration: 420,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, translateAnim]);

  if (
    pendingRequestsQuery.isLoading ||
    (isOnline && requestsQuery.isLoading)
  ) {
    return <Loading message="Buscando suas solicitações..." />;
  }

  const requests = requestsQuery.data ?? [];
  const pendingRequests = pendingRequestsQuery.data ?? [];

  return (
    <Screen
      onRefresh={refreshRequests}
      refreshing={
        requestsQuery.isRefetching ||
        pendingRequestsQuery.isRefetching
      }
      scroll>
      <Animated.View
        style={[
          styles.container,
          {
            opacity: fadeAnim,
            transform: [{ translateY: translateAnim }],
          },
        ]}>
        <View style={styles.headerCard}>
          <View style={styles.headerIcon}>
            <MaterialIcons color={colors.surface} name="assignment" size={30} />
          </View>

          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>Acompanhamento</Text>
            <Text style={styles.title}>Minhas solicitações</Text>
            <Text style={styles.subtitle}>Veja o andamento dos problemas urbanos que você registrou.</Text>
          </View>

          <Button onPress={() => router.push('/new-request' as Href)} title="Nova" variant="secondary" />
        </View>

        {isOnline && requestsQuery.isError ? (
          <View style={styles.feedbackCard}>
            <EmptyState title="Não foi possível carregar" description="Verifique sua conexão e tente novamente." />
            <Button onPress={() => requestsQuery.refetch()} title="Tentar novamente" />
          </View>
        ) : null}

        {(!isOnline || !requestsQuery.isError) &&
        requests.length === 0 &&
        pendingRequests.length === 0 ? (
          <View style={styles.feedbackCard}>
            <EmptyState
              title="Nenhuma solicitação ainda"
              description="Abra sua primeira solicitação urbana pelo app e acompanhe tudo por aqui."
            />
            <Button onPress={() => router.push('/new-request' as Href)} title="Abrir solicitação" />
          </View>
        ) : null}

        {requests.length > 0 ? (
          <View style={styles.summaryRow}>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryValue}>{requests.length}</Text>
              <Text style={styles.summaryLabel}>Total cadastradas</Text>
            </View>

            <View style={styles.summaryCard}>
              <Text style={styles.summaryValue}>
                {requests.filter(
                  (request) =>
                    request.status !== 'COMPLETED' &&
                    request.status !== 'CANCELED',
                ).length}
              </Text>
              <Text style={styles.summaryLabel}>Em acompanhamento</Text>
            </View>
          </View>
        ) : null}

        {pendingRequestsQuery.isError ? (
          <View style={styles.feedbackCard}>
            <EmptyState
              title="Não foi possível ler os itens salvos"
              description="Tente recarregar as solicitações armazenadas neste aparelho."
            />
            <Button
              onPress={() => pendingRequestsQuery.refetch()}
              title="Tentar novamente"
            />
          </View>
        ) : null}

        {pendingRequests.length > 0 ? (
          <View style={styles.pendingSection}>
            <View style={styles.pendingSectionHeader}>
              <View>
                <Text style={styles.pendingSectionTitle}>
                  Envios pendentes
                </Text>
                <Text style={styles.pendingSectionDescription}>
                  Solicitações ainda não confirmadas pelo servidor.
                </Text>
              </View>

              <View style={styles.pendingCount}>
                <Text style={styles.pendingCountText}>
                  {pendingRequests.length}
                </Text>
              </View>
            </View>

            <View style={styles.list}>
              {pendingRequests.map((request) => (
                <PendingRequestCard
                  isOnline={isOnline}
                  isSending={
                    sendingRequestId === request.localId
                  }
                  key={request.localId}
                  onSend={sendPendingRequest}
                  request={request}
                />
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.list}>
          {requests.map((request) => (
            <RequestCard key={request.id} request={request} />
          ))}
        </View>
      </Animated.View>
    </Screen>
  );
}

function PendingRequestCard({
  request,
  isOnline,
  isSending,
  onSend,
}: {
  request: PendingServiceRequest;
  isOnline: boolean;
  isSending: boolean;
  onSend: (localId: string) => Promise<void>;
}) {
  const address = formatPendingAddress(request);
  const createdAt = formatDate(request.createdAt);
  const imagesCount = request.payload.images.length;

  const status = isSending
    ? 'SENDING'
    : request.status;

  const isActivelySending = status === 'SENDING';
  const isFailed = status === 'FAILED';

  const statusLabel = isActivelySending
    ? 'Enviando...'
    : isFailed
      ? 'Falha no envio'
      : 'Aguardando envio';

  const footerText = isActivelySending
    ? 'Enviando para o Urbanize'
    : isFailed
      ? 'Envio não concluído'
      : 'Salvo no aparelho. O envio é automático quando houver conexão.';

  return (
    <View style={[styles.card, styles.pendingCard]}>
      <View style={styles.cardTop}>
        <View
          style={[
            styles.categoryIcon,
            styles.pendingCategoryIcon,
          ]}
        >
          <MaterialIcons
            color={colors.warning}
            name={
              isActivelySending
                ? 'sync'
                : isFailed
                  ? 'error-outline'
                  : 'cloud-upload'
            }
            size={24}
          />
        </View>

        <View style={styles.cardTitleArea}>
          <Text style={styles.pendingCategoryText}>
            {statusLabel}
          </Text>
          <Text
            numberOfLines={2}
            style={styles.cardTitle}
          >
            {request.payload.description}
          </Text>
        </View>
      </View>

      <View style={styles.cardDescriptionArea}>
        <Text
          numberOfLines={2}
          style={styles.cardDescription}
        >
          {request.payload.description}
        </Text>
      </View>

      <View style={styles.metaGrid}>
        <View style={styles.metaItem}>
          <MaterialIcons
            color={colors.textMuted}
            name="calendar-today"
            size={16}
          />
          <Text style={styles.metaText}>{createdAt}</Text>
        </View>

        <View style={styles.metaItem}>
          <MaterialIcons
            color={colors.textMuted}
            name="photo-camera"
            size={16}
          />
          <Text style={styles.metaText}>
            {imagesCount} {imagesCount === 1 ? 'foto' : 'fotos'}
          </Text>
        </View>
      </View>

      {address ? (
        <View style={styles.addressBox}>
          <MaterialIcons
            color={colors.primary}
            name="place"
            size={18}
          />
          <Text
            numberOfLines={2}
            style={styles.addressText}
          >
            {address}
          </Text>
        </View>
      ) : null}

      {isFailed && request.lastError ? (
        <View style={styles.cardDescriptionArea}>
          <Text style={styles.cardDescription}>
            {request.lastError}
          </Text>
        </View>
      ) : null}

      <View style={styles.pendingFooter}>
        <MaterialIcons
          color={colors.warning}
          name={
            isActivelySending
              ? 'sync'
              : isFailed
                ? 'error-outline'
                : 'schedule'
          }
          size={18}
        />
        <Text style={styles.pendingFooterText}>
          {footerText}
        </Text>
      </View>

      {isOnline && isFailed ? (
        <Button
          onPress={() => {
            void onSend(request.localId);
          }}
          title="Tentar novamente"
          variant="secondary"
        />
      ) : null}
    </View>
  );
}
function RequestCard({ request }: { request: ServiceRequest }) {
  const categoryLabel = request.categoryName || 'Solicitação';
  const address = formatAddress(request);
  const createdAt = formatDate(request.createdAt);
  const imagesCount = request.images.length;

  return (
    <Pressable
      android_ripple={{ color: colors.primaryLight }}
      onPress={() => router.push({ pathname: '/requests/[id]', params: { id: request.id } } as unknown as Href)}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}>
      <View style={styles.cardTop}>
        <View style={styles.categoryIcon}>
          <MaterialIcons color={colors.primary} name="category" size={24} />
        </View>

        <View style={styles.cardTitleArea}>
          <Text numberOfLines={1} style={styles.categoryText}>
            {categoryLabel}
          </Text>
          <Text numberOfLines={2} style={styles.cardTitle}>
            {request.description}
          </Text>
        </View>

        <MaterialIcons color={colors.textMuted} name="chevron-right" size={26} />
      </View>

      <View style={styles.cardDescriptionArea}>
        <Text numberOfLines={2} style={styles.cardDescription}>
          {request.description}
        </Text>
      </View>

      <View style={styles.metaGrid}>
        <View style={styles.metaItem}>
          <MaterialIcons color={colors.textMuted} name="calendar-today" size={16} />
          <Text style={styles.metaText}>{createdAt}</Text>
        </View>

        <View style={styles.metaItem}>
          <MaterialIcons color={colors.textMuted} name="photo-camera" size={16} />
          <Text style={styles.metaText}>
            {imagesCount} {imagesCount === 1 ? 'foto' : 'fotos'}
          </Text>
        </View>
      </View>

      {address ? (
        <View style={styles.addressBox}>
          <MaterialIcons color={colors.primary} name="place" size={18} />
          <Text numberOfLines={2} style={styles.addressText}>
            {address}
          </Text>
        </View>
      ) : null}

      <View style={styles.cardFooter}>
        <StatusBadge status={request.status} />

        <View style={styles.detailsHint}>
          <Text style={styles.detailsHintText}>Ver detalhes</Text>
          <MaterialIcons color={colors.primary} name="arrow-forward" size={17} />
        </View>
      </View>
    </Pressable>
  );
}

function formatPendingAddress(
  request: PendingServiceRequest,
) {
  const streetDistrict = [
    request.payload.street,
    request.payload.district,
  ]
    .filter(Boolean)
    .join(', ');

  const cityState = [
    request.payload.city,
    request.payload.state,
  ]
    .filter(Boolean)
    .join(' - ');

  return [streetDistrict, cityState]
    .filter(Boolean)
    .join(' • ');
}

function formatAddress(request: ServiceRequest) {
  const streetDistrict = [request.street, request.district].filter(Boolean).join(', ');
  const cityState = [request.city, request.state].filter(Boolean).join(' - ');

  return [streetDistrict, cityState].filter(Boolean).join(' • ');
}

function formatDate(value?: string) {
  if (!value) {
    return 'Data não informada';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Data não informada';
  }

  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
    paddingBottom: 108,
  },
  headerCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 28,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
  },
  headerIcon: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 20,
    height: 52,
    justifyContent: 'center',
    width: 52,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  title: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '900',
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  feedbackCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.md,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  summaryCard: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
    borderRadius: 20,
    borderWidth: 1,
    flex: 1,
    padding: spacing.md,
  },
  summaryValue: {
    color: colors.primary,
    fontSize: 26,
    fontWeight: '900',
  },
  summaryLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '800',
    lineHeight: 17,
  },
  list: {
    gap: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 28,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.md,
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
  },
  cardPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
  cardTop: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
  },
  categoryIcon: {
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    borderRadius: 18,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  cardTitleArea: {
    flex: 1,
    gap: 2,
  },
  categoryText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  cardTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '900',
    lineHeight: 22,
  },
  cardDescriptionArea: {
    backgroundColor: colors.background,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  cardDescription: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  metaItem: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderRadius: 999,
    flexDirection: 'row',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
  },
  metaText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '800',
  },
  addressBox: {
    alignItems: 'flex-start',
    backgroundColor: colors.primaryLight,
    borderRadius: radii.md,
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
  },
  addressText: {
    color: colors.primaryDark,
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 18,
  },
  cardFooter: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  detailsHint: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
  },
  detailsHintText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '900',
  },
  pendingSection: {
    gap: spacing.md,
  },
  pendingSectionHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  pendingSectionTitle: {
    color: colors.warning,
    fontSize: 17,
    fontWeight: '900',
  },
  pendingSectionDescription: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  pendingCount: {
    alignItems: 'center',
    backgroundColor: colors.warningLight,
    borderRadius: 999,
    justifyContent: 'center',
    minHeight: 32,
    minWidth: 32,
    paddingHorizontal: spacing.sm,
  },
  pendingCountText: {
    color: colors.warning,
    fontSize: 13,
    fontWeight: '900',
  },
  pendingCard: {
    borderColor: colors.warning,
  },
  pendingCategoryIcon: {
    backgroundColor: colors.warningLight,
  },
  pendingCategoryText: {
    color: colors.warning,
    fontSize: 12,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  pendingFooter: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.warningLight,
    borderRadius: 999,
    flexDirection: 'row',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
  },
  pendingFooterText: {
    color: colors.warning,
    fontSize: 12,
    fontWeight: '900',
  },
});
