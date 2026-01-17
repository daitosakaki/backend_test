// backend/src/shared/utils/pagination.ts

/**
 * Pagination Utilities
 * Functions for cursor-based pagination
 */

// ==================== CONSTANTS ====================

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

// ==================== TYPES ====================

export interface PaginationParams {
  cursor?: string;
  limit?: number;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    hasMore: boolean;
    nextCursor: string | null;
  };
}

export interface CursorData {
  id?: string;
  createdAt?: string;
  [key: string]: unknown;
}

// ==================== CURSOR ENCODING ====================

/**
 * Encode cursor data to a base64url string
 */
export function encodeCursor(data: CursorData): string {
  return Buffer.from(JSON.stringify(data)).toString('base64url');
}

/**
 * Decode a cursor string to cursor data
 */
export function decodeCursor<T extends CursorData>(cursor: string): T | null {
  try {
    const decoded = Buffer.from(cursor, 'base64url').toString('utf-8');
    return JSON.parse(decoded) as T;
  } catch {
    return null;
  }
}

// ==================== PAGINATION HELPERS ====================

/**
 * Parse pagination parameters from query
 */
export function parsePaginationParams(query: Record<string, unknown>): PaginationParams {
  const limit = Math.min(
    Math.max(1, Number(query.limit) || DEFAULT_PAGE_SIZE),
    MAX_PAGE_SIZE
  );

  return {
    cursor: typeof query.cursor === 'string' ? query.cursor : undefined,
    limit,
  };
}

/**
 * Create a paginated result from items
 * @param items - Array of items (should have length = limit + 1 if there are more)
 * @param limit - Page size
 * @param cursorField - Field to use for cursor (default: 'createdAt')
 */
export function createPaginatedResult<T extends Record<string, unknown>>(
  items: T[],
  limit: number,
  cursorField: keyof T = 'createdAt' as keyof T
): PaginatedResult<T> {
  const hasMore = items.length > limit;
  const data = hasMore ? items.slice(0, limit) : items;

  let nextCursor: string | null = null;
  if (hasMore && data.length > 0) {
    const lastItem = data[data.length - 1];
    const cursorData: CursorData = {};

    // Include _id or id if available
    if ('_id' in lastItem) {
      cursorData.id = String(lastItem._id);
    } else if ('id' in lastItem) {
      cursorData.id = String(lastItem.id);
    }

    // Include cursor field
    const cursorValue = lastItem[cursorField];
    if (cursorValue instanceof Date) {
      cursorData[cursorField as string] = cursorValue.toISOString();
    } else {
      cursorData[cursorField as string] = cursorValue;
    }

    nextCursor = encodeCursor(cursorData);
  }

  return {
    data,
    pagination: {
      hasMore,
      nextCursor,
    },
  };
}

/**
 * Build MongoDB query filter from cursor
 */
export function buildCursorQuery(
  cursor: string | undefined,
  cursorField: string = 'createdAt',
  direction: 'asc' | 'desc' = 'desc'
): Record<string, unknown> {
  if (!cursor) return {};

  const cursorData = decodeCursor(cursor);
  if (!cursorData) return {};

  const operator = direction === 'desc' ? '$lt' : '$gt';

  if (cursorData[cursorField]) {
    return { [cursorField]: { [operator]: new Date(cursorData[cursorField] as string) } };
  }

  if (cursorData.id) {
    return { _id: { [operator]: cursorData.id } };
  }

  return {};
}

// ==================== OFFSET PAGINATION (Legacy) ====================

export interface OffsetPaginationParams {
  page?: number;
  limit?: number;
}

export interface OffsetPaginatedResult<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

/**
 * Parse offset pagination parameters
 */
export function parseOffsetParams(query: Record<string, unknown>): OffsetPaginationParams {
  return {
    page: Math.max(1, Number(query.page) || 1),
    limit: Math.min(Math.max(1, Number(query.limit) || DEFAULT_PAGE_SIZE), MAX_PAGE_SIZE),
  };
}

/**
 * Create offset paginated result
 */
export function createOffsetResult<T>(
  data: T[],
  total: number,
  page: number,
  limit: number
): OffsetPaginatedResult<T> {
  const totalPages = Math.ceil(total / limit);

  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  };
}

/**
 * Calculate skip value for offset pagination
 */
export function calculateSkip(page: number, limit: number): number {
  return (page - 1) * limit;
}
