// backend/src/modules/admin/index.ts

/**
 * Admin Module
 * Admin panel for dashboard, user management, moderation, and feature flags
 *
 * Features:
 * - Admin authentication (separate from user auth)
 *   - JWT-based authentication
 *   - Role-based access control (super_admin, admin, moderator, support, analyst)
 *   - Permission system
 *   - Login rate limiting
 *
 * - Dashboard & Analytics
 *   - User statistics (total, active, new, premium, banned)
 *   - Post statistics
 *   - Interaction metrics
 *   - Report counts
 *   - Message metrics
 *   - Weekly growth charts
 *   - System health monitoring
 *
 * - User Management
 *   - List users with filtering and search
 *   - View user details
 *   - Ban/unban users
 *   - Suspend/unsuspend users
 *   - Verify/unverify users (blue badge)
 *
 * - Content Moderation
 *   - Delete posts
 *   - Delete comments
 *   - Hide/restore content
 *
 * - Report Handling
 *   - View reports with filtering
 *   - Resolve reports with actions
 *   - Dismiss reports
 *   - Priority-based queue
 *   - Report statistics
 *
 * - Feature Flags
 *   - Create/update/delete flags
 *   - Toggle flags
 *   - Rollout percentages
 *   - Beta user lists
 *   - Plan-based permissions
 *   - Region/platform targeting
 *   - User settings integration
 *
 * - Audit Logging
 *   - Track all admin actions
 *   - Filter logs by admin, action, target
 *   - Auto-expire old logs (365 days)
 *
 * Admin Roles:
 * - super_admin: Full access to everything
 * - admin: Full moderation + flags, no admin management
 * - moderator: Content moderation + reports
 * - support: Read-only user access + reports
 * - analyst: Analytics + flags read-only
 */

import { FastifyPluginAsync } from 'fastify';
import { adminRoutes } from './admin.routes.js';

// ==================== MODULE PLUGIN ====================

export const adminModule: FastifyPluginAsync = async (fastify) => {
  // Register admin routes
  await fastify.register(adminRoutes);

  fastify.log.info('Admin module registered');
};

// ==================== EXPORTS ====================

// Types
export * from './admin.types.js';

// Schemas
export * from './admin.schema.js';

// Models
export { AdminUser, AdminUserDocument, AdminUserModel } from './admin-users.model.js';
export { AdminLog, AdminLogDocument, AdminLogModel } from './admin-logs.model.js';
export { FeatureFlag, FeatureFlagDocument, FeatureFlagModel } from './feature-flags.model.js';
export { Report, ReportDocument, ReportModel } from './reports/reports.model.js';

// Services
export { dashboardService, DashboardService } from './dashboard.service.js';
export { moderationService, ModerationService } from './moderation.service.js';
export { featureFlagsService, FeatureFlagsService } from './feature-flags.service.js';
export { reportsService, ReportsService } from './reports/reports.service.js';

// Middleware
export {
  adminAuth,
  generateAdminToken,
  verifyAdminToken,
  requirePermission,
  requireAnyPermission,
  requireAllPermissions,
  requireRole,
  superAdminOnly,
  rateLimitAdminLogin,
  recordFailedLogin,
  clearLoginAttempts,
  getClientInfo,
} from './admin.middleware.js';
