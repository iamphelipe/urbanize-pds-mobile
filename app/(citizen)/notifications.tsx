import { MaterialIcons } from "@expo/vector-icons";
import {
  InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Href, router } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useRefreshOnFocus } from "@/hooks/useRefreshOnFocus";

import { Button } from "@/src/components/Button";
import { EmptyState } from "@/src/components/EmptyState";
import { Loading } from "@/src/components/Loading";
import { Screen } from "@/src/components/Screen";
import {
  notificationQueryKeys,
  notificationService,
} from "@/src/services/notificationService";
import { useAuthStore } from "@/src/store/authStore";
import { colors, radii, spacing } from "@/src/theme/theme";
import {
  AppNotification,
  NotificationPage,
  NotificationType,
} from "@/src/types";

const NOTIFICATION_PAGE_LIMIT = 20;

type NotificationFilter = "all" | "unread";

type MarkReadVariables = {
  id: string;
  wasUnread: boolean;
  userId: string;
};

type MarkAllReadVariables = {
  userId: string;
};

export default function NotificationsScreen() {
  const isOnline = useOnlineStatus();
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const authStatus = useAuthStore((state) => state.status);
  const canLoadPrivateData = authStatus === "authenticated" && Boolean(userId);
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const unreadOnly = filter === "unread";

  const notificationsQuery = useInfiniteQuery({
    queryKey: notificationQueryKeys.list(userId, {
      limit: NOTIFICATION_PAGE_LIMIT,
      unreadOnly,
    }),
    queryFn: ({ pageParam }) =>
      notificationService.list({
        page: pageParam,
        limit: NOTIFICATION_PAGE_LIMIT,
        unreadOnly,
      }),
    initialPageParam: 1,
    enabled: isOnline && canLoadPrivateData,
    getNextPageParam: (lastPage) =>
      lastPage.meta.page < lastPage.meta.totalPages
        ? lastPage.meta.page + 1
        : undefined,
  });

  const unreadCountQuery = useQuery({
    queryKey: notificationQueryKeys.unreadCount(userId),
    queryFn: notificationService.unreadCount,
    enabled: isOnline && canLoadPrivateData,
  });

  const markReadMutation = useMutation({
    mutationFn: ({ id }: MarkReadVariables) => notificationService.markRead(id),
    onSuccess: (updatedNotification, variables) => {
      const currentAuthState = useAuthStore.getState();

      if (
        currentAuthState.status !== "authenticated" ||
        currentAuthState.user?.id !== variables.userId ||
        updatedNotification.userId !== variables.userId
      ) {
        return;
      }

      updateCachedNotification(
        queryClient,
        variables.userId,
        updatedNotification,
      );

      if (variables.wasUnread) {
        decrementCachedUnreadCount(queryClient, variables.userId);
      }

      void queryClient.invalidateQueries({
        queryKey: notificationQueryKeys.all(variables.userId),
      });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: (_variables: MarkAllReadVariables) =>
      notificationService.markAllRead(),
    onSuccess: (_result, variables) => {
      const currentAuthState = useAuthStore.getState();

      if (
        currentAuthState.status !== "authenticated" ||
        currentAuthState.user?.id !== variables.userId
      ) {
        return;
      }

      queryClient.setQueryData(
        notificationQueryKeys.unreadCount(variables.userId),
        { count: 0 },
      );
      markCachedNotificationsRead(queryClient, variables.userId);

      void queryClient.invalidateQueries({
        queryKey: notificationQueryKeys.all(variables.userId),
      });
    },
  });

  async function refreshNotifications() {
    if (!isOnline || !canLoadPrivateData) {
      return;
    }

    await Promise.all([
      notificationsQuery.refetch(),
      unreadCountQuery.refetch(),
    ]);
  }

  useRefreshOnFocus(refreshNotifications);

  const [fadeAnim] = useState(() => new Animated.Value(0));
  const [translateAnim] = useState(() => new Animated.Value(18));

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 360,
        useNativeDriver: true,
      }),
      Animated.timing(translateAnim, {
        toValue: 0,
        duration: 360,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, translateAnim]);

  const pages = notificationsQuery.data?.pages ?? [];
  const notifications = pages.flatMap((page) => page.data);
  const cachedUnreadCount = notifications.filter(
    (notification) => !notification.readAt,
  ).length;
  const unreadCount = unreadCountQuery.data?.count ?? cachedUnreadCount;
  const hasUnreadNotifications = unreadCount > 0 || cachedUnreadCount > 0;
  const hasCachedData = notifications.length > 0;
  const isInitialLoading = notificationsQuery.isLoading && !hasCachedData;
  const isInitialError = notificationsQuery.isError && !hasCachedData;
  const shouldShowOfflineEmpty = !isOnline && !hasCachedData;
  const canMarkAllRead =
    isOnline && hasUnreadNotifications && !markAllReadMutation.isPending;

  function handleMarkAllRead() {
    const currentAuthState = useAuthStore.getState();
    const currentUserId =
      currentAuthState.status === "authenticated"
        ? currentAuthState.user?.id
        : null;

    if (!currentUserId) {
      return;
    }

    markAllReadMutation.mutate({ userId: currentUserId });
  }

  function handleNotificationPress(notification: AppNotification) {
    const serviceRequestId = getServiceRequestId(notification.data);
    const currentAuthState = useAuthStore.getState();
    const currentUserId =
      currentAuthState.status === "authenticated"
        ? currentAuthState.user?.id
        : null;

    if (!notification.readAt && isOnline && currentUserId) {
      void markReadMutation
        .mutateAsync({
          id: notification.id,
          wasUnread: true,
          userId: currentUserId,
        })
        .catch(() => undefined);
    }

    if (serviceRequestId) {
      router.push({
        pathname: "/requests/[id]",
        params: { id: serviceRequestId },
      } as unknown as Href);
    }
  }

  if (isInitialLoading) {
    return <Loading message="Carregando notificações..." />;
  }

  return (
    <Screen
      onRefresh={refreshNotifications}
      refreshing={
        notificationsQuery.isRefetching || unreadCountQuery.isRefetching
      }
      scroll
    >
      <Animated.View
        style={[
          styles.container,
          {
            opacity: fadeAnim,
            transform: [{ translateY: translateAnim }],
          },
        ]}
      >
        <View style={styles.headerCard}>
          <View style={styles.headerMain}>
            <View style={styles.headerIcon}>
              <MaterialIcons
                color={colors.surface}
                name="notifications"
                size={30}
              />
            </View>

            <View style={styles.headerText}>
              <Text style={styles.eyebrow}>Central</Text>
              <Text numberOfLines={1} style={styles.title}>
                Notificações
              </Text>
              <Text style={styles.subtitle}>
                Acompanhe atualizações das suas solicitações.
              </Text>
            </View>
          </View>

          <Button
            disabled={!canMarkAllRead}
            isLoading={markAllReadMutation.isPending}
            onPress={handleMarkAllRead}
            style={styles.markAllButton}
            title="Marcar todas"
            variant="secondary"
          />
        </View>

        <View style={styles.filters}>
          <FilterButton
            isActive={filter === "all"}
            onPress={() => setFilter("all")}
            title="Todas"
          />
          <FilterButton
            isActive={filter === "unread"}
            onPress={() => setFilter("unread")}
            title="Não lidas"
          />
        </View>

        {!isOnline && hasCachedData ? (
          <View style={styles.offlineNotice}>
            <MaterialIcons color={colors.warning} name="wifi-off" size={18} />
            <Text style={styles.offlineNoticeText}>
              Conecte-se à internet para atualizar suas notificações.
            </Text>
          </View>
        ) : null}

        {isInitialError ? (
          <View style={styles.feedbackCard}>
            <EmptyState
              description="Verifique sua conexão e tente novamente."
              title="Não foi possível carregar suas notificações."
            />
            <Button
              disabled={!isOnline}
              onPress={() => notificationsQuery.refetch()}
              title="Tentar novamente"
            />
          </View>
        ) : null}

        {shouldShowOfflineEmpty ? (
          <View style={styles.feedbackCard}>
            <EmptyState
              description="Conecte-se à internet para atualizar suas notificações."
              title="Sem conexão"
            />
          </View>
        ) : null}

        {!shouldShowOfflineEmpty &&
        !isInitialError &&
        notifications.length === 0 ? (
          <View style={styles.feedbackCard}>
            <EmptyState
              title={
                unreadOnly
                  ? "Você não possui notificações não lidas."
                  : "Você ainda não possui notificações."
              }
            />
          </View>
        ) : null}

        {notifications.length > 0 ? (
          <View style={styles.list}>
            {notificationsQuery.isError ? (
              <View style={styles.inlineError}>
                <MaterialIcons
                  color={colors.warning}
                  name="error-outline"
                  size={18}
                />
                <Text style={styles.inlineErrorText}>
                  Não foi possível atualizar a lista agora.
                </Text>
              </View>
            ) : null}

            {notifications.map((notification) => (
              <NotificationCard
                isMarkingRead={
                  markReadMutation.isPending &&
                  markReadMutation.variables?.id === notification.id
                }
                key={notification.id}
                notification={notification}
                onPress={handleNotificationPress}
              />
            ))}
          </View>
        ) : null}

        {notificationsQuery.hasNextPage ? (
          <Button
            disabled={!isOnline || notificationsQuery.isFetchingNextPage}
            isLoading={notificationsQuery.isFetchingNextPage}
            onPress={() => notificationsQuery.fetchNextPage()}
            title="Carregar mais"
            variant="secondary"
          />
        ) : null}
      </Animated.View>
    </Screen>
  );
}

