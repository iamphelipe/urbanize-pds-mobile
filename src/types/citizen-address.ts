export type CitizenAddress = {
  id: string;
  userId: string;
  label?: string | null;
  street: string;
  number?: string | null;
  noNumber: boolean;
  complement?: string | null;
  noComplement: boolean;
  district: string;
  city: string;
  state: string;
  zipCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  createdAt: string;
  updatedAt: string;
};

export type CitizenAddressPayload = {
  label?: string;
  street: string;
  number?: string;
  noNumber: boolean;
  complement?: string;
  noComplement: boolean;
  district: string;
  city: string;
  state: string;
  zipCode?: string;
  latitude?: number;
  longitude?: number;
};

export type CitizenAddressResponse = {
  address: CitizenAddress | null;
};