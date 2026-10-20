import NetInfo from '@react-native-community/netinfo';
import { useEffect } from 'react';
import {
  AppState,
  Platform,
} from 'react-native';
import type { AppStateStatus } from 'react-native';

import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { queryClient } from '@/src/lib/queryClient';
import { syncPendingServiceRequests } from '@/src/offline/pendingServiceRequestSync';
import { useAuthStore } from '@/src/store/authStore';

function isNetworkReallyAvailable(
  isConnected: boolean | null,
  isInternetReachable: boolean | null,
) {
  return (
    isConnected === true &&
    isInternetReachable !== false
  );
}

export function usePendingServiceRequestSync() {
  const isOnline = useOnlineStatus();

  const userId = useAuthStore(
    (state) => state.user?.id ?? null,
  );

  const authStatus = useAuthStore(
    (state) => state.status,
  );

  useEffect(() => {
    if (
      Platform.OS === 'web' ||
      !isOnline ||
      authStatus !== 'authenticated' ||
      !userId
    ) {
      return undefined;
    }

    const activeUserId = userId;
    let cancelled = false;
    let previousAppState = AppState.currentState;

    async function syncPendingRequests() {
      try {
        if (
          cancelled ||
          AppState.currentState !== 'active'
        ) {
          return;
        }

        const networkState = await NetInfo.fetch();

        if (
          cancelled ||
          !isNetworkReallyAvailable(
            networkState.isConnected,
            networkState.isInternetReachable,
          )
        ) {
          return;
        }

        const result =
          await syncPendingServiceRequests(activeUserId);

        if (
          cancelled ||
          useAuthStore.getState().user?.id !== activeUserId ||
          result.total === 0
        ) {
          return;
        }

        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: [
              'pending-service-requests',
              activeUserId,
            ],
          }),
          queryClient.invalidateQueries({
            queryKey: ['service-requests', activeUserId],
          }),
        ]);
      } catch (error) {
        if (!cancelled) {
          console.log(
            '[Urbanize Offline Sync] Não foi possível sincronizar a fila.',
            error,
          );
        }
      }
    }

    function handleAppStateChange(
      nextAppState: AppStateStatus,
    ) {
      const becameActive =
        previousAppState !== 'active' &&
        nextAppState === 'active';

      previousAppState = nextAppState;

      if (becameActive) {
        void syncPendingRequests();
      }
    }

    void syncPendingRequests();

    const appStateSubscription =
      AppState.addEventListener(
        'change',
        handleAppStateChange,
      );

    return () => {
      cancelled = true;
      appStateSubscription.remove();
    };
  }, [
    authStatus,
    isOnline,
    userId,
  ]);
}
