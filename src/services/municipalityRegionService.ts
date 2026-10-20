import { api } from '@/src/lib/api';
import { saveCachedMunicipalityAvailability } from '@/src/offline/requestFormCacheStorage';

export type MunicipalityRegionSummary = {
  id: string;
  name: string;
};

export type MunicipalityRegionMunicipality = {
  id: string;
  name: string;
  state: string;
  status: 'ACTIVE' | 'INACTIVE';
};

export type MunicipalityRegionAvailabilityResponse =
  | {
      available: true;
      municipality: MunicipalityRegionMunicipality;
      matchedRegion: MunicipalityRegionSummary | null;
      regions: MunicipalityRegionSummary[];
    }
  | {
      available: false;
      message: string;
    };

type RawMunicipalityRegion = {
  id?: string;
  name?: string;
};

type RawMunicipality = {
  id?: string;
  name?: string;
  state?: string;
  status?: 'ACTIVE' | 'INACTIVE';
};

function normalizeRegion(
  region: RawMunicipalityRegion,
): MunicipalityRegionSummary | null {
  if (!region.id || !region.name) {
    return null;
  }

  return {
    id: region.id,
    name: region.name,
  };
}

function normalizeAvailabilityResponse(
  data: unknown,
): MunicipalityRegionAvailabilityResponse {
  const payload = data as {
    available?: boolean;
    message?: string;
    municipality?: RawMunicipality;
    matchedRegion?: RawMunicipalityRegion | null;
    regions?: RawMunicipalityRegion[];
  };

  if (
    payload.available &&
    payload.municipality?.id &&
    payload.municipality.name &&
    payload.municipality.state &&
    payload.municipality.status
  ) {
    return {
      available: true,
      municipality: {
        id: payload.municipality.id,
        name: payload.municipality.name,
        state: payload.municipality.state,
        status: payload.municipality.status,
      },
      matchedRegion: payload.matchedRegion
        ? normalizeRegion(payload.matchedRegion)
        : null,
      regions: (payload.regions ?? [])
        .map(normalizeRegion)
        .filter(
          (region): region is MunicipalityRegionSummary =>
            region !== null,
        ),
    };
  }

  return {
    available: false,
    message:
      payload.message ??
      'Infelizmente esta cidade ou distrito ainda não conta com os serviços Urbanize.',
  };
}

export const municipalityRegionService = {
  async checkAvailability(
    city: string,
    state: string,
    district?: string,
  ) {
    const normalizedDistrict = district?.trim();

    const response = await api.get(
      '/municipality-regions/available',
      {
        params: {
          city: city.trim(),
          state: state.trim().toUpperCase(),
          district:
            normalizedDistrict && normalizedDistrict.length >= 2
              ? normalizedDistrict
              : undefined,
        },
      },
    );

    const availability = normalizeAvailabilityResponse(
      response.data,
    );

    try {
      await saveCachedMunicipalityAvailability(
        city,
        state,
        district,
        availability,
      );
    } catch (error) {
      console.log(
        '[Urbanize Offline Cache] Não foi possível salvar a disponibilidade localmente.',
        error,
      );
    }

    return availability;
  },
};
