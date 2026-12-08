import {
  Directory,
  File,
  Paths,
} from 'expo-file-system';

import type {
  CreateServiceRequestPayload,
} from '@/src/services/serviceRequestService';
import type {
  PendingServiceRequest,
  PendingServiceRequestImage,
  PendingServiceRequestQueue,
  PendingServiceRequestStatus,
} from '@/src/offline/types';

const STORAGE_DIRECTORY = new Directory(
  Paths.document,
  'urbanize-offline',
);

const REQUESTS_DIRECTORY = new Directory(
  STORAGE_DIRECTORY,
  'service-requests',
);

const QUEUE_FILE = new File(
  STORAGE_DIRECTORY,
  'queue.json',
);


let storageOperation: Promise<void> = Promise.resolve();

const savedRequestListeners = new Set<(userId: string) => void>();

export function subscribeToSavedPendingRequests(listener: (userId: string) => void) {
  savedRequestListeners.add(listener);
  return () => {
    savedRequestListeners.delete(listener);
  };
}

type PendingRequestUpdate = {
  status?: PendingServiceRequestStatus;
  attempts?: number;
  lastError?: string | null;
  requiresManualRetry?: boolean;
};

function ensureStorageDirectories() {
  STORAGE_DIRECTORY.create({
    idempotent: true,
    intermediates: true,
  });

  REQUESTS_DIRECTORY.create({
    idempotent: true,
    intermediates: true,
  });
}

function createEmptyQueue(): PendingServiceRequestQueue {
  return {
    version: 1,
    requests: [],
  };
}

function isPendingServiceRequestQueue(
  value: unknown,
): value is PendingServiceRequestQueue {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const queue = value as Partial<PendingServiceRequestQueue>;

  return (
    queue.version === 1 &&
    Array.isArray(queue.requests)
  );
}

async function readQueue() {
  ensureStorageDirectories();

  if (!QUEUE_FILE.exists) {
    return createEmptyQueue();
  }

  const content = await QUEUE_FILE.text();

  if (!content.trim()) {
    return createEmptyQueue();
  }

  const parsed = JSON.parse(content) as unknown;

  if (!isPendingServiceRequestQueue(parsed)) {
    throw new Error(
      'A fila local de solicitações está em um formato inválido.',
    );
  }

  return parsed;
}

async function writeQueue(
  queue: PendingServiceRequestQueue,
) {
  ensureStorageDirectories();

  const tempFile = new File(
    STORAGE_DIRECTORY,
    'queue.tmp',
  );

  if (tempFile.exists) {
    tempFile.delete();
  }

  tempFile.create();

  tempFile.write(
    JSON.stringify(queue, null, 2),
  );

  await tempFile.move(
    QUEUE_FILE,
    { overwrite: true },
  );
}

async function withStorageLock<T>(
  operation: () => Promise<T>,
) {
  const previousOperation = storageOperation;

  let releaseOperation: () => void = () => undefined;

  storageOperation = new Promise<void>((resolve) => {
    releaseOperation = resolve;
  });

  await previousOperation.catch(() => undefined);

  try {
    return await operation();
  } finally {
    releaseOperation();
  }
}

function createLocalId() {
  const timestamp = Date.now().toString(36);
  const randomPart = Math.random()
    .toString(36)
    .slice(2, 12);

  return `request-${timestamp}-${randomPart}`;
}

function getImageExtension(
  image: CreateServiceRequestPayload['images'][number],
) {
  const candidate = (
    image.name ??
    image.uri.split('?')[0] ??
    ''
  ).toLowerCase();

  const extension = candidate
    .split('.')
    .pop();

  if (
    extension === 'jpg' ||
    extension === 'jpeg' ||
    extension === 'png' ||
    extension === 'webp'
  ) {
    return extension === 'jpeg'
      ? 'jpg'
      : extension;
  }

  if (image.type === 'image/png') {
    return 'png';
  }

  if (image.type === 'image/webp') {
    return 'webp';
  }

  return 'jpg';
}

function getImageMimeType(
  image: CreateServiceRequestPayload['images'][number],
  extension: string,
) {
  if (
    image.type &&
    image.type.startsWith('image/')
  ) {
    return image.type;
  }

  if (extension === 'png') {
    return 'image/png';
  }

  if (extension === 'webp') {
    return 'image/webp';
  }

  return 'image/jpeg';
}

