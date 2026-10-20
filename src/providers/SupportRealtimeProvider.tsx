import {
  createContext,
  type PropsWithChildren,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import {
  createSupportRealtimeSocket,
  type SupportRealtimeSocket,
} from '@/src/lib/supportRealtime';
import { queryClient } from '@/src/lib/queryClient';
import { useAuthStore } from '@/src/store/authStore';
import type {
  SupportMessage,
  SupportTicketEventPayload,
} from '@/src/types/support';

type SupportRealtimeContextValue = {
  socket: SupportRealtimeSocket | null;
  isConnected: boolean;
  connectionError: string | null;
};

const SupportRealtimeContext = createContext<SupportRealtimeContextValue>({
  socket: null,
  isConnected: false,
  connectionError: null,
});

function invalidateTicketQueries(userId: string, ticketId?: string) {
  void queryClient.invalidateQueries({ queryKey: ['support-tickets', userId] });
  void queryClient.invalidateQueries({ queryKey: ['support-ticket-unread', userId] });

  if (ticketId) {
    void queryClient.invalidateQueries({
      queryKey: ['support-ticket', userId, ticketId],
    });
    void queryClient.invalidateQueries({
      queryKey: ['support-messages', userId, ticketId],
    });
  }
}

export function SupportRealtimeProvider({ children }: PropsWithChildren) {
  const token = useAuthStore((state) => state.token);
  const userId = useAuthStore((state) => state.user?.id);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const realtimeConfiguration = useMemo(() => {
    if (!token || !userId) {
      return {
        socket: null,
        error: null,
      };
    }

    try {
      return {
        socket: createSupportRealtimeSocket(),
        error: null,
      };
    } catch (error) {
      return {
        socket: null,
        error:
          error instanceof Error
            ? error.message
            : 'Atendimento em tempo real indisponível.',
      };
    }
  }, [token, userId]);
  const socket = realtimeConfiguration.socket;

  useEffect(() => {
    if (!socket || !userId) {
      return;
    }

    const realtimeSocket: SupportRealtimeSocket = socket;
    const activeUserId = userId;

    const handleConnect = () => {
      setIsConnected(true);
      setConnectionError(null);
      invalidateTicketQueries(activeUserId);
      void queryClient.invalidateQueries({ queryKey: ['support-ticket', activeUserId] });
      void queryClient.invalidateQueries({ queryKey: ['support-messages', activeUserId] });
    };

    const handleDisconnect = () => {
      setIsConnected(false);
    };

    const handleConnectError = (error: Error) => {
      setIsConnected(false);
      setConnectionError(error.message || 'Atendimento em tempo real indisponível.');
    };

    const handleTicketEvent = (payload: SupportTicketEventPayload) => {
      invalidateTicketQueries(activeUserId, payload.id);
    };

    const handleMessage = (message: SupportMessage) => {
      invalidateTicketQueries(activeUserId, message.ticketId);
    };

    const handleAppStateChange = (status: AppStateStatus) => {
      if (status === 'active') {
        if (!realtimeSocket.connected) {
          realtimeSocket.connect();
        }

        return;
      }

      if (realtimeSocket.connected) {
        realtimeSocket.disconnect();
      }
    };

    realtimeSocket.on('connect', handleConnect);
    realtimeSocket.on('disconnect', handleDisconnect);
    realtimeSocket.on('connect_error', handleConnectError);
    realtimeSocket.on('support:ticket:created', handleTicketEvent);
    realtimeSocket.on('support:ticket:updated', handleTicketEvent);
    realtimeSocket.on('support:ticket:transferred', handleTicketEvent);
    realtimeSocket.on('support:message:created', handleMessage);

    const appStateSubscription = AppState.addEventListener(
      'change',
      handleAppStateChange,
    );

    if (
      AppState.currentState !== 'background' &&
      AppState.currentState !== 'inactive'
    ) {
      realtimeSocket.connect();
    }

    return () => {
      appStateSubscription.remove();
      realtimeSocket.disconnect();
      realtimeSocket.removeAllListeners();
    };
  }, [socket, userId]);

  const value = useMemo(
    () => ({
      socket,
      isConnected,
      connectionError: connectionError ?? realtimeConfiguration.error,
    }),
    [connectionError, isConnected, realtimeConfiguration.error, socket],
  );

  return (
    <SupportRealtimeContext.Provider value={value}>
      {children}
    </SupportRealtimeContext.Provider>
  );
}

export function useSupportRealtime() {
  return useContext(SupportRealtimeContext);
}
