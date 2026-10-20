export type NotificationType =
  | 'SERVICE_REQUEST_CREATED'
  | 'SERVICE_REQUEST_ROUTED'
  | 'SERVICE_REQUEST_EXECUTOR_ASSIGNED'
  | 'SERVICE_REQUEST_STATUS_CHANGED'
  | 'SERVICE_REQUEST_PRIORITY_CHANGED'
  | 'SERVICE_REQUEST_COMPLETION_SUBMITTED'
  | 'SERVICE_REQUEST_COMPLETION_REJECTED'
  | (string & {});

export type NotificationData = {
  serviceRequestId?: unknown;
  oldStatus?: unknown;
  newStatus?: unknown;
  oldPriority?: unknown;
  newPriority?: unknown;
  [key: string]: unknown;
};

export type AppNotification = {
  id: string;
  userId: string;
  municipalityId: string | null;
  type: NotificationType;
  title: string;
  message: string;
  data: NotificationData | null;
  readAt: string | null;
  createdAt: string;
};

export type NotificationPageMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type NotificationPage = {
  data: AppNotification[];
  meta: NotificationPageMeta;
};

export type NotificationUnreadCount = {
  count: number;
};
