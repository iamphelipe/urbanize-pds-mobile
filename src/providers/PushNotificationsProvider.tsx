import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Href, router } from 'expo-router';
import { onlineManager } from '@tanstack/react-query';
import {
  type PropsWithChildren,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppState, Platform } from 'react-native';

import { useOnlineStatus } from '@/hooks/useOnlineStatus';

import {
  activatePushNotificationSession,
  clearPushNotificationCleanupToken,
  enqueuePushNotificationOperation,
  isPushNotificationSessionActive,
  setPushNotificationCleanupToken,
  type PushNotificationSession,
} from '@/src/lib/pushNotifications';
import { queryClient } from '@/src/lib/queryClient';
import {
  notificationQueryKeys,
  notificationService,
} from '@/src/services/notificationService';
import {
  pushTokenService,
  type PushTokenPlatform,
} from '@/src/services/pushTokenService';
import {
  getStoredPushRegistration,
  savePushRegistration,
} from '@/src/storage/pushRegistrationStorage';
import { useAuthStore } from '@/src/store/authStore';

const ANDROID_NOTIFICATION_CHANNEL_ID = 'default';
const permissionRequestAttemptedForUsers = new Set<string>();

if (Platform.OS === 'ios' || Platform.OS === 'android') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

function getPushPlatform(): PushTokenPlatform | null {
  if (Platform.OS === 'ios') {
    return 'IOS';
  }

  if (Platform.OS === 'android') {
    return 'ANDROID';
  }

  return null;
}

function getProjectId() {
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;

  return typeof projectId === 'string' && projectId.trim().length > 0
    ? projectId.trim()
    : null;
}

function hasNotificationPermission(
  permissions: Notifications.NotificationPermissionsStatus,
) {
  if (permissions.granted) {
    return true;
  }

  if (Platform.OS !== 'ios') {
    return false;
  }

  return (
    permissions.ios?.status ===
      Notifications.IosAuthorizationStatus.AUTHORIZED ||
    permissions.ios?.status ===
      Notifications.IosAuthorizationStatus.PROVISIONAL
  );
}

async function ensureNotificationPermission(userId: string) {
  let permissions = await Notifications.getPermissionsAsync();

  if (hasNotificationPermission(permissions)) {
    return true;
  }

  if (
    !permissions.canAskAgain ||
    permissionRequestAttemptedForUsers.has(userId)
  ) {
    return false;
  }

  permissionRequestAttemptedForUsers.add(userId);
  permissions = await Notifications.requestPermissionsAsync();

  return hasNotificationPermission(permissions);
}

function isCurrentCitizenSession(
  pushSession: PushNotificationSession,
) {
  const state = useAuthStore.getState();

  return (
    isPushNotificationSessionActive(pushSession) &&
    state.status === 'authenticated' &&
    !state.isSigningOut &&
    state.user?.role === 'CITIZEN' &&
    state.user.id === pushSession.userId
  );
}

function invalidateNotificationQueries(userId: string) {
  return queryClient.invalidateQueries({
    queryKey: notificationQueryKeys.all(userId),
  });
}

function enqueueNotificationQueryInvalidation(
  pushSession: PushNotificationSession,
) {
  return enqueuePushNotificationOperation(
    pushSession,
    'invalidate-notification-queries',
    async () => {
      if (!isCurrentCitizenSession(pushSession)) {
        return;
      }

      await invalidateNotificationQueries(pushSession.userId);
    },
  );
}

function clearSystemNotificationBadge() {
  void Notifications.setBadgeCountAsync(0).catch(() => undefined);
}

function getOptionalString(value: unknown) {
  if (typeof value !== 'string') {
    return null;
  }

  const normalizedValue = value.trim();

  return normalizedValue.length > 0 ? normalizedValue : null;
}

function processNotificationResponse(
  response: Notifications.NotificationResponse,
  pushSession: PushNotificationSession,
) {
  if (!isCurrentCitizenSession(pushSession)) {
    return;
  }

  const data = response.notification.request.content.data;
  const notificationId = getOptionalString(data?.notificationId);
  const serviceRequestId = getOptionalString(data?.serviceRequestId);

  if (notificationId) {
    void enqueuePushNotificationOperation(
      pushSession,
      `mark-read:${notificationId}`,
      async () => {
        try {
          await notificationService.markRead(notificationId);
        } finally {
          if (isCurrentCitizenSession(pushSession)) {
            await invalidateNotificationQueries(pushSession.userId);
          }
        }
      },
    ).catch(() => undefined);
  } else {
    void enqueueNotificationQueryInvalidation(pushSession).catch(
      () => undefined,
    );
  }

  if (
    serviceRequestId &&
    isCurrentCitizenSession(pushSession)
  ) {
    router.push({
      pathname: '/requests/[id]',
      params: { id: serviceRequestId },
    } as Href);
  }
}

