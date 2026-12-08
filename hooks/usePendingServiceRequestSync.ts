import NetInfo from '@react-native-community/netinfo';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { queryClient } from '@/src/lib/queryClient';
import { subscribeToSavedPendingRequests } from '@/src/offline/pendingServiceRequestStorage';
import { syncPendingServiceRequests } from '@/src/offline/pendingServiceRequestSync';
import { useAuthStore } from '@/src/store/authStore';

const INITIAL_RETRY_MS = 5_000;
const MAX_RETRY_MS = 60_000;

export function usePendingServiceRequestSync() {
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const authStatus = useAuthStore((state) => state.status);

  useEffect(() => {
    if (Platform.OS === 'web' || authStatus !== 'authenticated' || !userId) {
      return;
    }

    const activeUserId = userId;
    let cancelled = false;
    let online = false;
    let syncing = false;
    let syncRequested = false;
    let retryDelay = INITIAL_RETRY_MS;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function canSend() {
      const auth = useAuthStore.getState();
      return !cancelled && online && AppState.currentState === 'active' &&
        auth.status === 'authenticated' && auth.user?.id === activeUserId;
    }

    function clearRetry() {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
    }

    async function sync() {
      if (!canSend() || syncing) return;
      syncing = true;
      syncRequested = false;
      let shouldRetry = false;

      try {
        const result = await syncPendingServiceRequests(activeUserId, canSend);
        shouldRetry = result.shouldRetry;

        if (!cancelled && result.total > 0) {
          void queryClient.invalidateQueries({
            queryKey: ['pending-service-requests', activeUserId],
          });

          if (result.sent > 0) {
            void queryClient.invalidateQueries({
              queryKey: ['service-requests', activeUserId],
            });
          }
        }
      } catch (error) {
        if (!cancelled) {
          console.log('[Urbanize Offline Sync] Não foi possível sincronizar a fila.', error);
        }
      } finally {
        syncing = false;

        if (canSend()) {
          if (syncRequested) {
            void sync();
          } else if (shouldRetry) {
            timer = setTimeout(() => {
              timer = undefined;
              void sync();
            }, retryDelay);
            retryDelay = Math.min(retryDelay * 2, MAX_RETRY_MS);
          } else {
            retryDelay = INITIAL_RETRY_MS;
          }
        }
      }
    }

    function requestSync() {
      clearRetry();
      syncRequested = true;
      void sync();
    }

    const unsubscribeNetwork = NetInfo.addEventListener((state) => {
      const wasOnline = online;
      online = state.isConnected === true && state.isInternetReachable !== false;

      if (!online) {
        clearRetry();
      } else if (!wasOnline) {
        retryDelay = INITIAL_RETRY_MS;
        requestSync();
      }
    });
    const unsubscribeQueue = subscribeToSavedPendingRequests((savedUserId) => {
      if (savedUserId === activeUserId) requestSync();
    });
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        requestSync();
      } else {
        clearRetry();
      }
    });

    return () => {
      cancelled = true;
      clearRetry();
      unsubscribeNetwork();
      unsubscribeQueue();
      appStateSubscription.remove();
    };
  }, [authStatus, userId]);
}