function FilterButton({
  isActive,
  onPress,
  title,
}: {
  isActive: boolean;
  onPress: () => void;
  title: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isActive }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.filterButton,
        isActive ? styles.filterButtonActive : null,
        pressed ? styles.pressed : null,
      ]}
    >
      <Text
        style={[
          styles.filterButtonText,
          isActive ? styles.filterButtonTextActive : null,
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

function NotificationCard({
  isMarkingRead,
  notification,
  onPress,
}: {
  isMarkingRead: boolean;
  notification: AppNotification;
  onPress: (notification: AppNotification) => void;
}) {
  const isUnread = !notification.readAt;

  return (
    <Pressable
      accessibilityLabel={`${notification.title}. ${notification.message}`}
      accessibilityRole="button"
      android_ripple={{ color: colors.primaryLight }}
      onPress={() => onPress(notification)}
      style={({ pressed }) => [
        styles.notificationCard,
        isUnread ? styles.notificationCardUnread : null,
        pressed ? styles.pressedCard : null,
      ]}
    >
      <View style={styles.notificationTop}>
        <View
          style={[
            styles.notificationIcon,
            isUnread ? styles.notificationIconUnread : null,
          ]}
        >
          <MaterialIcons
            color={isUnread ? colors.surface : colors.primary}
            name={getNotificationIcon(notification.type)}
            size={24}
          />
        </View>

        <View style={styles.notificationTitleArea}>
          <View style={styles.notificationTitleRow}>
            <Text
              numberOfLines={2}
              style={[
                styles.notificationTitle,
                isUnread ? styles.notificationTitleUnread : null,
              ]}
            >
              {notification.title}
            </Text>
            {isUnread ? <View style={styles.unreadDot} /> : null}
          </View>

          <Text style={styles.notificationDate}>
            {formatDateTime(notification.createdAt)}
          </Text>
        </View>

        {isMarkingRead ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <MaterialIcons
            color={colors.textMuted}
            name="chevron-right"
            size={26}
          />
        )}
      </View>

      <Text numberOfLines={3} style={styles.notificationMessage}>
        {notification.message}
      </Text>

      <View style={styles.notificationFooter}>
        <View
          style={[styles.readStatus, isUnread ? styles.readStatusUnread : null]}
        >
          <MaterialIcons
            color={isUnread ? colors.primary : colors.textMuted}
            name={isUnread ? "mark-email-unread" : "mark-email-read"}
            size={15}
          />
          <Text
            style={[
              styles.readStatusText,
              isUnread ? styles.readStatusTextUnread : null,
            ]}
          >
            {isUnread ? "Não lida" : "Lida"}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function getNotificationIcon(
  type: NotificationType,
): keyof typeof MaterialIcons.glyphMap {
  switch (type) {
    case "SERVICE_REQUEST_CREATED":
      return "add-task";
    case "SERVICE_REQUEST_STATUS_CHANGED":
      return "update";
    case "SERVICE_REQUEST_ROUTED":
      return "account-tree";
    case "SERVICE_REQUEST_EXECUTOR_ASSIGNED":
      return "engineering";
    case "SERVICE_REQUEST_PRIORITY_CHANGED":
      return "priority-high";
    case "SERVICE_REQUEST_COMPLETION_SUBMITTED":
      return "task-alt";
    case "SERVICE_REQUEST_COMPLETION_REJECTED":
      return "cancel";
    default:
      return "notifications";
  }
}

function getServiceRequestId(data: AppNotification["data"]) {
  if (!data || typeof data !== "object") {
    return null;
  }

  const value = data.serviceRequestId;

  if (typeof value !== "string") {
    return null;
  }

  const trimmedValue = value.trim();

  return trimmedValue.length > 0 ? trimmedValue : null;
}

function formatDateTime(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Data não informada";
  }

  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
  });
}

