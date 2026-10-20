export type UserRole =
  | 'ADMIN'
  | 'MANAGER'
  | 'DEPARTMENT_MANAGER'
  | 'EXECUTOR'
  | 'CITIZEN';

export type User = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  cpf?: string | null;
  birthDate?: string | null;
  phone?: string | null;
  createdAt?: string;
  updatedAt?: string;
};
