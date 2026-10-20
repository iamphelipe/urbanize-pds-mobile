import { api } from '@/src/lib/api';
import {
  CitizenEmailChangeCodeResponse,
  CitizenEmailChangeConfirmationPayload,
  CitizenEmailChangeConfirmationResponse,
  CitizenEmailChangeRequestPayload,
  UpdateCitizenProfilePayload,
  User,
} from '@/src/types';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function unwrapResponseData(data: unknown) {
  if (
    isRecord(data) &&
    data.data !== undefined &&
    data.data !== null
  ) {
    return data.data;
  }

  return data;
}

function isPositiveInteger(
  value: unknown,
): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value > 0
  );
}

function isNonNegativeInteger(
  value: unknown,
): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0
  );
}

function isValidEmail(
  value: unknown,
): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 180 &&
    EMAIL_PATTERN.test(value)
  );
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function isOptionalNullableString(
  value: unknown,
): value is string | null | undefined {
  return (
    typeof value === 'string' ||
    value === null ||
    value === undefined
  );
}

function isOptionalString(
  value: unknown,
): value is string | undefined {
  return typeof value === 'string' || value === undefined;
}

function normalizeUserFromProfileResponse(
  data: unknown,
): User {
  const payload = unwrapResponseData(data);

  if (!isRecord(payload) || !isRecord(payload.user)) {
    throw new Error('Resposta de perfil inválida.');
  }

  const { user } = payload;
  const email = isValidEmail(user.email)
    ? normalizeEmail(user.email)
    : '';

  if (
    typeof user.id !== 'string' ||
    !user.id ||
    typeof user.name !== 'string' ||
    !user.name.trim() ||
    user.name.length > 120 ||
    !email ||
    user.role !== 'CITIZEN' ||
    !isOptionalNullableString(user.cpf) ||
    !isOptionalNullableString(user.phone) ||
    !isOptionalNullableString(user.birthDate) ||
    !isOptionalString(user.createdAt) ||
    !isOptionalString(user.updatedAt)
  ) {
    throw new Error('Resposta de perfil inválida.');
  }

  const normalizedUser: User = {
    email,
    id: user.id,
    name: user.name,
    role: 'CITIZEN',
  };

  if (user.cpf !== undefined) {
    normalizedUser.cpf = user.cpf;
  }

  if (user.phone !== undefined) {
    normalizedUser.phone = user.phone;
  }

  if (user.birthDate !== undefined) {
    normalizedUser.birthDate = user.birthDate;
  }

  if (user.createdAt !== undefined) {
    normalizedUser.createdAt = user.createdAt;
  }

  if (user.updatedAt !== undefined) {
    normalizedUser.updatedAt = user.updatedAt;
  }

  return normalizedUser;
}

function normalizeEmailChangeCodeResponse(
  data: unknown,
): CitizenEmailChangeCodeResponse {
  const payload = unwrapResponseData(data);

  if (
    !isRecord(payload) ||
    typeof payload.message !== 'string' ||
    !isValidEmail(payload.email) ||
    !isPositiveInteger(payload.expiresInSeconds) ||
    !isNonNegativeInteger(payload.resendAvailableInSeconds)
  ) {
    throw new Error('Resposta de envio do código inválida.');
  }

  return {
    message: payload.message,
    email: normalizeEmail(payload.email),
    expiresInSeconds: payload.expiresInSeconds,
    resendAvailableInSeconds: payload.resendAvailableInSeconds,
  };
}

function normalizeEmailChangeConfirmationResponse(
  data: unknown,
): CitizenEmailChangeConfirmationResponse {
  const payload = unwrapResponseData(data);

  if (
    !isRecord(payload) ||
    typeof payload.message !== 'string' ||
    !isValidEmail(payload.email)
  ) {
    throw new Error('Resposta de confirmação do e-mail inválida.');
  }

  return {
    message: payload.message,
    email: normalizeEmail(payload.email),
  };
}

export const citizenProfileService = {
  async updateMyProfile(
    payload: UpdateCitizenProfilePayload,
  ) {
    const response = await api.patch('/me', {
      name: payload.name,
    });

    return normalizeUserFromProfileResponse(response.data);
  },

  async requestEmailChange(
    payload: CitizenEmailChangeRequestPayload,
  ) {
    const response = await api.post(
      '/me/email-change/request-code',
      {
        email: normalizeEmail(payload.email),
      },
    );

    return normalizeEmailChangeCodeResponse(response.data);
  },

  async confirmEmailChange(
    payload: CitizenEmailChangeConfirmationPayload,
  ) {
    const response = await api.post(
      '/me/email-change/confirm',
      {
        code: payload.code,
      },
    );

    return normalizeEmailChangeConfirmationResponse(response.data);
  },
};
