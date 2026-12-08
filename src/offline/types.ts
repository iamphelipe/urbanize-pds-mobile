import type {
  CreateServiceRequestPayload,
} from '@/src/services/serviceRequestService';

export type PendingServiceRequestStatus =
  | 'PENDING'
  | 'SENDING'
  | 'FAILED';

export type PendingServiceRequestImage = {
  uri: string;
  name: string;
  type: string;
};

export type PendingServiceRequest = {
  localId: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
  status: PendingServiceRequestStatus;
  attempts: number;
  lastError: string | null;
  requiresManualRetry?: boolean;
  payload: Omit<CreateServiceRequestPayload, 'images'> & {
    images: PendingServiceRequestImage[];
  };
};

export type PendingServiceRequestQueue = {
  version: 1;
  requests: PendingServiceRequest[];
};