function updateCachedNotification(
  queryClient: ReturnType<typeof useQueryClient>,
  userId: string,
  updatedNotification: AppNotification,
) {
  queryClient.setQueriesData<InfiniteData<NotificationPage>>(
    {
      queryKey: notificationQueryKeys.lists(userId),
    },
    (oldData) => {
      if (!oldData) {
        return oldData;
      }

      return {
        ...oldData,
        pages: oldData.pages.map((page) => ({
          ...page,
          data: page.data.map((notification) =>
            notification.id === updatedNotification.id
              ? updatedNotification
              : notification,
          ),
        })),
      };
    },
  );
}

function decrementCachedUnreadCount(
  queryClient: ReturnType<typeof useQueryClient>,
  userId: string,
) {
  queryClient.setQueryData(
    notificationQueryKeys.unreadCount(userId),
    (oldData: { count: number } | undefined) => {
      if (!oldData) {
        return oldData;
      }

      return {
        count: Math.max(oldData.count - 1, 0),
      };
    },
  );
}

function markCachedNotificationsRead(
  queryClient: ReturnType<typeof useQueryClient>,
  userId: string,
) {
  const readAt = new Date().toISOString();

  queryClient.setQueriesData<InfiniteData<NotificationPage>>(
    {
      queryKey: notificationQueryKeys.lists(userId),
    },
    (oldData) => {
      if (!oldData) {
        return oldData;
      }

      return {
        ...oldData,
        pages: oldData.pages.map((page) => ({
          ...page,
          data: page.data.map((notification) => ({
            ...notification,
            readAt: notification.readAt ?? readAt,
          })),
        })),
      };
    },
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
    paddingBottom: spacing.xl,
  },
  headerCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    elevation: 3,
    gap: spacing.md,
    padding: spacing.md,
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
  },
  headerMain: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.md,
  },
  headerIcon: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    height: 52,
    justifyContent: "center",
    width: 52,
  },
  headerText: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  eyebrow: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  title: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "900",
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  markAllButton: {
    alignSelf: "flex-end",
    minHeight: 44,
    paddingHorizontal: spacing.md,
  },
  filters: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.xs,
    padding: spacing.xs,
  },
  filterButton: {
    alignItems: "center",
    borderRadius: radii.md,
    flex: 1,
    justifyContent: "center",
    minHeight: 42,
    paddingHorizontal: spacing.sm,
  },
  filterButtonActive: {
    backgroundColor: colors.primary,
  },
  filterButtonText: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: "900",
  },
  filterButtonTextActive: {
    color: colors.surface,
  },
  pressed: {
    opacity: 0.86,
  },
  offlineNotice: {
    alignItems: "center",
    backgroundColor: colors.warningLight,
    borderColor: colors.warning,
    borderRadius: radii.md,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
  },
  offlineNoticeText: {
    color: colors.warning,
    flex: 1,
    fontSize: 13,
    fontWeight: "800",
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
  list: {
    gap: spacing.md,
  },
  inlineError: {
    alignItems: "center",
    backgroundColor: colors.warningLight,
    borderRadius: radii.md,
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
  },
  inlineErrorText: {
    color: colors.warning,
    flex: 1,
    fontSize: 13,
    fontWeight: "800",
  },
  notificationCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    elevation: 2,
    gap: spacing.md,
    padding: spacing.md,
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
  },
  notificationCardUnread: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.primary,
  },
  pressedCard: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
  notificationTop: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.md,
  },
  notificationIcon: {
    alignItems: "center",
    backgroundColor: colors.primaryLight,
    borderRadius: radii.md,
    height: 46,
    justifyContent: "center",
    width: 46,
  },
  notificationIconUnread: {
    backgroundColor: colors.primary,
  },
  notificationTitleArea: {
    flex: 1,
    gap: spacing.xs,
    minWidth: 0,
  },
  notificationTitleRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.sm,
  },
  notificationTitle: {
    color: colors.text,
    flex: 1,
    fontSize: 16,
    fontWeight: "800",
    lineHeight: 21,
  },
  notificationTitleUnread: {
    fontWeight: "900",
  },
  unreadDot: {
    backgroundColor: colors.primary,
    borderRadius: 999,
    height: 9,
    marginTop: 6,
    width: 9,
  },
  notificationDate: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "800",
  },
  notificationMessage: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  notificationFooter: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  readStatus: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: colors.background,
    borderRadius: 999,
    flexDirection: "row",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
  },
  readStatusUnread: {
    backgroundColor: colors.primaryLight,
  },
  readStatusText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "900",
  },
  readStatusTextUnread: {
    color: colors.primary,
  },
});
