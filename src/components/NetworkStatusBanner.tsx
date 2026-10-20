import { MaterialIcons } from '@expo/vector-icons';
import {
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import {
  colors,
  spacing,
} from '@/src/theme/theme';

const RECONNECTED_MESSAGE_DURATION = 3000;

export function NetworkStatusBanner() {
  const isOnline = useOnlineStatus();
  const wasOfflineRef = useRef(false);
  const [showReconnected, setShowReconnected] =
    useState(false);

  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
      return undefined;
    }

    if (!wasOfflineRef.current) {
      return undefined;
    }

    wasOfflineRef.current = false;

    const showTimeout = setTimeout(() => {
      setShowReconnected(true);
    }, 0);

    const hideTimeout = setTimeout(() => {
      setShowReconnected(false);
    }, RECONNECTED_MESSAGE_DURATION);

    return () => {
      clearTimeout(showTimeout);
      clearTimeout(hideTimeout);
    };
  }, [isOnline]);

  if (isOnline && !showReconnected) {
    return null;
  }

  const isOffline = !isOnline;

  return (
    <SafeAreaView
      edges={['top']}
      style={[
        styles.safeArea,
        isOffline
          ? styles.offlineBackground
          : styles.onlineBackground,
      ]}
    >
      <View
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        style={styles.content}
      >
        <MaterialIcons
          color={
            isOffline
              ? colors.warning
              : colors.success
          }
          name={
            isOffline
              ? 'wifi-off'
              : 'check-circle'
          }
          size={18}
        />

        <Text
          style={[
            styles.text,
            isOffline
              ? styles.offlineText
              : styles.onlineText,
          ]}
        >
          {isOffline
            ? 'Sem conexão com a internet'
            : 'Conexão restabelecida'}
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    width: '100%',
    zIndex: 1000,
  },
  content: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  offlineBackground: {
    backgroundColor: colors.warningLight,
  },
  onlineBackground: {
    backgroundColor: colors.successLight,
  },
  text: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  offlineText: {
    color: colors.warning,
  },
  onlineText: {
    color: colors.success,
  },
});
