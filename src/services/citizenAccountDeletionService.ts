import { api } from '@/src/lib/api';

export type CitizenAccountDeletionCodeResponse = {
  message: string;
  expiresInSeconds: number;
  resendAvailableInSeconds: number;
};

export type CitizenAccountDeletionConfirmationResponse = {
  message: string;
  scheduledFor: string;
  recoveryPeriodDays: number;
};

function unwrapResponse(data: unknown) {
  const outer = data as { data?: unknown } | null | undefined;

  return outer?.data ?? data;
}

function normalizeCodeResponse(
  data: unknown,
): CitizenAccountDeletionCodeResponse {
  const payload = unwrapResponse(data) as {
    message?: unknown;
    expiresInSeconds?: unknown;
    resendAvailableInSeconds?: unknown;
  };

  if (
    typeof payload.message !== 'string' ||
    typeof payload.expiresInSeconds !== 'number' ||
    !Number.isInteger(payload.expiresInSeconds) ||
    payload.expiresInSeconds <= 0 ||
    typeof payload.resendAvailableInSeconds !== 'number' ||
    !Number.isInteger(payload.resendAvailableInSeconds) ||
    payload.resendAvailableInSeconds < 0
  ) {
    throw new Error('Resposta de envio do código de exclusão inválida.');
  }

  return {
    message: payload.message,
    expiresInSeconds: payload.expiresInSeconds,
    resendAvailableInSeconds: payload.resendAvailableInSeconds,
  };
}

function normalizeConfirmationResponse(
  data: unknown,
): CitizenAccountDeletionConfirmationResponse {
  const payload = unwrapResponse(data) as {
    message?: unknown;
    scheduledFor?: unknown;
    recoveryPeriodDays?: unknown;
  };

  if (
    typeof payload.message !== 'string' ||
    typeof payload.scheduledFor !== 'string' ||
    Number.isNaN(Date.parse(payload.scheduledFor)) ||
    typeof payload.recoveryPeriodDays !== 'number' ||
    !Number.isInteger(payload.recoveryPeriodDays) ||
    payload.recoveryPeriodDays <= 0
  ) {
    throw new Error('Resposta de confirmação da exclusão inválida.');
  }

  return {
    message: payload.message,
    scheduledFor: payload.scheduledFor,
    recoveryPeriodDays: payload.recoveryPeriodDays,
  };
}

export const citizenAccountDeletionService = {
  async requestCode() {
    const response = await api.post(
      '/me/account-deletion/request-code',
    );

    return normalizeCodeResponse(response.data);
  },

  async confirm(code: string) {
    const response = await api.post(
      '/me/account-deletion/confirm',
      { code },
    );

    return normalizeConfirmationResponse(response.data);
  },
};
