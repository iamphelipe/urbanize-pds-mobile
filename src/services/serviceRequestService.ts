import { api } from '@/src/lib/api';
import { saveCachedServiceCategories } from '@/src/offline/requestFormCacheStorage';
import {
  AvailableServiceCategories,
  ServiceRequest,
  ServiceRequestHistoryItem,
} from '@/src/types';

export type CreateServiceRequestImage = {
  uri: string;
  name?: string;
  type?: string;
};

export type CreateServiceRequestPayload = {
  description: string;
  categoryId: string;
  clientRequestId?: string;
  latitude: string | number;
  longitude: string | number;
  street: string;
  district: string;
  city: string;
  state: string;
  complement?: string;
  zipCode?: string;
  images: CreateServiceRequestImage[];
};

function normalizeList(data: unknown): ServiceRequest[] {
  const payload = data as {
    data?: ServiceRequest[];
    items?: ServiceRequest[];
    requests?: ServiceRequest[];
    serviceRequests?: ServiceRequest[];
  };

  return payload.data ?? payload.items ?? payload.requests ?? payload.serviceRequests ?? (Array.isArray(data) ? data : []);
}

function normalizeItem(data: unknown): ServiceRequest {
  const payload = data as { data?: ServiceRequest; serviceRequest?: ServiceRequest };
  return payload.data ?? payload.serviceRequest ?? (data as ServiceRequest);
}

function normalizeAvailableCategories(data: unknown): AvailableServiceCategories {
  const payload = data as {
    data?: AvailableServiceCategories;
    serviceCategories?: AvailableServiceCategories;
  };

  return payload.data ?? payload.serviceCategories ?? (data as AvailableServiceCategories);
}

function appendIfDefined(formData: FormData, key: string, value: string | number | undefined) {
  if (value !== undefined && value !== '') {
    formData.append(key, String(value));
  }
}

export const serviceRequestService = {
  async availableCategories(city: string, state: string) {
    const response = await api.get('/service-request-categories', {
      params: {
        city: city.trim(),
        state: state.trim().toUpperCase(),
      },
    });

    const categories = normalizeAvailableCategories(
      response.data,
    );

    try {
      await saveCachedServiceCategories(
        city,
        state,
        categories,
      );
    } catch (error) {
      console.log(
        '[Urbanize Offline Cache] Não foi possível salvar as categorias localmente.',
        error,
      );
    }

    return categories;
  },

  async list() {
    const response = await api.get('/service-requests/my');
    return normalizeList(response.data);
  },

  async detail(id: string) {
    const response = await api.get(`/service-requests/${id}`);
    return normalizeItem(response.data);
  },

  async history(id: string) {
    const response = await api.get(`/service-requests/${id}/history`);
    const payload = response.data as { data?: ServiceRequestHistoryItem[]; history?: ServiceRequestHistoryItem[] };
    return payload.data ?? payload.history ?? (Array.isArray(response.data) ? response.data : []);
  },

  async create(payload: CreateServiceRequestPayload) {
    if (!payload.categoryId?.trim()) {
      throw new Error('Selecione uma categoria antes de enviar a solicitação.');
    }
    const formData = new FormData();

    appendIfDefined(formData, 'description', payload.description);
    appendIfDefined(formData, 'categoryId', payload.categoryId);
    appendIfDefined(
      formData,
      'clientRequestId',
      payload.clientRequestId,
    );
    appendIfDefined(formData, 'latitude', payload.latitude);
    appendIfDefined(formData, 'longitude', payload.longitude);
    appendIfDefined(formData, 'street', payload.street);
    appendIfDefined(formData, 'district', payload.district);
    appendIfDefined(formData, 'city', payload.city);
    appendIfDefined(formData, 'state', payload.state);
    appendIfDefined(formData, 'complement', payload.complement);
    appendIfDefined(formData, 'zipCode', payload.zipCode);

    payload.images.forEach((image, index) => {
      formData.append('images', {
        uri: image.uri,
        name: image.name ?? `request-image-${index + 1}.jpg`,
        type: image.type ?? 'image/jpeg',
      } as unknown as Blob);
    });

    const response = await api.post('/service-requests', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    return normalizeItem(response.data);
  },
};
