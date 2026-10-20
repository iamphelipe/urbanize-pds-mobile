import {
  Directory,
  File,
  Paths,
} from 'expo-file-system';

import type {
  MunicipalityRegionAvailabilityResponse,
} from '@/src/services/municipalityRegionService';
import type {
  AvailableServiceCategories,
} from '@/src/types';
import type {
  CitizenAddress,
} from '@/src/types/citizen-address';
import type {
  CachedCitizenAddress,
  CachedMunicipalityAvailability,
  CachedServiceCategories,
  RequestFormOfflineCache,
} from '@/src/offline/requestFormCacheTypes';

const STORAGE_DIRECTORY = new Directory(
  Paths.document,
  'urbanize-offline',
);

const CACHE_FILE = new File(
  STORAGE_DIRECTORY,
  'request-form-cache.json',
);


let cacheOperation: Promise<void> = Promise.resolve();

function ensureStorageDirectory() {
  STORAGE_DIRECTORY.create({
    idempotent: true,
    intermediates: true,
  });
}

function createEmptyCache(): RequestFormOfflineCache {
  return {
    version: 1,
    addresses: {},
    availabilities: {},
    categories: {},
  };
}

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

function isRequestFormOfflineCache(
  value: unknown,
): value is RequestFormOfflineCache {
  if (!isRecord(value)) {
    return false;
  }

  return (
    value.version === 1 &&
    isRecord(value.addresses) &&
    isRecord(value.availabilities) &&
    isRecord(value.categories)
  );
}

async function readCache() {
  ensureStorageDirectory();

  if (!CACHE_FILE.exists) {
    return createEmptyCache();
  }

  const content = await CACHE_FILE.text();

  if (!content.trim()) {
    return createEmptyCache();
  }

  const parsed = JSON.parse(content) as unknown;

  if (!isRequestFormOfflineCache(parsed)) {
    throw new Error(
      'O cache local do formulário está em um formato inválido.',
    );
  }

  return parsed;
}

async function writeCache(
  cache: RequestFormOfflineCache,
) {
  ensureStorageDirectory();

  const tempFile = new File(
    STORAGE_DIRECTORY,
    'request-form-cache.tmp',
  );

  if (tempFile.exists) {
    tempFile.delete();
  }

  tempFile.create();

  tempFile.write(
    JSON.stringify(cache, null, 2),
  );

  await tempFile.move(
    CACHE_FILE,
    { overwrite: true },
  );
}

async function withCacheLock<T>(
  operation: () => Promise<T>,
) {
  const previousOperation = cacheOperation;

  let releaseOperation: () => void = () => undefined;

  cacheOperation = new Promise<void>((resolve) => {
    releaseOperation = resolve;
  });

  await previousOperation.catch(() => undefined);

  try {
    return await operation();
  } finally {
    releaseOperation();
  }
}

function normalizeCachePart(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function createAvailabilityCacheKey(
  city: string,
  state: string,
  district?: string,
) {
  return [
    normalizeCachePart(state),
    normalizeCachePart(city),
    normalizeCachePart(district ?? ''),
  ].join('|');
}

export function createCategoriesCacheKey(
  city: string,
  state: string,
) {
  return [
    normalizeCachePart(state),
    normalizeCachePart(city),
  ].join('|');
}

export async function saveCachedCitizenAddress(
  address: CitizenAddress,
) {
  return withCacheLock(async () => {
    if (!address.userId.trim()) {
      throw new Error(
        'Não foi possível identificar o cidadão do endereço.',
      );
    }

    const cache = await readCache();

    const cachedAddress: CachedCitizenAddress = {
      savedAt: new Date().toISOString(),
      address,
    };

    await writeCache({
      ...cache,
      addresses: {
        ...cache.addresses,
        [address.userId]: cachedAddress,
      },
    });

    return cachedAddress;
  });
}

export async function getCachedCitizenAddress(
  userId: string,
) {
  return withCacheLock(async () => {
    const cache = await readCache();

    return cache.addresses[userId] ?? null;
  });
}

export async function removeCachedCitizenAddress(
  userId: string,
) {
  return withCacheLock(async () => {
    const cache = await readCache();

    if (!cache.addresses[userId]) {
      return false;
    }

    const addresses = {
      ...cache.addresses,
    };

    delete addresses[userId];

    await writeCache({
      ...cache,
      addresses,
    });

    return true;
  });
}

export async function saveCachedMunicipalityAvailability(
  city: string,
  state: string,
  district: string | undefined,
  data: MunicipalityRegionAvailabilityResponse,
) {
  return withCacheLock(async () => {
    const cache = await readCache();

    const key = createAvailabilityCacheKey(
      city,
      state,
      district,
    );

    const cachedAvailability: CachedMunicipalityAvailability = {
      key,
      savedAt: new Date().toISOString(),
      data,
    };

    await writeCache({
      ...cache,
      availabilities: {
        ...cache.availabilities,
        [key]: cachedAvailability,
      },
    });

    return cachedAvailability;
  });
}

export async function getCachedMunicipalityAvailability(
  city: string,
  state: string,
  district?: string,
) {
  return withCacheLock(async () => {
    const cache = await readCache();

    const key = createAvailabilityCacheKey(
      city,
      state,
      district,
    );

    return cache.availabilities[key] ?? null;
  });
}

export async function saveCachedServiceCategories(
  city: string,
  state: string,
  data: AvailableServiceCategories,
) {
  return withCacheLock(async () => {
    const cache = await readCache();

    const key = createCategoriesCacheKey(
      city,
      state,
    );

    const cachedCategories: CachedServiceCategories = {
      key,
      savedAt: new Date().toISOString(),
      data,
    };

    await writeCache({
      ...cache,
      categories: {
        ...cache.categories,
        [key]: cachedCategories,
      },
    });

    return cachedCategories;
  });
}

export async function getCachedServiceCategories(
  city: string,
  state: string,
) {
  return withCacheLock(async () => {
    const cache = await readCache();

    const key = createCategoriesCacheKey(
      city,
      state,
    );

    return cache.categories[key] ?? null;
  });
}
