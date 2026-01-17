// backend/src/shared/types/common.ts

/**
 * Common Types
 * Shared type definitions used across the application
 */

// ==================== API RESPONSE ====================

/**
 * Standard success response format
 */
export interface SuccessResponse<T = unknown> {
  success: true;
  data: T;
}

/**
 * Standard error response format
 */
export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

/**
 * Generic API response
 */
export type ApiResponse<T = unknown> = SuccessResponse<T> | ErrorResponse;

// ==================== PAGINATION ====================

/**
 * Pagination metadata for cursor-based pagination
 */
export interface PaginationMeta {
  hasMore: boolean;
  nextCursor: string | null;
}

/**
 * Paginated response
 */
export interface PaginatedResponse<T> {
  data: T[];
  pagination: PaginationMeta;
}

/**
 * Offset pagination metadata
 */
export interface OffsetPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

// ==================== COMMON ENTITIES ====================

/**
 * Base entity with timestamps
 */
export interface BaseEntity {
  id: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Soft-deletable entity
 */
export interface SoftDeletable {
  deletedAt?: Date;
  isDeleted?: boolean;
}

// ==================== USER RELATED ====================

/**
 * Basic user info (for references)
 */
export interface UserReference {
  id: string;
  username: string;
  displayName: string;
  avatar?: string;
  isVerified?: boolean;
}

/**
 * User roles
 */
export type UserRole = 'user' | 'admin' | 'superadmin';

/**
 * User status
 */
export type UserStatus = 'active' | 'suspended' | 'banned' | 'deleted';

/**
 * Subscription plans
 */
export type SubscriptionPlan = 'free' | 'premium' | 'business';

// ==================== CONTENT RELATED ====================

/**
 * Visibility options
 */
export type Visibility = 'public' | 'private' | 'followers';

/**
 * Content status
 */
export type ContentStatus = 'active' | 'deleted' | 'hidden';

/**
 * Report reasons
 */
export type ReportReason =
  | 'spam'
  | 'harassment'
  | 'inappropriate'
  | 'fake'
  | 'violence'
  | 'hate_speech'
  | 'scam'
  | 'other';

// ==================== MEDIA ====================

/**
 * Media types
 */
export type MediaType = 'image' | 'video' | 'voice';

/**
 * Media info
 */
export interface MediaInfo {
  type: MediaType;
  url: string;
  thumbnailUrl?: string;
  width?: number;
  height?: number;
  duration?: number;
  blurhash?: string;
  size?: number;
  mimeType?: string;
}

// ==================== GEO ====================

/**
 * GeoJSON Point
 */
export interface GeoPoint {
  type: 'Point';
  coordinates: [number, number]; // [longitude, latitude]
}

/**
 * Location with name
 */
export interface LocationInfo extends GeoPoint {
  name?: string;
  city?: string;
  country?: string;
}

// ==================== PLATFORM ====================

/**
 * Platform types
 */
export type Platform = 'ios' | 'android' | 'web';

/**
 * Device info
 */
export interface DeviceInfo {
  deviceId: string;
  deviceName?: string;
  platform: Platform;
  userAgent?: string;
  ip?: string;
}

// ==================== NOTIFICATIONS ====================

/**
 * Notification types
 */
export type NotificationType =
  | 'like'
  | 'comment'
  | 'comment_like'
  | 'reply'
  | 'mention'
  | 'follow'
  | 'follow_request'
  | 'follow_accepted'
  | 'repost'
  | 'quote'
  | 'message'
  | 'match'
  | 'system';

/**
 * Notification channels
 */
export type NotificationChannel = 'push' | 'email' | 'sms' | 'in_app';

// ==================== UTILITY TYPES ====================

/**
 * Make all properties optional except specified keys
 */
export type PartialExcept<T, K extends keyof T> = Partial<T> & Pick<T, K>;

/**
 * Make specified keys required
 */
export type RequiredKeys<T, K extends keyof T> = T & Required<Pick<T, K>>;

/**
 * Deep partial type
 */
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

/**
 * Nullable type
 */
export type Nullable<T> = T | null;

/**
 * Optional type (can be undefined)
 */
export type Optional<T> = T | undefined;
