import { MaterialIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Href, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useRefreshOnFocus } from '@/hooks/useRefreshOnFocus';

import { EmptyState } from '@/src/components/EmptyState';
import { Button } from '@/src/components/Button';
import { Loading } from '@/src/components/Loading';
import { ProtectedImage } from '@/src/components/ProtectedImage';
import { Screen } from '@/src/components/Screen';
import { StatusBadge } from '@/src/components/StatusBadge';
import { serviceRequestService } from '@/src/services/serviceRequestService';
import { useAuthStore } from '@/src/store/authStore';
import { colors, radii, spacing } from '@/src/theme/theme';
import { ServiceRequest, ServiceRequestHistoryItem } from '@/src/types';

export default function RequestDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const authStatus = useAuthStore((state) => state.status);
  const canLoadPrivateData =
    authStatus === 'authenticated' && Boolean(userId);

  const requestQuery = useQuery({
    enabled: Boolean(id) && canLoadPrivateData,
    queryKey: ['service-request', userId, id],
    queryFn: () => serviceRequestService.detail(id),
  });

  const historyQuery = useQuery({
    enabled: Boolean(id) && canLoadPrivateData,
    queryKey: ['service-request-history', userId, id],
    queryFn: () => serviceRequestService.history(id),
  });

  const refreshRequestData = () =>
    Promise.all([
      requestQuery.refetch(),
      historyQuery.refetch(),
    ]);

  useRefreshOnFocus(refreshRequestData);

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

  if (requestQuery.isLoading) {
    return <Loading message="Carregando solicitação..." />;
  }

  if (requestQuery.isError || !requestQuery.data) {
    return (
      <Screen>
        <EmptyState title="Solicitação não encontrada!" description="Tente voltar e abrir a solicitação novamente." />
      </Screen>
    );
  }

  const request = requestQuery.data;
  const categoryLabel = request.categoryName || 'Solicitação';
  const address = formatAddress(request);
  const images = request.images ?? [];

  return (
    <Screen
      onRefresh={refreshRequestData}
      refreshing={
        requestQuery.isRefetching ||
        historyQuery.isRefetching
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
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.heroIcon}>
              <MaterialIcons color={colors.surface} name="category" size={30} />
            </View>

            <StatusBadge status={request.status} />
          </View>

          <View style={styles.heroText}>
            <Text style={styles.category}>{categoryLabel}</Text>
            <Text style={styles.title}>{request.description}</Text>
            <Text style={styles.createdAt}>Criada em {formatDate(request.createdAt)}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Descrição</Text>

          <View style={styles.card}>
            <View style={styles.infoHeader}>
              <View style={styles.infoIcon}>
                <MaterialIcons color={colors.primary} name="description" size={22} />
              </View>

              <Text style={styles.infoTitle}>Detalhes informados</Text>
            </View>

            <Text style={styles.description}>{request.description}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Localização</Text>

          <View style={styles.card}>
            <InfoRow icon="signpost" label="Rua" value={request.street || 'Não informado'} />
            <InfoRow icon="map" label="Bairro" value={request.district || 'Não informado'} />

            {request.municipalityRegion ? (
              <InfoRow
                icon="account-balance"
                label="Distrito municipal"
                value={request.municipalityRegion.name}
              />
            ) : null}

            <InfoRow icon="location-city" label="Cidade" value={formatCityState(request)} />
            <InfoRow icon="markunread-mailbox" label="CEP" value={request.zipCode || 'Não informado'} />
            <InfoRow icon="notes" label="Complemento" value={request.complement || 'Não informado'} />

            {address ? (
              <View style={styles.addressBox}>
                <MaterialIcons color={colors.primary} name="place" size={18} />
                <Text style={styles.addressText}>{address}</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Fotos enviadas</Text>

          {images.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.imagesList}>
              {images.map((image) => (
                <ProtectedImage
                  accessibilityLabel="Foto enviada na solicitação"
                  imageUrl={image.imageUrl}
                  key={image.id}
                  style={styles.requestImage}
                />
              ))}
            </ScrollView>
          ) : (
            <View style={styles.card}>
              <View style={styles.emptyInline}>
                <MaterialIcons color={colors.textMuted} name="image-not-supported" size={26} />
                <Text style={styles.emptyInlineText}>Nenhuma foto encontrada para esta solicitação.</Text>
              </View>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Precisa de ajuda?</Text>

          <View style={styles.supportCard}>
            <View style={styles.supportHeader}>
              <View style={styles.infoIcon}>
                <MaterialIcons
                  color={colors.primary}
                  name="support-agent"
                  size={22}
                />
              </View>

              <View style={styles.supportText}>
                <Text style={styles.infoTitle}>Fale com o atendimento</Text>
                <Text style={styles.description}>
                  Relate demora, problema na execução ou resultado incompleto.
                  Esta solicitação será vinculada automaticamente.
                </Text>
              </View>
            </View>

            <Button
              onPress={() =>
                router.push({
                  pathname: '/support/new',
                  params: { serviceRequestId: request.id },
                } as unknown as Href)
              }
              title="Abrir atendimento"
              variant="secondary"
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Histórico</Text>

          <View style={styles.timelineCard}>
            {historyQuery.isLoading ? (
              <Text style={styles.meta}>Carregando histórico...</Text>
            ) : null}

            {historyQuery.isError ? (
              <Text style={styles.meta}>Não foi possível carregar o histórico.</Text>
            ) : null}

            {!historyQuery.isLoading && !historyQuery.isError && historyQuery.data?.length === 0 ? (
              <Text style={styles.meta}>Nenhuma atualização registrada.</Text>
            ) : null}

            {historyQuery.data?.map((item, index) => (
              <HistoryItem key={item.id} item={item} isLast={index === historyQuery.data.length - 1} />
            ))}
          </View>
        </View>
      </Animated.View>
    </Screen>
  );
}

function HistoryItem({
  item,
  isLast,
}: {
  item: ServiceRequestHistoryItem;
  isLast: boolean;
}) {
  return (
    <View style={styles.historyRow}>
      <View style={styles.timelineColumn}>
        <View style={styles.timelineDot}>
          <MaterialIcons color={colors.surface} name="check" size={14} />
        </View>
        {!isLast ? <View style={styles.timelineLine} /> : null}
      </View>

      <View style={styles.historyContent}>
        <StatusBadge status={item.newStatus} />

        {item.description ? <Text style={styles.historyDescription}>{item.description}</Text> : null}

        <View style={styles.historyDate}>
          <MaterialIcons color={colors.textMuted} name="calendar-today" size={15} />
          <Text style={styles.meta}>{formatDate(item.createdAt)}</Text>
        </View>
      </View>
    </View>
  );
}

type InfoRowProps = {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  value: string;
};

function InfoRow({ icon, label, value }: InfoRowProps) {
  return (
    <View style={styles.infoRow}>
      <View style={styles.infoIcon}>
        <MaterialIcons color={colors.primary} name={icon} size={21} />
      </View>

      <View style={styles.infoText}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
  );
}

function formatAddress(request: ServiceRequest) {
  const streetDistrict = [request.street, request.district].filter(Boolean).join(', ');
  const cityState = formatCityState(request);

  return [streetDistrict, cityState !== 'Não informado' ? cityState : null].filter(Boolean).join(' • ');
}

function formatCityState(request: ServiceRequest) {
  const city = request.city ? toTitleCase(request.city) : '';
  const state = request.state?.toUpperCase() ?? '';

  if (!city && !state) {
    return 'Não informado';
  }

  return [city, state].filter(Boolean).join(' - ');
}

function toTitleCase(value: string) {
  return value
    .toLowerCase()
    .split(' ')
    .map((word) => {
      if (word.length <= 2) {
        return word;
      }

      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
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
    month: 'long',
    year: 'numeric',
  });
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
    paddingBottom: spacing.xl,
  },
  heroCard: {
    backgroundColor: colors.primary,
    borderRadius: 30,
    gap: spacing.lg,
    padding: spacing.lg,
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
    elevation: 8,
  },
  heroTop: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  heroIcon: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderColor: 'rgba(255,255,255,0.28)',
    borderRadius: 22,
    borderWidth: 1,
    height: 56,
    justifyContent: 'center',
    width: 56,
  },
  heroText: {
    gap: spacing.xs,
  },
  category: {
    color: colors.primaryLight,
    fontSize: 13,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  title: {
    color: colors.surface,
    fontSize: 27,
    fontWeight: '900',
    lineHeight: 33,
  },
  createdAt: {
    color: colors.primaryLight,
    fontSize: 13,
    fontWeight: '700',
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '900',
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.md,
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
    elevation: 3,
  },
  infoHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
  },
  infoIcon: {
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    borderRadius: 16,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  infoTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '900',
  },
  description: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 22,
  },
  infoRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
  },
  infoText: {
    flex: 1,
    gap: 2,
  },
  infoLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  infoValue: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 21,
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
  imagesList: {
    gap: spacing.md,
    paddingRight: spacing.lg,
  },
  requestImage: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.lg,
    height: 180,
    width: 240,
  },
  emptyInline: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
  },
  emptyInlineText: {
    color: colors.textMuted,
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  timelineCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.md,
  },
  supportCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.md,
  },
  supportHeader: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: spacing.md,
  },
  supportText: {
    flex: 1,
    gap: spacing.xs,
  },
  historyRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  timelineColumn: {
    alignItems: 'center',
  },
  timelineDot: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 999,
    height: 26,
    justifyContent: 'center',
    width: 26,
  },
  timelineLine: {
    backgroundColor: colors.border,
    flex: 1,
    minHeight: 28,
    width: 2,
  },
  historyContent: {
    flex: 1,
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
  historyDescription: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 20,
  },
  historyDate: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
  },
  meta: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
});
