// backend/src/modules/admin/admin.schema.ts

/**
 * Admin Module Schemas
 * Zod validation schemas for admin operations
 */

import { z } from 'zod';

// ==================== ENUMS ====================

export const adminRoleSchema = z.enum([
  'super_admin',
  'admin',
  'moderator',
  'support',
  'analyst',
]);

export const adminStatusSchema = z.enum(['active', 'suspended']);

export const userStatusSchema = z.enum(['active', 'suspended', 'banned', 'deleted']);

export const reportStatusSchema = z.enum(['pending', 'reviewing', 'resolved', 'dismissed']);

export const reportReasonSchema = z.enum([
  'spam',
  'harassment',
  'hate_speech',
  'violence',
  'nudity',
  'misinformation',
  'copyright',
  'impersonation',
  'other',
]);

export const reportTargetTypeSchema = z.enum([
  'user',
  'post',
  'comment',
  'message',
  'listing',
  'dating_profile',
]);

export const reportActionSchema = z.enum([
  'none',
  'warning',
  'content_removed',
  'user_suspended',
  'user_banned',
]);

export const featureFlagCategorySchema = z.enum([
  'messaging',
  'social',
  'dating',
  'listings',
  'profile',
  'notifications',
  'privacy',
  'premium',
  'system',
]);

export const platformSchema = z.enum(['ios', 'android', 'web']);

export const adminLogActionSchema = z.enum([
  'user_banned',
  'user_suspended',
  'user_unsuspended',
  'user_unbanned',
  'user_verified',
  'user_unverified',
  'post_deleted',
  'post_hidden',
  'post_restored',
  'comment_deleted',
  'report_resolved',
  'report_dismissed',
  'flag_updated',
  'flag_created',
  'flag_deleted',
  'admin_created',
  'admin_updated',
  'admin_suspended',
  'settings_changed',
]);

export const adminLogTargetTypeSchema = z.enum([
  'user',
  'post',
  'comment',
  'listing',
  'report',
  'flag',
  'admin',
  'system',
]);

// ==================== AUTH ====================

export const adminLoginSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

// ==================== ADMIN USER ====================

export const createAdminSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(2).max(100),
  role: adminRoleSchema,
  permissions: z.array(z.string()).optional(),
});

export const updateAdminSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  role: adminRoleSchema.optional(),
  permissions: z.array(z.string()).optional(),
  status: adminStatusSchema.optional(),
});

// ==================== USER MANAGEMENT ====================

export const banUserSchema = z.object({
  reason: z.string().min(10, 'Reason must be at least 10 characters').max(500),
  permanent: z.boolean().optional().default(false),
});

export const suspendUserSchema = z.object({
  reason: z.string().min(10, 'Reason must be at least 10 characters').max(500),
  duration: z.number().int().min(1).max(720), // 1 hour to 30 days
});

export const updateUserStatusSchema = z.object({
  status: userStatusSchema,
  reason: z.string().max(500).optional(),
});

export const verifyUserSchema = z.object({
  verified: z.boolean(),
});

// ==================== REPORTS ====================

export const createReportSchema = z.object({
  targetType: reportTargetTypeSchema,
  targetId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid target ID'),
  reason: reportReasonSchema,
  description: z.string().max(1000).optional(),
  screenshots: z.array(z.string().url()).max(5).optional(),
});

export const resolveReportSchema = z.object({
  action: reportActionSchema,
  notes: z.string().max(1000).optional(),
});

export const updateReportStatusSchema = z.object({
  status: reportStatusSchema,
});

// ==================== FEATURE FLAGS ====================