export function PushNotificationsProvider({
  children,
}: PropsWithChildren) {
  const isOnline = useOnlineStatus();
  const isSigningOut = useAuthStore((state) => state.isSigningOut);
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const processedResponseKeysRef = useRef(new Set<string>());
  const [pushSession, setPushSession] =
    useState<PushNotificationSession | null>(null);
  const userId = user?.id ?? null;
  const isEligible =
    status === 'authenticated' &&
    user?.role === 'CITIZEN' &&
    !isSigningOut &&
    Boolean(userId) &&
    Boolean(getPushPlatform());

  useEffect(() => {
    let isCancelled = false;

    if (!isEligible || !userId) {
      return () => {
        isCancelled = true;
      };
    }

    const session = activatePushNotificationSession(userId);

    void Promise.resolve().then(() => {
      if (!isCancelled && isCurrentCitizenSession(session)) {
        setPushSession(session);
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [isEligible, userId]);

  const synchronizePushRegistration = useCallback(
    (
      registrationSession: PushNotificationSession,
      devicePushToken?: Notifications.DevicePushToken,
    ) => {
      const registrationKey = devicePushToken
        ? JSON.stringify(devicePushToken)
        : 'current-device-token';

      return enqueuePushNotificationOperation(
        registrationSession,
        registrationKey,
        async () => {
          const platform = getPushPlatform();

          if (
            !platform ||
            !onlineManager.isOnline() ||
            !isCurrentCitizenSession(registrationSession)
          ) {
            return;
          }

          if (Platform.OS === 'android') {
            await Notifications.setNotificationChannelAsync(
              ANDROID_NOTIFICATION_CHANNEL_ID,
              {
                name: 'Notificações',
                importance: Notifications.AndroidImportance.MAX,
              },
            );
          }

          const hasPermission = await ensureNotificationPermission(
            registrationSession.userId,
          );

          if (!hasPermission) {
            return;
          }

          const projectId = getProjectId();

          if (!projectId) {
            return;
          }

          const expoPushToken = (
            await Notifications.getExpoPushTokenAsync({
              devicePushToken,
              projectId,
            })
          ).data.trim();

          if (
            !expoPushToken ||
            !isCurrentCitizenSession(registrationSession)
          ) {
            return;
          }

          const storedRegistration =
            await getStoredPushRegistration();

          if (
            storedRegistration?.expoPushToken === expoPushToken &&
            storedRegistration.userId === registrationSession.userId
          ) {
            return;
          }

          if (!isCurrentCitizenSession(registrationSession)) {
            return;
          }

          setPushNotificationCleanupToken(
            registrationSession,
            expoPushToken,
          );

          await pushTokenService.registerPushToken({
            expoPushToken,
            platform,
          });

          if (!isCurrentCitizenSession(registrationSession)) {
            return;
          }

          await savePushRegistration({
            expoPushToken,
            userId: registrationSession.userId,
          });
          clearPushNotificationCleanupToken(
            registrationSession,
            expoPushToken,
          );
        },
      );
    },
    [],
  );

  useEffect(() => {
    if (!isEligible || !isOnline || !pushSession) {
      return;
    }

    void synchronizePushRegistration(pushSession).catch(
      () => undefined,
    );
  }, [isEligible, isOnline, pushSession, synchronizePushRegistration]);

  useEffect(() => {
    if (!isEligible || !pushSession) {
      return;
    }

    const activePushSession = pushSession;

    clearSystemNotificationBadge();

    const appStateSubscription = AppState.addEventListener(
      'change',
      (appState) => {
        if (appState === 'active') {
          clearSystemNotificationBadge();
        }
      },
    );

    const receivedSubscription =
      Notifications.addNotificationReceivedListener(() => {
        void enqueueNotificationQueryInvalidation(
          activePushSession,
        ).catch(() => undefined);
      });

    function handleResponse(
      response: Notifications.NotificationResponse,
    ) {
      if (!isCurrentCitizenSession(activePushSession)) {
        return;
      }

      const responseKey = `${response.notification.request.identifier}\u0000${response.actionIdentifier}`;

      if (processedResponseKeysRef.current.has(responseKey)) {
        return;
      }

      processedResponseKeysRef.current.add(responseKey);
      clearSystemNotificationBadge();

      try {
        Notifications.clearLastNotificationResponse();
      } catch {
        // A referência local ainda impede processamento duplicado nesta sessão.
      }

      processNotificationResponse(response, activePushSession);
    }

    const responseSubscription =
      Notifications.addNotificationResponseReceivedListener(
        handleResponse,
      );

    const pushTokenSubscription = Notifications.addPushTokenListener(
      (devicePushToken) => {
        if (!isCurrentCitizenSession(activePushSession)) {
          return;
        }

        void synchronizePushRegistration(
          activePushSession,
          devicePushToken,
        ).catch(() => undefined);
      },
    );

    try {
      const lastResponse = Notifications.getLastNotificationResponse();

      if (lastResponse) {
        handleResponse(lastResponse);
      }
    } catch {
      // O listener permanece ativo mesmo se a consulta inicial falhar.
    }

    return () => {
      appStateSubscription.remove();
      receivedSubscription.remove();
      responseSubscription.remove();
      pushTokenSubscription.remove();
    };
  }, [isEligible, pushSession, synchronizePushRegistration]);

  return children;
}
