export type UserRole = 'citizen' | 'officer' | 'admin';

export interface AuthUser {
  id: number | string;
  full_name: string;
  email: string;
  role: UserRole;
  phone?: string | null;
  address?: string | null;
  department_id?: number | string | null;
  department_name?: string | null;
  department?: { id: number | string; name: string; code: string; is_active?: boolean } | null;
  service_region?: string | null;
  service_regions?: string[] | null;
  service_latitude?: number | null;
  service_longitude?: number | null;
  service_radius_km?: number | null;
  active_complaints_count?: number | null;
  max_active_complaints?: number | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  full_name: string;
  email: string;
  password: string;
  phone?: string;
  address?: string;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: string;
  expires_in_minutes?: number;
  user: AuthUser;
}

export interface UpdateProfileRequest {
  full_name?: string;
  phone?: string;
  address?: string;
}

export interface ChangePasswordRequest {
  current_password: string;
  new_password: string;
}

export interface OfficerDepartmentContext {
  user_id: number;
  role: UserRole;
  department_id?: number | null;
  department_name?: string | null;
  department_code?: string | null;
}

export interface AdminUserFilterParams {
  role?: UserRole | '';
  department_id?: number | string;
  is_active?: boolean;
  search?: string;
  skip?: number;
  limit?: number;
}

export interface AdminUserUpdateRequest {
  full_name?: string;
  phone?: string | null;
  address?: string | null;
  role?: UserRole;
  department_id?: number | null;
}
