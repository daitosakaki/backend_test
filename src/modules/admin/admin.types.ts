// backend/src/modules/admin/admin.types.ts

/**
 * Admin Module Types
 * Type definitions for admin panel
 */

import { Types } from 'mongoose';

// ==================== ENUMS ====================

export type AdminRole = 'super_admin' | 'admin' | 'moderator' | 'support' | 'analyst';

export type AdminStatus = 'active' | 'suspended';

export type UserStatus = 'active' | 'suspended' | 'banned' | 'deleted';

export type ReportStatus = 'pending' | 'reviewing' | 'resolved' | 'dismissed';

export type ReportReason =
  | 'spam'
  | 'harassment'
  | 'hate_speech'
  | 'violence'
  | 'nudity'
  | 'misinformation'
  | 'copyright'
  | 'impersonation'
  | 'other';

export type ReportTargetType = 'user' | 'post' | 'comment' | 'message' | 'listing' | 'dating_profile';

export type ReportAction = 'none' | 'warning' | 'content_removed' | 'user_suspended' | 'user_banned';

export type AdminLogAction =
  | 'user_banned'
  | 'user_suspended'
  | 'user_unsuspended'
  | 'user_unbanned'
  | 'user_verified'
  | 'user_unverified'
  | 'post_deleted'
  | 'post_hidden'
  | 'post_restored'
  | 'comment_deleted'
  | 'report_resolved'
  | 'report_dismissed'
  | 'flag_updated'
  | 'flag_created'
  | 'flag_deleted'
  | 'admin_created'
  | 'admin_updated'
  | 'admin_suspended'
  | 'settings_changed';

export type AdminLogTargetType =
  | 'user'
  | 'post'
  | 'comment'
  | 'listing'
  | 'report'
  | 'flag'
  | 'admin'
  | 'system';

export type FeatureFlagCategory =
  | 'messaging'
  | 'social'
  | 'dating'
  | 'listings'
  | 'profile'
  | 'notifications'
  | 'privacy'
  | 'premium'
  | 'system';

export type SubscriptionPlan = 'free' | 'premium' | 'business';

export type Platform = 'ios' | 'android' | 'web';

// ==================== ADMIN USER ====================

