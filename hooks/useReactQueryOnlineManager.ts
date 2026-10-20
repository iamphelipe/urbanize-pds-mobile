import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Platform } from 'react-native';

function isNetworkAvailable(
  isConnected: boolean | null,
  isInternetReachable: boolean | null,
) {
  return (
    isConnected === true &&
    isInternetReachable !== false
  );
}

export function useReactQueryOnlineManager() {
  useEffect(() => {
    if (Platform.OS === 'web') {
      return undefined;
    }

    const unsubscribe = NetInfo.addEventListener((state) => {
      onlineManager.setOnline(
        isNetworkAvailable(
          state.isConnected,
          state.isInternetReachable,
        ),
      );
    });

    return unsubscribe;
  }, []);
}
