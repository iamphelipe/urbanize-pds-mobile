import { api } from '@/src/lib/api';

export type Municipality = {
  id: string;
  name: string;
  state: string;
  status: 'ACTIVE' | 'INACTIVE';
};

export type CheckMunicipalityAvailabilityPayload = {
  city: string;
  state: string;
};

export type MunicipalityAvailabilityResponse =
  | {
      available: true;
      municipality: Municipality;
    }
  | {
      available: false;
      message: string;
    };

function normalizeAvailabilityResponse(data: unknown): MunicipalityAvailabilityResponse {
  const payload = data as {
    available?: boolean;
    message?: string;
    municipality?: Municipality;
  };

  if (payload.available && payload.municipality) {
    return {
      available: true,
      municipality: payload.municipality,
    };
  }

  return {
    available: false,
    message: payload.message ?? 'Infelizmente sua cidade ainda não conta com os serviços Urbanize.',
  };
}

export const municipalityService = {
  async checkAvailability(payload: CheckMunicipalityAvailabilityPayload) {
    const response = await api.get('/municipalities/availability', {
      params: {
        city: payload.city,
        state: payload.state,
      },
    });

    return normalizeAvailabilityResponse(response.data);
  },
};