export const createFeatureFlagSchema = z.object({
  key: z
    .string()
    .min(3)
    .max(50)
    .regex(/^[a-z][a-z0-9_]*$/, 'Key must start with letter and contain only lowercase letters, numbers, and underscores'),
  name: z.string().min(2).max(100),
  description: z.string().max(500).optional(),
  category: featureFlagCategorySchema,
  enabled: z.boolean().optional().default(false),
  rollout: z
    .object({
      percentage: z.number().min(0).max(100).optional().default(100),
      userIds: z.array(z.string()).optional().default([]),
    })
    .optional(),
  permissions: z
    .object({
      free: z.boolean().optional().default(true),
      premium: z.boolean().optional().default(true),
      business: z.boolean().optional().default(true),
    })
    .optional(),
  regions: z.array(z.string()).optional().default(['*']),
  platforms: z.array(platformSchema).optional().default(['ios', 'android', 'web']),
});

export const updateFeatureFlagSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  description: z.string().max(500).optional(),
  enabled: z.boolean().optional(),
  rollout: z
    .object({
      percentage: z.number().min(0).max(100).optional(),
      userIds: z.array(z.string()).optional(),
    })
    .optional(),
  permissions: z
    .object({
      free: z.boolean().optional(),
      premium: z.boolean().optional(),
      business: z.boolean().optional(),
    })
    .optional(),
  userSetting: z
    .object({
      hasUserSetting: z.boolean().optional(),
      settingKey: z.string().optional(),
      settingLabel: z
        .object({
          tr: z.string().optional(),
          en: z.string().optional(),
        })
        .optional(),
      defaultValue: z.boolean().optional(),
    })
    .optional(),
  regions: z.array(z.string()).optional(),
  platforms: z.array(platformSchema).optional(),
});

// ==================== QUERY PARAMS ====================

export const adminUsersQuerySchema = z.object({
  status: userStatusSchema.optional(),
  search: z.string().max(100).optional(),
  sortBy: z.enum(['createdAt', 'lastSeenAt', 'followersCount']).optional().default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const adminReportsQuerySchema = z.object({
  status: reportStatusSchema.optional(),
  reason: reportReasonSchema.optional(),
  targetType: reportTargetTypeSchema.optional(),
  priority: z.coerce.number().int().min(1).max(5).optional(),
  sortBy: z.enum(['createdAt', 'priority']).optional().default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const adminLogsQuerySchema = z.object({
  adminId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  action: adminLogActionSchema.optional(),
  targetType: adminLogTargetTypeSchema.optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
});

export const featureFlagsQuerySchema = z.object({
  category: featureFlagCategorySchema.optional(),
  enabled: z
    .string()
    .transform((val) => val === 'true')
    .optional(),
  search: z.string().max(100).optional(),
});

// ==================== PARAMS ====================

export const userIdParamsSchema = z.object({
  userId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid user ID'),
});

export const adminIdParamsSchema = z.object({
  adminId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid admin ID'),
});

export const reportIdParamsSchema = z.object({
  reportId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid report ID'),
});

export const flagKeyParamsSchema = z.object({
  key: z.string().min(3).max(50),
});

// ==================== TYPE EXPORTS ====================

export type AdminLoginInput = z.infer<typeof adminLoginSchema>;
export type CreateAdminInput = z.infer<typeof createAdminSchema>;
export type UpdateAdminInput = z.infer<typeof updateAdminSchema>;
export type BanUserInput = z.infer<typeof banUserSchema>;
export type SuspendUserInput = z.infer<typeof suspendUserSchema>;
export type CreateReportInput = z.infer<typeof createReportSchema>;
export type ResolveReportInput = z.infer<typeof resolveReportSchema>;
export type CreateFeatureFlagInput = z.infer<typeof createFeatureFlagSchema>;
export type UpdateFeatureFlagInput = z.infer<typeof updateFeatureFlagSchema>;
export type AdminUsersQueryInput = z.infer<typeof adminUsersQuerySchema>;
export type AdminReportsQueryInput = z.infer<typeof adminReportsQuerySchema>;
export type AdminLogsQueryInput = z.infer<typeof adminLogsQuerySchema>;
export type FeatureFlagsQueryInput = z.infer<typeof featureFlagsQuerySchema>;
