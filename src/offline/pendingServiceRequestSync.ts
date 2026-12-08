import { isApiRequestError } from '@/src/lib/api';
import {
  getPendingServiceRequests,
  removePendingServiceRequest,
  updatePendingServiceRequest,
} from '@/src/offline/pendingServiceRequestStorage';
import type { PendingServiceRequest } from '@/src/offline/types';
import { serviceRequestService } from '@/src/services/serviceRequestService';

export type PendingServiceRequestSyncResult = {
  total: number;
  sent: number;
  failed: number;
  shouldRetry: boolean;
};

export type PendingServiceRequestItemSyncResult = {
  localId: string;
  outcome: 'SENT' | 'FAILED' | 'NOT_FOUND';
  error: string | null;
};

type InternalItemSyncResult =
  PendingServiceRequestItemSyncResult & {
    shouldStopQueue: boolean;
    shouldRetry?: boolean;
  };

let syncOperation: Promise<void> = Promise.resolve();

async function withSyncLock<T>(
  operation: () => Promise<T>,
) {
  const previousOperation = syncOperation;

  let releaseOperation: () => void = () => undefined;

  syncOperation = new Promise<void>((resolve) => {
    releaseOperation = resolve;
  });

  await previousOperation.catch(() => undefined);

  try {
    return await operation();
  } finally {
    releaseOperation();
  }
}

function getSyncErrorMessage(error: unknown) {
  if (isApiRequestError(error)) {
    return error.message;
  }

  if (
    error instanceof Error &&
    error.message.trim()
  ) {
    return error.message;
  }

  return 'Não foi possível enviar a solicitação.';
}

function classifySyncError(error: unknown) {
  if (!isApiRequestError(error)) {
    return 'manual';
  }

  if (error.status === 401) {
    return 'session';
  }

  if (
    error.status === undefined ||
    error.status === 408 ||
    error.status === 425 ||
    error.status === 429 ||
    error.status >= 500
  ) {
    return 'transient';
  }

  return 'manual';
}

async function syncPendingRequestItem(
  userId: string,
  pendingRequest: PendingServiceRequest,
  canSend = () => true,
): Promise<InternalItemSyncResult> {
  const attempts = pendingRequest.attempts + 1;

  const requestToSend =
    await updatePendingServiceRequest(
      userId,
      pendingRequest.localId,
      {
        status: 'SENDING',
        attempts,
        lastError: null,
        requiresManualRetry: false,
      },
    );

  if (!requestToSend) {
    return {
      localId: pendingRequest.localId,
      outcome: 'NOT_FOUND',
      error: null,
      shouldStopQueue: false,
    };
  }

  if (!canSend()) {
    await updatePendingServiceRequest(userId, requestToSend.localId, {
      status: 'PENDING',
    });
    return {
      localId: requestToSend.localId,
      outcome: 'NOT_FOUND',
      error: null,
      shouldStopQueue: true,
    };
  }

  try {
    await serviceRequestService.create({
      ...requestToSend.payload,
      clientRequestId: requestToSend.localId,
    });

    const removed =
      await removePendingServiceRequest(
        userId,
        requestToSend.localId,
      );

    return {
      localId: requestToSend.localId,
      outcome: removed ? 'SENT' : 'NOT_FOUND',
      error: null,
      shouldStopQueue: false,
    };
  } catch (error) {
    const errorMessage = getSyncErrorMessage(error);
    const failure = classifySyncError(error);

    await updatePendingServiceRequest(
      userId,
      requestToSend.localId,
      {
        status: failure === 'manual' ? 'FAILED' : 'PENDING',
        attempts,
        lastError: failure === 'transient' ? null : errorMessage,
        requiresManualRetry: failure === 'manual',
      },
    );

    return {
      localId: requestToSend.localId,
      outcome: 'FAILED',
      error: errorMessage,
      shouldStopQueue: failure !== 'manual',
      shouldRetry: failure === 'transient',
    };
  }
}

async function runPendingServiceRequestSync(
  userId: string,
  canSend: () => boolean,
): Promise<PendingServiceRequestSyncResult> {
  const pendingRequests =
    await getPendingServiceRequests(userId);

  const requestsInCreationOrder = pendingRequests
    .filter((request) => !request.requiresManualRetry)
    .reverse();

  const result: PendingServiceRequestSyncResult = {
    total: requestsInCreationOrder.length,
    sent: 0,
    failed: 0,
    shouldRetry: false,
  };

  for (const pendingRequest of requestsInCreationOrder) {
    if (!canSend()) break;
    const itemResult =
      await syncPendingRequestItem(
        userId,
        pendingRequest,
        canSend,
      );

    if (itemResult.outcome === 'SENT') {
      result.sent += 1;
    }

    if (itemResult.outcome === 'FAILED') {
      result.failed += 1;
    }

    if (itemResult.shouldRetry) result.shouldRetry = true;

    if (itemResult.shouldStopQueue) {
      break;
    }
  }

  return result;
}

export async function syncPendingServiceRequest(
  userId: string,
  localId: string,
): Promise<PendingServiceRequestItemSyncResult> {
  const normalizedUserId = userId.trim();
  const normalizedLocalId = localId.trim();

  if (!normalizedUserId) {
    throw new Error(
      'Não foi possível identificar o cidadão para sincronizar a solicitação.',
    );
  }

  if (!normalizedLocalId) {
    throw new Error(
      'Não foi possível identificar a solicitação salva.',
    );
  }

  return withSyncLock(async () => {
    const pendingRequests =
      await getPendingServiceRequests(
        normalizedUserId,
      );

    const pendingRequest =
      pendingRequests.find(
        (request) =>
          request.localId === normalizedLocalId,
      );

    if (!pendingRequest) {
      return {
        localId: normalizedLocalId,
        outcome: 'NOT_FOUND',
        error: null,
      };
    }

    const result =
      await syncPendingRequestItem(
        normalizedUserId,
        pendingRequest,
      );

    return {
      localId: result.localId,
      outcome: result.outcome,
      error: result.error,
    };
  });
}

export async function syncPendingServiceRequests(
  userId: string,
  canSend = () => true,
) {
  const normalizedUserId = userId.trim();

  if (!normalizedUserId) {
    throw new Error(
      'Não foi possível identificar o cidadão para sincronizar as solicitações.',
    );
  }

  return withSyncLock(() =>
    runPendingServiceRequestSync(
      normalizedUserId,
      canSend,
    ),
  );
}
