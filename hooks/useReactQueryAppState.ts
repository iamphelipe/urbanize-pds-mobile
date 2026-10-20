import { focusManager } from '@tanstack/react-query';
import { useEffect } from 'react';
import {
  AppState,
  Platform,
} from 'react-native';
import type { AppStateStatus } from 'react-native';

function handleAppStateChange(
  status: AppStateStatus,
) {
  focusManager.setFocused(status === 'active');
}

export function useReactQueryAppState() {
  useEffect(() => {
    if (Platform.OS === 'web') {
      return undefined;
    }

    focusManager.setFocused(
      AppState.currentState === 'active',
    );

    const subscription = AppState.addEventListener(
      'change',
      handleAppStateChange,
    );

    return () => {
      subscription.remove();
      focusManager.setFocused(undefined);
    };
  }, []);
}
