export type ApiResponse<T = unknown> = {
  data?: T;
  message?: string;
  error?: string;
  issues?: unknown[];
};

export type PaginationParams = {
  page?: number;
  limit?: number;
};

