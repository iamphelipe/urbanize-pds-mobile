import { api } from '@/src/lib/api';
import {
  AppNotification,
  NotificationPage,
  NotificationUnreadCount,
} from '@/src/types';

export type NotificationListParams = {
  page?: number;
  limit?: number;
  unreadOnly?: boolean;
};

export const notificationQueryKeys = {
  all: (userId: string | null) => ['notifications', userId] as const,
  lists: (userId: string | null) =>
    [...notificationQueryKeys.all(userId), 'list'] as const,
  list: (
    userId: string | null,
    params: Pick<NotificationListParams, 'limit' | 'unreadOnly'>,
  ) =>
    [
      ...notificationQueryKeys.lists(userId),
      {
        limit: params.limit,
        unreadOnly: Boolean(params.unreadOnly),
      },
    ] as const,
  unreadCount: (userId: string | null) =>
    [...notificationQueryKeys.all(userId), 'unread-count'] as const,
};

export const notificationService = {
  async list(params: NotificationListParams = {}) {
    const response = await api.get<NotificationPage>('/notifications', {
      params: {
        page: params.page,
        limit: params.limit,
        unreadOnly: params.unreadOnly,
      },
    });

    return response.data;
  },

  async unreadCount() {
    const response = await api.get<NotificationUnreadCount>(
      '/notifications/unread-count',
    );

    return response.data;
  },

  async markRead(id: string) {
    const response = await api.patch<AppNotification>(
      `/notifications/${encodeURIComponent(id)}/read`,
    );

    return response.data;
  },

  async markAllRead() {
    const response = await api.patch<NotificationUnreadCount>(
      '/notifications/read-all',
    );

    return response.data;
  },
};
