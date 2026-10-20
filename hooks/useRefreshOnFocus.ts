import { useFocusEffect } from 'expo-router/react-navigation';
import {
  useCallback,
  useEffect,
  useRef,
} from 'react';

type RefreshCallback =
  () => Promise<unknown> | unknown;

export function useRefreshOnFocus(
  refresh: RefreshCallback,
) {
  const isFirstFocus = useRef(true);
  const refreshRef = useRef(refresh);

  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  useFocusEffect(
    useCallback(() => {
      if (isFirstFocus.current) {
        isFirstFocus.current = false;
        return;
      }

      void Promise.resolve(
        refreshRef.current(),
      ).catch(() => undefined);
    }, []),
  );
}
