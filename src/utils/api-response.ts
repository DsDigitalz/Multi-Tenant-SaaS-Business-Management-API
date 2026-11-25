export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  meta?: {
    page?: number;
    limit?: number;
    totalItems?: number;
    totalPages?: number;
    [key: string]: unknown;
  };
}

export class ApiResponseBuilder {
  public static success<T>(data?: T, message?: string, meta?: ApiResponse['meta']): ApiResponse<T> {
    return {
      success: true,
      ...(message ? { message } : {}),
      ...(data !== undefined ? { data } : {}),
      ...(meta ? { meta } : {})
    };
  }

  public static paginated<T>(
    items: T[],
    page: number,
    limit: number,
    totalItems: number
  ): ApiResponse<T[]> {
    const totalPages = Math.ceil(totalItems / limit);
    return {
      success: true,
      data: items,
      meta: {
        page,
        limit,
        totalItems,
        totalPages
      }
    };
  }
}
