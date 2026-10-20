import { MaterialIcons } from '@expo/vector-icons';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Href, router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useRefreshOnFocus } from '@/hooks/useRefreshOnFocus';
import { Button } from '@/src/components/Button';
import { EmptyState } from '@/src/components/EmptyState';
import { Loading } from '@/src/components/Loading';
import { Screen } from '@/src/components/Screen';
import { SupportStatusBadge } from '@/src/components/SupportStatusBadge';
import {
  formatSupportDate,
  getSupportCategoryLabel,
  getSupportScopeLabel,
} from '@/src/lib/support';
import { useSupportRealtime } from '@/src/providers/SupportRealtimeProvider';
import { supportService } from '@/src/services/supportService';
import { useAuthStore } from '@/src/store/authStore';
import { colors, radii, spacing } from '@/src/theme/theme';
import type { SupportTicket } from '@/src/types/support';

export default function SupportScreen() {
  const { isConnected, connectionError } = useSupportRealtime();
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const authStatus = useAuthStore((state) => state.status);
  const canLoadPrivateData =
    authStatus === 'authenticated' && Boolean(userId);
  const ticketsQuery = useInfiniteQuery({
    enabled: canLoadPrivateData,
    queryKey: ['support-tickets', userId],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => supportService.list(pageParam, 50),
    getNextPageParam: (lastPage) =>
      lastPage.meta.page < lastPage.meta.totalPages
        ? lastPage.meta.page + 1
        : undefined,
  });

  useRefreshOnFocus(ticketsQuery.refetch);

  if (ticketsQuery.isLoading) {
    return <Loading message="Buscando seus atendimentos..." />;
  }

  const tickets = Array.from(
    new Map(
      (ticketsQuery.data?.pages.flatMap((page) => page.data) ?? []).map(
        (ticket) => [ticket.id, ticket],
      ),
    ).values(),
  );
  const total = ticketsQuery.data?.pages[0]?.meta.total ?? 0;
  const unreadCount = tickets.reduce(
    (sum, ticket) => sum + (ticket.unreadCount ?? 0),
    0,
  );

  return (
    <Screen
      onRefresh={ticketsQuery.refetch}
      refreshing={ticketsQuery.isRefetching && !ticketsQuery.isFetchingNextPage}
      scroll
    >
      <View style={styles.container}>
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.heroIcon}>
              <MaterialIcons
                color={colors.surface}
                name="support-agent"
                size={28}
              />
            </View>

            <View
              style={[
                styles.connectionBadge,
                isConnected
                  ? styles.connectionBadgeOnline
                  : styles.connectionBadgeOffline,
              ]}
            >
              <View
                style={[
                  styles.connectionDot,
                  isConnected
                    ? styles.connectionDotOnline
                    : styles.connectionDotOffline,
                ]}
              />
              <Text style={styles.connectionText}>
                {isConnected ? 'Tempo real' : 'Sincronizando'}
              </Text>
            </View>
          </View>

          <View style={styles.heroText}>
            <Text style={styles.eyebrow}>Converse com a equipe certa</Text>
            <Text style={styles.title}>Atendimento e Suporte</Text>
            <Text style={styles.subtitle}>
              Tire dúvidas sobre o aplicativo ou acompanhe um problema ligado
              aos serviços municipais.
            </Text>
          </View>

          <Button
            onPress={() => router.push('/support/new' as Href)}
            title="Abrir novo atendimento"
            variant="secondary"
          />
        </View>

        {connectionError && !isConnected ? (
          <View style={styles.offlineNotice}>
            <MaterialIcons color={colors.warning} name="wifi-off" size={19} />
            <Text style={styles.offlineText}>
              O tempo real está reconectando. Você ainda pode atualizar e enviar
              mensagens pela internet.
            </Text>
          </View>
        ) : null}

        <View style={styles.summaryRow}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryValue}>{total}</Text>
            <Text style={styles.summaryLabel}>Atendimentos</Text>
          </View>

          <View style={styles.summaryCard}>
            <Text style={styles.summaryValue}>{unreadCount}</Text>
            <Text style={styles.summaryLabel}>Mensagens não lidas</Text>
          </View>
        </View>

        {ticketsQuery.isError ? (
          <View style={styles.feedbackCard}>
            <EmptyState
              description="Verifique sua conexão e tente novamente."
              title="Não foi possível carregar"
            />
            <Button
              onPress={() => ticketsQuery.refetch()}
              title="Tentar novamente"
            />
          </View>
        ) : null}

        {!ticketsQuery.isError && tickets.length === 0 ? (
          <View style={styles.feedbackCard}>
            <EmptyState
              description="Quando precisar de ajuda, abra um atendimento e acompanhe toda a conversa por aqui."
              title="Nenhum atendimento ainda"
            />
            <Button
              onPress={() => router.push('/support/new' as Href)}
              title="Pedir ajuda"
            />
          </View>
        ) : null}

        {tickets.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Suas conversas</Text>

            <View style={styles.list}>
              {tickets.map((ticket) => (
                <SupportTicketCard key={ticket.id} ticket={ticket} />
              ))}
            </View>

            {ticketsQuery.hasNextPage ? (
              <Button
                disabled={ticketsQuery.isFetchingNextPage}
                isLoading={ticketsQuery.isFetchingNextPage}
                onPress={() => ticketsQuery.fetchNextPage()}
                title="Carregar mais"
                variant="secondary"
              />
            ) : null}
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

function SupportTicketCard({ ticket }: { ticket: SupportTicket }) {
  const unreadCount = ticket.unreadCount ?? 0;

  return (
    <Pressable
      accessibilityLabel={`Atendimento ${ticket.protocol}. ${getSupportCategoryLabel(ticket.category)}`}
      accessibilityRole="button"
      android_ripple={{ color: colors.primaryLight }}
      onPress={() =>
        router.push({
          pathname: '/support/[id]',
          params: { id: ticket.id },
        } as unknown as Href)
      }
      style={({ pressed }) => [styles.ticketCard, pressed && styles.pressed]}
    >
      <View style={styles.ticketTop}>
        <View style={styles.ticketIcon}>
          <MaterialIcons color={colors.primary} name="forum" size={22} />
        </View>

        <View style={styles.ticketTitleArea}>
          <Text style={styles.ticketScope}>{getSupportScopeLabel(ticket.scope)}</Text>
          <Text numberOfLines={1} style={styles.ticketTitle}>
            {getSupportCategoryLabel(ticket.category)}
          </Text>
          <Text style={styles.protocol}>{ticket.protocol}</Text>
        </View>

        {unreadCount > 0 ? (
          <View style={styles.unreadBadge}>
            <Text style={styles.unreadText}>
              {unreadCount > 99 ? '99+' : unreadCount}
            </Text>
          </View>
        ) : (
          <MaterialIcons color={colors.textMuted} name="chevron-right" size={25} />
        )}
      </View>

      {ticket.lastMessage ? (
        <Text numberOfLines={2} style={styles.lastMessage}>
          {ticket.lastMessage.sender.displayName}: {ticket.lastMessage.content}
        </Text>
      ) : null}

      {ticket.serviceRequest ? (
        <View style={styles.requestReference}>
          <MaterialIcons color={colors.primary} name="assignment" size={17} />
          <Text numberOfLines={1} style={styles.requestReferenceText}>
            {ticket.serviceRequest.categoryName}
          </Text>
        </View>
      ) : null}

      <View style={styles.ticketFooter}>
        <SupportStatusBadge status={ticket.status} />
        <View style={styles.dateRow}>
          <MaterialIcons color={colors.textMuted} name="schedule" size={15} />
          <Text style={styles.dateText}>
            {formatSupportDate(ticket.lastMessageAt)}
          </Text>
        </View>
      </View>

      <Text numberOfLines={1} style={styles.responsible}>
        Responsável: {ticket.responsibleLabel}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
    paddingBottom: spacing.xl,
  },
  heroCard: {
    backgroundColor: colors.primary,
    borderRadius: 28,
    elevation: 7,
    gap: spacing.lg,
    padding: spacing.lg,
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
  },
  heroTop: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  heroIcon: {
    alignItems: 'center',
    backgroundColor: colors.primaryDark,
    borderColor: 'rgba(255,255,255,0.25)',
    borderRadius: radii.lg,
    borderWidth: 1,
    height: 50,
    justifyContent: 'center',
    width: 50,
  },
  connectionBadge: {
    alignItems: 'center',
    borderRadius: 999,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
  },
  connectionBadgeOnline: {
    backgroundColor: 'rgba(220,252,231,0.18)',
  },
  connectionBadgeOffline: {
    backgroundColor: 'rgba(254,240,199,0.2)',
  },
  connectionDot: {
    borderRadius: 5,
    height: 9,
    width: 9,
  },
  connectionDotOnline: {
    backgroundColor: colors.successLight,
  },
  connectionDotOffline: {
    backgroundColor: colors.warningLight,
  },
  connectionText: {
    color: colors.surface,
    fontSize: 12,
    fontWeight: '900',
  },
  heroText: {
    gap: spacing.sm,
  },
  eyebrow: {
    color: colors.primaryLight,
    fontSize: 12,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  title: {
    color: colors.surface,
    fontSize: 27,
    fontWeight: '900',
    lineHeight: 33,
  },
  subtitle: {
    color: colors.primaryLight,
    fontSize: 14,
    lineHeight: 21,
  },
  offlineNotice: {
    alignItems: 'flex-start',
    backgroundColor: colors.warningLight,
    borderRadius: radii.md,
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
  },
  offlineText: {
    color: colors.warning,
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 19,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  summaryCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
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
  feedbackCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.md,
  },
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '900',
  },
  list: {
    gap: spacing.md,
  },
  ticketCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 24,
    borderWidth: 1,
    elevation: 3,
    gap: spacing.md,
    overflow: 'hidden',
    padding: spacing.md,
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
  ticketTop: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
  },
  ticketIcon: {
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    borderRadius: radii.md,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  ticketTitleArea: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  ticketScope: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  ticketTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '900',
  },
  protocol: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  unreadBadge: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 999,
    justifyContent: 'center',
    minHeight: 28,
    minWidth: 28,
    paddingHorizontal: 7,
  },
  unreadText: {
    color: colors.surface,
    fontSize: 12,
    fontWeight: '900',
  },
  lastMessage: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  requestReference: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.sm,
  },
  requestReferenceText: {
    color: colors.primaryDark,
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
  },
  ticketFooter: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'space-between',
  },
  dateRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
  },
  dateText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  responsible: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
});
