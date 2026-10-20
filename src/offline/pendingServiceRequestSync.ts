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
};

export type PendingServiceRequestItemSyncResult = {
  localId: string;
  outcome: 'SENT' | 'FAILED' | 'NOT_FOUND';
  error: string | null;
};

type InternalItemSyncResult =
  PendingServiceRequestItemSyncResult & {
    shouldStopQueue: boolean;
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

function shouldStopSyncAfterError(error: unknown) {
  if (!isApiRequestError(error)) {
    return false;
  }

  return (
    error.status === undefined ||
    error.status === 401 ||
    error.status === 403 ||
    error.status === 429 ||
    (
      error.status !== undefined &&
      error.status >= 500 &&
      error.status <= 599
    )
  );
}

async function syncPendingRequestItem(
  userId: string,
  pendingRequest: PendingServiceRequest,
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
    const errorMessage =
      getSyncErrorMessage(error);

    await updatePendingServiceRequest(
      userId,
      requestToSend.localId,
      {
        status: 'FAILED',
        attempts,
        lastError: errorMessage,
      },
    );

    return {
      localId: requestToSend.localId,
      outcome: 'FAILED',
      error: errorMessage,
      shouldStopQueue:
        shouldStopSyncAfterError(error),
    };
  }
}

async function runPendingServiceRequestSync(
  userId: string,
): Promise<PendingServiceRequestSyncResult> {
  const pendingRequests =
    await getPendingServiceRequests(userId);

  const requestsInCreationOrder = [
    ...pendingRequests,
  ].reverse();

  const result: PendingServiceRequestSyncResult = {
    total: requestsInCreationOrder.length,
    sent: 0,
    failed: 0,
  };

  for (const pendingRequest of requestsInCreationOrder) {
    const itemResult =
      await syncPendingRequestItem(
        userId,
        pendingRequest,
      );

    if (itemResult.outcome === 'SENT') {
      result.sent += 1;
    }

    if (itemResult.outcome === 'FAILED') {
      result.failed += 1;
    }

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
    ),
  );
}
