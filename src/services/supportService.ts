import { api } from '@/src/lib/api';
import type {
  CreateSupportTicketPayload,
  SendSupportMessagePayload,
  SupportMessage,
  SupportMessageListResponse,
  SupportTicket,
  SupportTicketListResponse,
  SupportTicketStatus,
} from '@/src/types/support';

function normalizeTicket(data: unknown) {
  const payload = data as {
    data?: SupportTicket;
    ticket?: SupportTicket;
  };

  return payload.data ?? payload.ticket ?? (data as SupportTicket);
}

function normalizeMessage(data: unknown) {
  const payload = data as {
    data?: SupportMessage;
    message?: SupportMessage;
  };

  return payload.data ?? payload.message ?? (data as SupportMessage);
}

export const supportService = {
  async list(page = 1, limit = 20) {
    const response = await api.get<SupportTicketListResponse>(
      '/support/tickets',
      {
        params: { page, limit },
      },
    );

    return response.data;
  },

  async detail(ticketId: string) {
    const response = await api.get(`/support/tickets/${ticketId}`);
    return normalizeTicket(response.data);
  },

  async messages(ticketId: string, cursor?: string, limit = 50) {
    const response = await api.get<SupportMessageListResponse>(
      `/support/tickets/${ticketId}/messages`,
      {
        params: {
          limit,
          ...(cursor ? { cursor } : {}),
        },
      },
    );

    return response.data;
  },

  async create(payload: CreateSupportTicketPayload) {
    const response = await api.post('/support/tickets', payload);
    return normalizeTicket(response.data);
  },

  async sendMessage(
    ticketId: string,
    payload: SendSupportMessagePayload,
  ) {
    const response = await api.post(
      `/support/tickets/${ticketId}/messages`,
      payload,
    );

    return normalizeMessage(response.data);
  },

  async markRead(ticketId: string) {
    const response = await api.post<{
      ticketId: string;
      lastReadAt: string;
    }>(`/support/tickets/${ticketId}/read`);

    return response.data;
  },

  async updateStatus(ticketId: string, status: SupportTicketStatus) {
    const response = await api.patch(`/support/tickets/${ticketId}/status`, {
      status,
    });

    return normalizeTicket(response.data);
  },
};