export interface IAdminUser {
  _id: Types.ObjectId;
  email: string;
  passwordHash: string;
  name: string;
  avatar?: string;
  role: AdminRole;
  permissions: string[];
  status: AdminStatus;
  lastLoginAt?: Date;
  lastLoginIp?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminUserResponse {
  id: string;
  email: string;
  name: string;
  avatar?: string;
  role: AdminRole;
  permissions: string[];
  status: AdminStatus;
  lastLoginAt?: string;
  createdAt: string;
}

// ==================== ADMIN PERMISSIONS ====================

export const ADMIN_PERMISSIONS = {
  // Users
  USERS_READ: 'users:read',
  USERS_WRITE: 'users:write',
  USERS_DELETE: 'users:delete',
  USERS_BAN: 'users:ban',
  USERS_VERIFY: 'users:verify',

  // Posts
  POSTS_READ: 'posts:read',
  POSTS_DELETE: 'posts:delete',
  POSTS_HIDE: 'posts:hide',

  // Comments
  COMMENTS_READ: 'comments:read',
  COMMENTS_DELETE: 'comments:delete',

  // Reports
  REPORTS_READ: 'reports:read',
  REPORTS_MANAGE: 'reports:manage',

  // Feature Flags
  FLAGS_READ: 'flags:read',
  FLAGS_WRITE: 'flags:write',

  // Analytics
  ANALYTICS_READ: 'analytics:read',

  // Admin Management
  ADMIN_READ: 'admin:read',
  ADMIN_WRITE: 'admin:write',

  // System
  SYSTEM_SETTINGS: 'system:settings',
} as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[keyof typeof ADMIN_PERMISSIONS];

// Role permissions mapping
export const ROLE_PERMISSIONS: Record<AdminRole, AdminPermission[]> = {
  super_admin: Object.values(ADMIN_PERMISSIONS),
  admin: [
    ADMIN_PERMISSIONS.USERS_READ,
    ADMIN_PERMISSIONS.USERS_WRITE,
    ADMIN_PERMISSIONS.USERS_BAN,
    ADMIN_PERMISSIONS.USERS_VERIFY,
    ADMIN_PERMISSIONS.POSTS_READ,
    ADMIN_PERMISSIONS.POSTS_DELETE,
    ADMIN_PERMISSIONS.POSTS_HIDE,
    ADMIN_PERMISSIONS.COMMENTS_READ,
    ADMIN_PERMISSIONS.COMMENTS_DELETE,
    ADMIN_PERMISSIONS.REPORTS_READ,
    ADMIN_PERMISSIONS.REPORTS_MANAGE,
    ADMIN_PERMISSIONS.FLAGS_READ,
    ADMIN_PERMISSIONS.FLAGS_WRITE,
    ADMIN_PERMISSIONS.ANALYTICS_READ,
  ],
  moderator: [
    ADMIN_PERMISSIONS.USERS_READ,
    ADMIN_PERMISSIONS.POSTS_READ,
    ADMIN_PERMISSIONS.POSTS_DELETE,
    ADMIN_PERMISSIONS.POSTS_HIDE,
    ADMIN_PERMISSIONS.COMMENTS_READ,
    ADMIN_PERMISSIONS.COMMENTS_DELETE,
    ADMIN_PERMISSIONS.REPORTS_READ,
    ADMIN_PERMISSIONS.REPORTS_MANAGE,
  ],
  support: [
    ADMIN_PERMISSIONS.USERS_READ,
    ADMIN_PERMISSIONS.POSTS_READ,
    ADMIN_PERMISSIONS.REPORTS_READ,
  ],
  analyst: [
    ADMIN_PERMISSIONS.USERS_READ,
    ADMIN_PERMISSIONS.ANALYTICS_READ,
    ADMIN_PERMISSIONS.FLAGS_READ,
  ],
};

// ==================== ADMIN LOG ====================

export interface IAdminLog {
  _id: Types.ObjectId;
  adminId: Types.ObjectId;
  action: AdminLogAction;
  target: {
    type: AdminLogTargetType;
    id?: Types.ObjectId;
  };
  details: {
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    reason?: string;
  };
  ip?: string;
  userAgent?: string;
  createdAt: Date;
}

export interface AdminLogResponse {
  id: string;
  adminId: string;
  adminName?: string;
  action: AdminLogAction;
  target: {
    type: AdminLogTargetType;
    id?: string;
  };
  details: {
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    reason?: string;
  };
  ip?: string;
  createdAt: string;
}

// ==================== REPORT ====================

export interface IReport {
  _id: Types.ObjectId;
  reporterId: Types.ObjectId;
  target: {
    type: ReportTargetType;
    id: Types.ObjectId;
    ownerId?: Types.ObjectId;
  };
  reason: ReportReason;
  description?: string;
  screenshots?: string[];
  status: ReportStatus;
  priority: number;
  resolution?: {
    action: ReportAction;
    resolvedBy: Types.ObjectId;
    resolvedAt: Date;
    notes?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

export interface ReportResponse {
  id: string;
  reporter: {
    id: string;
    username: string;
    displayName: string;
  };
  target: {
    type: ReportTargetType;
    id: string;
    ownerId?: string;
    preview?: string;
  };
  reason: ReportReason;
  description?: string;
  screenshots?: string[];
  status: ReportStatus;
  priority: number;
  resolution?: {
    action: ReportAction;
    resolvedBy: string;
    resolvedAt: string;
    notes?: string;
  };
  createdAt: string;
}

// ==================== FEATURE FLAG ====================

export interface IFeatureFlag {
  _id: Types.ObjectId;
  key: string;
  name: string;
  description?: string;
  category: FeatureFlagCategory;
  enabled: boolean;
  rollout: {
    percentage: number;
    userIds: Types.ObjectId[];
  };
  permissions: {
    free: boolean;
    premium: boolean;
    business: boolean;
  };
  userSetting?: {
    hasUserSetting: boolean;
    settingKey?: string;
    settingLabel?: {
      tr: string;
      en: string;
    };
    defaultValue?: boolean;
  };
  regions: string[];
  platforms: Platform[];
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface FeatureFlagResponse {
  key: string;
  name: string;
  description?: string;
  category: FeatureFlagCategory;
  enabled: boolean;
  rollout: {
    percentage: number;
    userIds: string[];
  };
  permissions: {
    free: boolean;
    premium: boolean;
    business: boolean;
  };
  userSetting?: {
    hasUserSetting: boolean;
    settingKey?: string;
    settingLabel?: {
      tr: string;
      en: string;
    };
    defaultValue?: boolean;
  };
  regions: string[];
  platforms: Platform[];
  updatedAt: string;
}

// ==================== DASHBOARD ====================

export interface DashboardStats {
  users: {
    total: number;
    active: number;
    new24h: number;
    new7d: number;
    premium: number;
    banned: number;
  };
  posts: {
    total: number;
    new24h: number;
    new7d: number;
  };
  interactions: {
    likes24h: number;
    comments24h: number;
    reposts24h: number;
  };
  reports: {
    pending: number;
    resolved24h: number;
    total: number;
  };
  messages: {
    total24h: number;
    conversations24h: number;
  };
  growth: {
    usersWeekly: number[];
    postsWeekly: number[];
  };
}

export interface SystemHealth {
  database: {
    status: 'healthy' | 'degraded' | 'down';
    latency: number;
  };
  cache: {
    status: 'healthy' | 'degraded' | 'down';
    latency: number;
    hitRate: number;
  };
  api: {
    requestsPerMinute: number;
    errorRate: number;
    avgResponseTime: number;
  };
}

// ==================== DTOs ====================

export interface AdminLoginDto {
  email: string;
  password: string;
}

export interface CreateAdminDto {
  email: string;
  password: string;
  name: string;
  role: AdminRole;
  permissions?: string[];
}

export interface UpdateAdminDto {
  name?: string;
  role?: AdminRole;
  permissions?: string[];
  status?: AdminStatus;
}

export interface BanUserDto {
  reason: string;
  permanent?: boolean;
}

export interface SuspendUserDto {
  reason: string;
  duration: number; // hours
}

export interface CreateReportDto {
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  description?: string;
  screenshots?: string[];
}

export interface ResolveReportDto {
  action: ReportAction;
  notes?: string;
}

export interface UpdateFeatureFlagDto {
  name?: string;
  description?: string;
  enabled?: boolean;
  rollout?: {
    percentage?: number;
    userIds?: string[];
  };
  permissions?: {
    free?: boolean;
    premium?: boolean;
    business?: boolean;
  };
  userSetting?: {
    hasUserSetting?: boolean;
    settingKey?: string;
    settingLabel?: {
      tr?: string;
      en?: string;
    };
    defaultValue?: boolean;
  };
  regions?: string[];
  platforms?: Platform[];
}

export interface CreateFeatureFlagDto {
  key: string;
  name: string;
  description?: string;
  category: FeatureFlagCategory;
  enabled?: boolean;
  rollout?: {
    percentage?: number;
    userIds?: string[];
  };
  permissions?: {
    free?: boolean;
    premium?: boolean;
    business?: boolean;
  };
  regions?: string[];
  platforms?: Platform[];
}

// ==================== QUERY PARAMS ====================

export interface AdminUsersQuery {
  status?: UserStatus;
  search?: string;
  sortBy?: 'createdAt' | 'lastSeenAt' | 'followersCount';
  sortOrder?: 'asc' | 'desc';
  cursor?: string;
  limit?: number;
}

export interface AdminReportsQuery {
  status?: ReportStatus;
  reason?: ReportReason;
  targetType?: ReportTargetType;
  priority?: number;
  sortBy?: 'createdAt' | 'priority';
  sortOrder?: 'asc' | 'desc';
  cursor?: string;
  limit?: number;
}

export interface AdminLogsQuery {
  adminId?: string;
  action?: AdminLogAction;
  targetType?: AdminLogTargetType;
  startDate?: string;
  endDate?: string;
  cursor?: string;
  limit?: number;
}

export interface FeatureFlagsQuery {
  category?: FeatureFlagCategory;
  enabled?: boolean;
  search?: string;
}
