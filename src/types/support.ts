export type SupportTicketScope = 'PLATFORM' | 'MUNICIPAL_SERVICE';

export type SupportPlatformCategory =
  | 'ACCOUNT_ACCESS'
  | 'ACCOUNT_DATA'
  | 'TECHNICAL_ERROR'
  | 'OTHER';

export type SupportMunicipalCategory =
  | 'SERVICE_REQUEST_DELAY'
  | 'SERVICE_REQUEST_EXECUTION'
  | 'SERVICE_REQUEST_RESULT'
  | 'MUNICIPAL_GENERAL'
  | 'OTHER';

export type SupportTicketCategory =
  | SupportPlatformCategory
  | SupportMunicipalCategory;

export type SupportTicketStatus =
  | 'NEW'
  | 'IN_PROGRESS'
  | 'WAITING_CITIZEN'
  | 'RESOLVED'
  | 'CLOSED'
  | 'CANCELED';

export type SupportTicketOwnerType =
  | 'ADMIN'
  | 'MUNICIPALITY'
  | 'DEPARTMENT';

export type SupportMessageVisibility = 'PUBLIC' | 'INTERNAL';
export type SupportMessageType = 'USER' | 'SYSTEM';

export type SupportSenderRole =
  | 'CITIZEN'
  | 'ADMIN'
  | 'MANAGER'
  | 'DEPARTMENT_MANAGER'
  | null;

export type SupportMessage = {
  id: string;
  ticketId: string;
  content: string;
  visibility: SupportMessageVisibility;
  type: SupportMessageType;
  clientMessageId?: string;
  createdAt: string;
  sender: {
    role: SupportSenderRole;
    displayName: string;
  };
};

export type SupportTicket = {
  id: string;
  protocol: string;
  scope: SupportTicketScope;
  category: SupportTicketCategory;
  status: SupportTicketStatus;
  ownerType: SupportTicketOwnerType;
  municipality: {
    id: string;
    name: string;
    state: string;
  } | null;
  department: {
    id: string;
    name: string;
  } | null;
  serviceRequest: {
    id: string;
    status: string;
    categoryName: string;
    description: string;
  } | null;
  responsibleLabel: string;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  closedAt: string | null;
  canceledAt: string | null;
  unreadCount?: number;
  lastMessage?: SupportMessage;
};

export type SupportTicketListResponse = {
  data: SupportTicket[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type SupportMessageListResponse = {
  data: SupportMessage[];
  meta: {
    nextCursor?: string;
    hasMore: boolean;
  };
};

export type CreateSupportTicketPayload = {
  scope: SupportTicketScope;
  category: SupportTicketCategory;
  serviceRequestId?: string;
  message: string;
};

export type SendSupportMessagePayload = {
  content: string;
  visibility: 'PUBLIC';
  clientMessageId: string;
};

export type SupportTicketEventPayload = {
  id: string;
  protocol?: string;
  status?: SupportTicketStatus;
  ownerType?: SupportTicketOwnerType;
  municipalityId?: string | null;
  departmentId?: string | null;
  responsibleLabel?: string;
  lastMessageAt?: string;
  updatedAt?: string;
};

export type SupportReadEvent = {
  ticketId: string;
  readerRole: SupportSenderRole;
  lastReadAt: string;
};

export type SupportTypingEvent = {
  ticketId: string;
  role: SupportSenderRole;
  displayName: string;
};

export type SupportSocketError = {
  statusCode: number;
  message: string;
  issues?: {
    field: string;
    message: string;
  }[];
};

export type SupportAcknowledge<T> = (payload: {
  ok: boolean;
  data?: T;
  error?: SupportSocketError;
}) => void;

export interface SupportServerToClientEvents {
  'support:ticket:created': (payload: SupportTicketEventPayload) => void;
  'support:ticket:updated': (payload: SupportTicketEventPayload) => void;
  'support:ticket:transferred': (payload: SupportTicketEventPayload) => void;
  'support:message:created': (payload: SupportMessage) => void;
  'support:ticket:read': (payload: SupportReadEvent) => void;
  'support:typing': (payload: SupportTypingEvent) => void;
}

export interface SupportClientToServerEvents {
  'support:ticket:join': (
    payload: { ticketId: string },
    acknowledge: SupportAcknowledge<{ ticketId: string }>,
  ) => void;
  'support:ticket:leave': (
    payload: { ticketId: string },
    acknowledge: SupportAcknowledge<{ ticketId: string }>,
  ) => void;
  'support:message:send': (
    payload: SendSupportMessagePayload & { ticketId: string },
    acknowledge: SupportAcknowledge<SupportMessage>,
  ) => void;
  'support:ticket:read': (
    payload: { ticketId: string },
    acknowledge: SupportAcknowledge<{
      ticketId: string;
      lastReadAt: string;
    }>,
  ) => void;
  'support:typing': (payload: { ticketId: string }) => void;
}