async function persistImages(
  localId: string,
  images: CreateServiceRequestPayload['images'],
) {
  if (images.length === 0) {
    return [];
  }

  const requestDirectory = new Directory(
    REQUESTS_DIRECTORY,
    localId,
  );

  requestDirectory.create({
    idempotent: true,
    intermediates: true,
  });

  const persistedImages: PendingServiceRequestImage[] = [];

  try {
    for (const [index, image] of images.entries()) {
      const sourceFile = new File(image.uri);

      if (!sourceFile.exists) {
        throw new Error(
          `A foto ${index + 1} não está mais disponível no aparelho.`,
        );
      }

      const extension = getImageExtension(image);

      const destinationFile = new File(
        requestDirectory,
        `image-${index + 1}.${extension}`,
      );

      await sourceFile.copy(
        destinationFile,
        { overwrite: true },
      );

      persistedImages.push({
        uri: destinationFile.uri,
        name:
          image.name ??
          `solicitacao-${index + 1}.${extension}`,
        type: getImageMimeType(
          image,
          extension,
        ),
      });
    }

    return persistedImages;
  } catch (error) {
    if (requestDirectory.exists) {
      requestDirectory.delete();
    }

    throw error;
  }
}

function removePersistedImages(localId: string) {
  const requestDirectory = new Directory(
    REQUESTS_DIRECTORY,
    localId,
  );

  if (requestDirectory.exists) {
    requestDirectory.delete();
  }
}

export async function savePendingServiceRequest(
  userId: string,
  payload: CreateServiceRequestPayload,
) {
  const savedRequest = await withStorageLock(async () => {
    if (!payload.categoryId?.trim()) {
      throw new Error('Selecione uma categoria antes de salvar a solicitação.');
    }
    if (!userId.trim()) {
      throw new Error(
        'Não foi possível identificar o cidadão da solicitação.',
      );
    }

    if (payload.images.length > 5) {
      throw new Error(
        'Você pode enviar no máximo 5 fotos.',
      );
    }

    const queue = await readQueue();
    const localId = createLocalId();
    const now = new Date().toISOString();

    const persistedImages = await persistImages(
      localId,
      payload.images,
    );

    const pendingRequest: PendingServiceRequest = {
      localId,
      userId,
      createdAt: now,
      updatedAt: now,
      status: 'PENDING',
      attempts: 0,
      lastError: null,
      payload: {
        ...payload,
        images: persistedImages,
      },
    };

    try {
      await writeQueue({
        version: 1,
        requests: [
          ...queue.requests,
          pendingRequest,
        ],
      });

      return pendingRequest;
    } catch (error) {
      removePersistedImages(localId);
      throw error;
    }
  });

  for (const listener of savedRequestListeners) {
    listener(userId);
  }

  return savedRequest;
}

export async function getPendingServiceRequests(
  userId: string,
) {
  return withStorageLock(async () => {
    const queue = await readQueue();

    return queue.requests
      .filter(
        (request) => request.userId === userId,
      )
      .sort(
        (left, right) =>
          new Date(right.createdAt).getTime() -
          new Date(left.createdAt).getTime(),
      );
  });
}

export async function updatePendingServiceRequest(
  userId: string,
  localId: string,
  update: PendingRequestUpdate,
) {
  return withStorageLock(async () => {
    const queue = await readQueue();

    const requestIndex = queue.requests.findIndex(
      (request) =>
        request.localId === localId &&
        request.userId === userId,
    );

    if (requestIndex < 0) {
      return null;
    }

    const currentRequest =
      queue.requests[requestIndex];

    const updatedRequest: PendingServiceRequest = {
      ...currentRequest,
      ...update,
      updatedAt: new Date().toISOString(),
    };

    const requests = [...queue.requests];
    requests[requestIndex] = updatedRequest;

    await writeQueue({
      version: 1,
      requests,
    });

    return updatedRequest;
  });
}

export async function removePendingServiceRequest(
  userId: string,
  localId: string,
) {
  return withStorageLock(async () => {
    const queue = await readQueue();

    const exists = queue.requests.some(
      (request) =>
        request.localId === localId &&
        request.userId === userId,
    );

    if (!exists) {
      return false;
    }

    await writeQueue({
      version: 1,
      requests: queue.requests.filter(
        (request) =>
          !(
            request.localId === localId &&
            request.userId === userId
          ),
      ),
    });

    try {
      removePersistedImages(localId);
    } catch (error) {
      console.log(
        '[Urbanize Offline Storage] Não foi possível remover as fotos locais.',
        error,
      );
    }

    return true;
  });
}
