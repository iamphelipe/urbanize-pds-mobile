import type {
  MunicipalityRegionAvailabilityResponse,
} from '@/src/services/municipalityRegionService';
import type {
  AvailableServiceCategories,
} from '@/src/types';
import type {
  CitizenAddress,
} from '@/src/types/citizen-address';

export type CachedCitizenAddress = {
  savedAt: string;
  address: CitizenAddress;
};

export type CachedMunicipalityAvailability = {
  key: string;
  savedAt: string;
  data: MunicipalityRegionAvailabilityResponse;
};

export type CachedServiceCategories = {
  key: string;
  savedAt: string;
  data: AvailableServiceCategories;
};

export type RequestFormOfflineCache = {
  version: 1;
  addresses: Record<string, CachedCitizenAddress>;
  availabilities: Record<
    string,
    CachedMunicipalityAvailability
  >;
  categories: Record<
    string,
    CachedServiceCategories
  >;
};
