import { create } from 'axios';
import type {
  AxiosError,
  InternalAxiosRequestConfig,
} from 'axios';

import {
  getAuthToken,
} from '@/src/storage/authTokenStorage';

const API_URL = process.env.EXPO_PUBLIC_API_URL;

type ApiValidationError = {
  field?: string;
  message?: string;
};

type ApiErrorPayload = {
  message?: string;
  error?: string;
  errors?: ApiValidationError[];
};

type ApiRequestErrorParams = {
  message: string;
  status?: number;
  code?: string;
};

type RetryableRequestConfig = InternalAxiosRequestConfig & {
  _retry?: boolean;
  _skipAuthRefresh?: boolean;
};

type ApiAuthSessionHandlers = {
  refreshAccessToken: () => Promise<string>;
  handleSessionExpired: () => Promise<void> | void;
};

export class ApiRequestError extends Error {
  status?: number;
  code?: string;

  constructor({
    message,
    status,
    code,
  }: ApiRequestErrorParams) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

export function isApiRequestError(
  error: unknown,
): error is ApiRequestError {
  return error instanceof ApiRequestError;
}

function logApiError(error: AxiosError<ApiErrorPayload>) {
  const method = error.config?.method?.toUpperCase() ?? 'UNKNOWN';
  const rawUrl = error.config?.url ?? 'UNKNOWN';
  const url = rawUrl.split('?')[0];
  const status = error.response?.status;
  const payload = error.response?.data;

  console.log(
    [
      '',
      '[Urbanize API Error]',
      `${method} ${url}`,
      `Status: ${status ?? 'sem resposta HTTP'}`,
      `Message: ${
        payload?.message ??
        payload?.error ??
        error.message ??
        'Erro desconhecido'
      }`,
      `Code: ${error.code ?? 'N/A'}`,
    ].join('\n'),
  );

  if (Array.isArray(payload?.errors) && payload.errors.length > 0) {
    console.log(
      '[Urbanize API Validation Errors]',
      payload.errors.map((validationError) => ({
        field: validationError.field ?? 'unknown',
        message: validationError.message ?? 'Erro de validação',
      })),
    );
  }
}

function normalizeAxiosError(
  error: AxiosError<ApiErrorPayload>,
) {
  logApiError(error);

  const validationMessage =
    error.response?.data?.errors?.find(
      (validationError) => validationError.message,
    )?.message;

  const responseMessage =
    validationMessage ??
    error.response?.data?.message ??
    error.response?.data?.error;

  const fallbackMessage =
    error.code === 'ECONNABORTED'
      ? 'Tempo de conexão esgotado. Tente novamente.'
      : error.code === 'ERR_NETWORK' || !error.response
        ? 'Não foi possível conectar ao servidor.'
        : 'Não foi possível concluir a solicitação.';

  return new ApiRequestError({
    message: responseMessage ?? fallbackMessage,
    status: error.response?.status,
    code: error.code,
  });
}

function createSessionExpiredError() {
  return new ApiRequestError({
    message: 'Sessão expirada. Faça login novamente.',
    status: 401,
  });
}

const apiConfig = {
  baseURL: API_URL,
  timeout: 15000,
  headers: {
    Accept: 'application/json',
  },
};

export const api = create(apiConfig);

/**
 * Cliente sem bearer interceptor, usado apenas nas rotas de
 * autenticação. Isso impede recursão ao renovar uma sessão.
 */
export const sessionApi = create(apiConfig);

let authSessionHandlers: ApiAuthSessionHandlers | null = null;
let accessTokenRefreshPromise: Promise<string> | null = null;
let sessionExpirationPromise: Promise<void> | null = null;

export function configureApiAuthSession(
  handlers: ApiAuthSessionHandlers,
) {
  authSessionHandlers = handlers;
}

async function refreshAccessTokenOnce() {
  if (accessTokenRefreshPromise) {
    return accessTokenRefreshPromise;
  }

  const handler = authSessionHandlers?.refreshAccessToken;

  if (!handler) {
    throw createSessionExpiredError();
  }

  const pendingRefresh = Promise.resolve().then(handler);
  accessTokenRefreshPromise = pendingRefresh;

  try {
    return await pendingRefresh;
  } finally {
    if (accessTokenRefreshPromise === pendingRefresh) {
      accessTokenRefreshPromise = null;
    }
  }
}

async function handleSessionExpiredOnce() {
  if (sessionExpirationPromise) {
    return sessionExpirationPromise;
  }

  const handler = authSessionHandlers?.handleSessionExpired;

  if (!handler) {
    return;
  }

  const pendingExpiration = Promise.resolve().then(handler);
  sessionExpirationPromise = pendingExpiration;

  try {
    await pendingExpiration;
  } finally {
    if (sessionExpirationPromise === pendingExpiration) {
      sessionExpirationPromise = null;
    }
  }
}

function shouldClearExpiredSession(error: unknown) {
  if (!isApiRequestError(error)) {
    return true;
  }

  return (
    error.status === 400 ||
    error.status === 401 ||
    error.status === 403
  );
}

function getRequestBearerToken(request: RetryableRequestConfig) {
  const authorization = request.headers.Authorization;

  if (
    typeof authorization === 'string' &&
    authorization.startsWith('Bearer ')
  ) {
    return authorization.slice('Bearer '.length);
  }

  return null;
}

api.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    const token = await getAuthToken();

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    } else {
      delete config.headers.Authorization;
    }

    return config;
  },
);

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorPayload>) => {
    const request =
      error.config as RetryableRequestConfig | undefined;

    if (error.response?.status !== 401 || !request) {
      return Promise.reject(normalizeAxiosError(error));
    }

    if (request._skipAuthRefresh) {
      return Promise.reject(normalizeAxiosError(error));
    }

    const requestBearerToken = getRequestBearerToken(request);
    const currentToken = await getAuthToken().catch(() => null);

    if (!requestBearerToken || requestBearerToken !== currentToken) {
      return Promise.reject(normalizeAxiosError(error));
    }

    if (request._retry) {
      if ((await getAuthToken().catch(() => null)) === requestBearerToken) {
        await handleSessionExpiredOnce().catch(() => undefined);
      }

      return Promise.reject(createSessionExpiredError());
    }

    request._retry = true;

    try {
      const token = await refreshAccessTokenOnce();

      request.headers.Authorization = `Bearer ${token}`;

      return api.request(request);
    } catch (refreshError) {
      const latestToken = await getAuthToken().catch(() => null);

      if (
        latestToken === requestBearerToken &&
        shouldClearExpiredSession(refreshError)
      ) {
        await handleSessionExpiredOnce().catch(
          () => undefined,
        );
      }

      return Promise.reject(
        isApiRequestError(refreshError)
          ? refreshError
          : createSessionExpiredError(),
      );
    }
  },
);

sessionApi.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiErrorPayload>) =>
    Promise.reject(normalizeAxiosError(error)),
);
