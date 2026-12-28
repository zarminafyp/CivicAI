export interface ApiError {
  status: number;
  code: string;
  message: string;
  details?: unknown;
  isBackendUnavailable?: boolean;
  isTimeout?: boolean;
}

export interface ApiResponse<T> {
  data: T;
  message?: string;
  success: boolean;
}

/**
 * Complaint endpoints use skip/limit pagination per backend contract.
 */
export interface SkipLimitParams {
  skip?: number;
  limit?: number;
}

export interface SkipLimitResponse<T> {
  items: T[];
  total: number;
  skip: number;
  limit: number;
}

/**
 * Notification endpoints use page/page_size pagination per backend contract.
 */
export interface PageSizeParams {
  page?: number;
  page_size?: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}
