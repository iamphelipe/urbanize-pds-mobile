import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { pushTokenService } from '@/src/services/pushTokenService';
import {
  clearPushRegistration,
  getStoredPushRegistration,
} from '@/src/storage/pushRegistrationStorage';

export type PushNotificationSession = Readonly<{
  generation: number;
  userId: string;
}>;

let nextPushSessionGeneration = 0;
let activePushSession: PushNotificationSession | null = null;
let pushOperationQueue = Promise.resolve();

const pendingOperationsByGeneration = new Map<
  number,
  Set<Promise<void>>
>();
const pendingOperationsByKey = new Map<string, Promise<void>>();
const pushTokensByGeneration = new Map<number, string>();
const pushSessionSuspensions = new Map<
  number,
  Promise<string | null>
>();
const latestPushSessionSuspensionsByUser = new Map<
  string,
  {
    generation: number;
    promise: Promise<string | null>;
  }
>();

function isNativePushPlatform() {
  return Platform.OS === 'ios' || Platform.OS === 'android';
}

function isSamePushSession(
  left: PushNotificationSession | null,
  right: PushNotificationSession,
) {
  return (
    left?.generation === right.generation &&
    left.userId === right.userId
  );
}

export function activatePushNotificationSession(
  userId: string,
): PushNotificationSession {
  if (activePushSession?.userId === userId) {
    return activePushSession;
  }

  activePushSession = {
    generation: ++nextPushSessionGeneration,
    userId,
  };

  return activePushSession;
}

export function isPushNotificationSessionActive(
  session: PushNotificationSession,
) {
  return isSamePushSession(activePushSession, session);
}

export function setPushNotificationCleanupToken(
  session: PushNotificationSession,
  expoPushToken: string,
) {
  if (isPushNotificationSessionActive(session)) {
    pushTokensByGeneration.set(session.generation, expoPushToken);
  }
}

export function clearPushNotificationCleanupToken(
  session: PushNotificationSession,
  expoPushToken: string,
) {
  if (pushTokensByGeneration.get(session.generation) === expoPushToken) {
    pushTokensByGeneration.delete(session.generation);
  }
}

export function enqueuePushNotificationOperation(
  session: PushNotificationSession,
  operationKey: string,
  operation: () => Promise<void>,
) {
  if (!isPushNotificationSessionActive(session)) {
    return Promise.resolve();
  }

  const pendingKey = `${session.generation}:${operationKey}`;
  const existingOperation = pendingOperationsByKey.get(pendingKey);

  if (existingOperation) {
    return existingOperation;
  }

  const operationPromise = pushOperationQueue
    .catch(() => undefined)
    .then(async () => {
      if (!isPushNotificationSessionActive(session)) {
        return;
      }

      await operation();
    });

  let trackedOperation!: Promise<void>;
  trackedOperation = operationPromise.finally(() => {
    pendingOperationsByKey.delete(pendingKey);

    const generationOperations = pendingOperationsByGeneration.get(
      session.generation,
    );
    generationOperations?.delete(trackedOperation);

    if (generationOperations?.size === 0) {
      pendingOperationsByGeneration.delete(session.generation);
    }
  });

  const generationOperations =
    pendingOperationsByGeneration.get(session.generation) ??
    new Set<Promise<void>>();
  generationOperations.add(trackedOperation);
  pendingOperationsByGeneration.set(
    session.generation,
    generationOperations,
  );
  pendingOperationsByKey.set(pendingKey, trackedOperation);
  pushOperationQueue = trackedOperation.catch(() => undefined);

  return trackedOperation;
}

export function suspendPushNotificationSession(
  userId: string | null,
) {
  if (!userId) {
    return Promise.resolve(null);
  }

  const session = activePushSession;

  if (!session || session.userId !== userId) {
    return (
      latestPushSessionSuspensionsByUser.get(userId)?.promise ??
      Promise.resolve(null)
    );
  }

  activePushSession = null;

  const pendingOperations = [
    ...(pendingOperationsByGeneration.get(session.generation) ?? []),
  ];
  const suspension = Promise.allSettled(pendingOperations).then(() => {
    const cleanupToken =
      pushTokensByGeneration.get(session.generation) ?? null;
    pushTokensByGeneration.delete(session.generation);
    return cleanupToken;
  });

  let trackedSuspension!: Promise<string | null>;
  trackedSuspension = suspension.finally(() => {
    if (
      pushSessionSuspensions.get(session.generation) ===
      trackedSuspension
    ) {
      pushSessionSuspensions.delete(session.generation);
    }

    const latestSuspension =
      latestPushSessionSuspensionsByUser.get(userId);

    if (
      latestSuspension?.generation === session.generation &&
      latestSuspension.promise === trackedSuspension
    ) {
      latestPushSessionSuspensionsByUser.delete(userId);
    }
  });
  pushSessionSuspensions.set(
    session.generation,
    trackedSuspension,
  );
  latestPushSessionSuspensionsByUser.set(userId, {
    generation: session.generation,
    promise: trackedSuspension,
  });

  return trackedSuspension;
}

export async function expirePushNotificationSession(
  userId: string | null,
) {
  const suspension = suspendPushNotificationSession(userId);
  const queueBeforeCleanup = pushOperationQueue;
  const deferredCleanup = queueBeforeCleanup
    .catch(() => undefined)
    .then(async () => {
      await suspension.catch(() => null);
      await clearPushRegistration().catch(() => undefined);
    });

  pushOperationQueue = deferredCleanup.catch(() => undefined);

  void deferredCleanup.catch(() => undefined);
  await clearPushRegistration().catch(() => undefined);
}

export async function clearPushNotificationsForLogout(
  userId: string | null,
  pendingPushToken: string | null = null,
) {
  const registration = await getStoredPushRegistration().catch(
    () => null,
  );
  const tokensToUnregister = new Set<string>();

  if (pendingPushToken) {
    tokensToUnregister.add(pendingPushToken);
  }

  if (registration && registration.userId === userId) {
    tokensToUnregister.add(registration.expoPushToken);
  }

  await Promise.allSettled(
    [...tokensToUnregister].map((expoPushToken) =>
      pushTokenService.unregisterPushToken(expoPushToken),
    ),
  );

  if (isNativePushPlatform()) {
    await Notifications.unregisterForNotificationsAsync().catch(
      () => undefined,
    );

    try {
      Notifications.clearLastNotificationResponse();
    } catch {
      // A limpeza local continua mesmo se a API nativa estiver indisponível.
    }
  }

  await clearPushRegistration().catch(() => undefined);
}
