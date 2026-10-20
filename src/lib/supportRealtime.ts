import { io, type Socket } from 'socket.io-client';

import { ApiRequestError } from '@/src/lib/api';
import { getAuthToken } from '@/src/storage/authTokenStorage';
import type {
  SendSupportMessagePayload,
  SupportClientToServerEvents,
  SupportMessage,
  SupportServerToClientEvents,
} from '@/src/types/support';

export type SupportRealtimeSocket = Socket<
  SupportServerToClientEvents,
  SupportClientToServerEvents
>;

function getSupportRealtimeUrl() {
  const configuredUrl = process.env.EXPO_PUBLIC_REALTIME_URL?.trim();
  const apiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  const realtimeUrl = configuredUrl || apiUrl?.replace(/\/api\/?$/i, '');

  if (!realtimeUrl || !/^https?:\/\//i.test(realtimeUrl)) {
    throw new Error('Endereço do atendimento em tempo real não configurado.');
  }

  return realtimeUrl.replace(/\/$/, '');
}

function createRealtimeError(
  response?: {
    error?: {
      statusCode: number;
      message: string;
    };
  },
  fallback = 'Não foi possível concluir a ação em tempo real.',
) {
  return new ApiRequestError({
    message: response?.error?.message ?? fallback,
    status: response?.error?.statusCode,
  });
}

export function createSupportRealtimeSocket() {
  return io(
    getSupportRealtimeUrl(),
    {
      autoConnect: false,
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      randomizationFactor: 0.4,
      auth: (complete) => {
        void getAuthToken()
          .then((token) => complete({ token: token ?? '' }))
          .catch(() => complete({ token: '' }));
      },
    },
  ) as SupportRealtimeSocket;
}

export function joinSupportTicket(
  socket: SupportRealtimeSocket,
  ticketId: string,
) {
  return new Promise<void>((resolve, reject) => {
    socket.timeout(10000).emit(
      'support:ticket:join',
      { ticketId },
      (timeoutError, response) => {
        if (timeoutError) {
          reject(
            new ApiRequestError({
              message: 'A conexão em tempo real demorou para responder.',
            }),
          );
          return;
        }

        if (!response?.ok) {
          reject(createRealtimeError(response));
          return;
        }

        resolve();
      },
    );
  });
}

export function leaveSupportTicket(
  socket: SupportRealtimeSocket,
  ticketId: string,
) {
  if (!socket.connected) {
    return;
  }

  socket.emit('support:ticket:leave', { ticketId }, () => undefined);
}

export function sendSupportMessageRealtime(
  socket: SupportRealtimeSocket,
  ticketId: string,
  payload: SendSupportMessagePayload,
) {
  return new Promise<SupportMessage>((resolve, reject) => {
    socket.timeout(10000).emit(
      'support:message:send',
      {
        ticketId,
        ...payload,
      },
      (timeoutError, response) => {
        if (timeoutError) {
          reject(
            new ApiRequestError({
              message: 'Não houve confirmação da mensagem em tempo real.',
            }),
          );
          return;
        }

        if (!response?.ok || !response.data) {
          reject(createRealtimeError(response, 'Não foi possível enviar a mensagem.'));
          return;
        }

        resolve(response.data);
      },
    );
  });
}

export function markSupportTicketReadRealtime(
  socket: SupportRealtimeSocket,
  ticketId: string,
) {
  return new Promise<void>((resolve, reject) => {
    socket.timeout(10000).emit(
      'support:ticket:read',
      { ticketId },
      (timeoutError, response) => {
        if (timeoutError) {
          reject(
            new ApiRequestError({
              message: 'Não foi possível confirmar a leitura em tempo real.',
            }),
          );
          return;
        }

        if (!response?.ok) {
          reject(createRealtimeError(response));
          return;
        }

        resolve();
      },
    );
  });
}
