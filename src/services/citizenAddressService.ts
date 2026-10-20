import { api } from '@/src/lib/api';
import { saveCachedCitizenAddress } from '@/src/offline/requestFormCacheStorage';
import {
  CitizenAddress,
  CitizenAddressPayload,
} from '@/src/types/citizen-address';

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isNullableString(
  value: unknown,
): value is string | null {
  return typeof value === 'string' || value === null;
}

function isFiniteNullableNumber(
  value: unknown,
): value is number | null {
  return (
    value === null ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

function throwInvalidAddressResponse(): never {
  throw new Error('Resposta de endereço inválida.');
}

function normalizeCitizenAddress(address: unknown): CitizenAddress {
  if (!isRecord(address)) {
    throwInvalidAddressResponse();
  }

  const {
    id,
    userId,
    label,
    street,
    number,
    noNumber,
    complement,
    noComplement,
    district,
    city,
    state,
    zipCode,
    latitude,
    longitude,
    createdAt,
    updatedAt,
  } = address;

  if (
    !isString(id) ||
    !isString(userId) ||
    !isNullableString(label) ||
    !isString(street) ||
    !isNullableString(number) ||
    typeof noNumber !== 'boolean' ||
    !isNullableString(complement) ||
    typeof noComplement !== 'boolean' ||
    !isString(district) ||
    !isString(city) ||
    !isString(state) ||
    !isNullableString(zipCode) ||
    !isFiniteNullableNumber(latitude) ||
    !isFiniteNullableNumber(longitude) ||
    !isString(createdAt) ||
    !isString(updatedAt)
  ) {
    throwInvalidAddressResponse();
  }

  const normalizedAddress: CitizenAddress = {
    city,
    complement,
    createdAt,
    district,
    id,
    label,
    latitude,
    longitude,
    noComplement,
    noNumber,
    number,
    state,
    street,
    updatedAt,
    userId,
    zipCode,
  };

  return normalizedAddress;
}

function normalizeAddressResponse(data: unknown): CitizenAddress | null {
  if (
    !isRecord(data) ||
    !Object.prototype.hasOwnProperty.call(data, 'address')
  ) {
    throwInvalidAddressResponse();
  }

  const { address } = data;

  if (address === null) {
    return null;
  }

  return normalizeCitizenAddress(address);
}

async function cacheCitizenAddress(
  address: CitizenAddress | null,
) {
  if (!address) {
    return;
  }

  try {
    await saveCachedCitizenAddress(address);
  } catch (error) {
    console.log(
      '[Urbanize Offline Cache] Não foi possível salvar o endereço localmente.',
      error,
    );
  }
}

export const citizenAddressService = {
  async getMyAddress() {
    const response = await api.get('/me/address');
    const address = normalizeAddressResponse(response.data);

    await cacheCitizenAddress(address);

    return address;
  },

  async createMyAddress(payload: CitizenAddressPayload) {
    const response = await api.post('/me/address', payload);
    const address = normalizeAddressResponse(response.data);

    await cacheCitizenAddress(address);

    return address;
  },

  async updateMyAddress(payload: CitizenAddressPayload) {
    const response = await api.put('/me/address', payload);
    const address = normalizeAddressResponse(response.data);

    await cacheCitizenAddress(address);

    return address;
  },
};
