export type ServiceRequestStatus =
  | 'RECEIVED'
  | 'IN_ANALYSIS'
  | 'FORWARDED_TO_DEPARTMENT'
  | 'TEAM_ASSIGNED'
  | 'ASSIGNED_TO_EXECUTOR'
  | 'IN_PROGRESS'
  | 'WAITING_DEPARTMENT_VALIDATION'
  | 'COMPLETED'
  | 'RETURNED'
  | 'CANCELED';

export type ServiceRequestImage = {
  id: string;
  imageUrl: string;
  createdAt: string;
};

export type ServiceRequestMunicipalityRegion = {
  id: string;
  name: string;
};

export type ServiceRequest = {
  id: string;
  description: string;
  status: ServiceRequestStatus;
  categoryId: string | null;
  categoryName: string;
  latitude: string | number;
  longitude: string | number;
  street: string;
  district: string;
  city: string;
  state: string;
  municipalityRegion: ServiceRequestMunicipalityRegion | null;
  complement: string | null;
  zipCode: string | null;
  images: ServiceRequestImage[];
  createdAt: string;
  updatedAt: string;
};

export type ServiceCategoryDepartment = {
  id: string;
  name: string;
};

export type AvailableServiceCategory = {
  id: string | null;
  name: string;
  description: string | null;
  routesAutomatically: boolean;
  department: ServiceCategoryDepartment | null;
};

export type AvailableServiceCategories = {
  municipality: {
    id: string;
    name: string;
    state: string;
  };
  categories: AvailableServiceCategory[];
};

export type ServiceRequestHistoryItem = {
  id: string;
  oldStatus: ServiceRequestStatus | null;
  newStatus: ServiceRequestStatus;
  description: string;
  createdAt: string;
};
