// backend/src/modules/admin/admin.routes.ts

/**
 * Admin Routes
 * REST API endpoints for admin panel
 */

import { FastifyPluginAsync } from 'fastify';
import { AdminUser } from './admin-users.model.js';
import { dashboardService } from './dashboard.service.js';
import { moderationService } from './moderation.service.js';
import { featureFlagsService } from './feature-flags.service.js';
import { reportsService } from './reports/reports.service.js';
import { validateBody, validateQuery, validateParams } from '../../shared/middlewares/validate.middleware.js';
import {
  adminAuth,
  generateAdminToken,
  requirePermission,
  requireRole,
  superAdminOnly,
  rateLimitAdminLogin,
  recordFailedLogin,
  clearLoginAttempts,
  getClientInfo,
} from './admin.middleware.js';
import {
  adminLoginSchema,
  createAdminSchema,
  updateAdminSchema,
  banUserSchema,
  suspendUserSchema,
  verifyUserSchema,
  resolveReportSchema,
  createFeatureFlagSchema,
  updateFeatureFlagSchema,
  adminUsersQuerySchema,
  adminReportsQuerySchema,
  adminLogsQuerySchema,
  featureFlagsQuerySchema,
  userIdParamsSchema,
  adminIdParamsSchema,
  reportIdParamsSchema,
  flagKeyParamsSchema,
} from './admin.schema.js';
import { ADMIN_PERMISSIONS } from './admin.types.js';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';

// ==================== ROUTES ====================

export const adminRoutes: FastifyPluginAsync = async (fastify) => {
  // ==================== AUTH ROUTES ====================

  /**
   * POST /admin/auth/login
   * Admin login
   */
  fastify.post(
    '/auth/login',
    {
      schema: {
        tags: ['Admin Auth'],
        summary: 'Admin login',
        body: {
          type: 'object',
          properties: {
            email: { type: 'string', format: 'email' },
            password: { type: 'string', minLength: 8 },
          },
          required: ['email', 'password'],
        },
      },
      preHandler: [rateLimitAdminLogin, validateBody(adminLoginSchema)],
    },
    async (request, reply) => {
      const { email, password } = request.body as { email: string; password: string };
      const clientInfo = getClientInfo(request);

      // Find admin
      const admin = await AdminUser.findByEmail(email);

      if (!admin) {
        recordFailedLogin(request.ip);
        throw AppError.unauthorized('Invalid credentials', ERROR_CODES.INVALID_CREDENTIALS);
      }

      // Check password
      const isValid = await admin.comparePassword(password);

      if (!isValid) {
        recordFailedLogin(request.ip);
        throw AppError.unauthorized('Invalid credentials', ERROR_CODES.INVALID_CREDENTIALS);
      }

      // Check status
      if (admin.status !== 'active') {
        throw AppError.forbidden('Account is suspended', ERROR_CODES.ADMIN_SUSPENDED);
      }

      // Update last login
      admin.lastLoginAt = new Date();
      admin.lastLoginIp = clientInfo.ip;
      await admin.save();

      // Clear login attempts
      clearLoginAttempts(request.ip);

      // Generate token
      const token = generateAdminToken(admin);

      return reply.send({
        success: true,
        data: {
          token,
          admin: {
            id: admin._id.toString(),
            email: admin.email,
            name: admin.name,
            role: admin.role,
            permissions: admin.permissions,
          },
        },
      });
    }
  );

  /**
   * GET /admin/auth/me
   * Get current admin info
   */
  fastify.get(
    '/auth/me',
    {
      schema: {
        tags: ['Admin Auth'],
        summary: 'Get current admin',
      },
      preHandler: adminAuth,
    },
    async (request, reply) => {
      const admin = request.admin!;

      return reply.send({
        success: true,
        data: {
          id: admin._id.toString(),
          email: admin.email,
          name: admin.name,
          avatar: admin.avatar,
          role: admin.role,
          permissions: admin.permissions,
          lastLoginAt: admin.lastLoginAt?.toISOString(),
        },
      });
    }
  );

  // ==================== DASHBOARD ROUTES ====================

  /**
   * GET /admin/dashboard/stats
   * Get dashboard statistics
   */
  fastify.get(
    '/dashboard/stats',
    {
      schema: {
        tags: ['Admin Dashboard'],
        summary: 'Get dashboard statistics',
      },
      preHandler: [adminAuth, requirePermission(ADMIN_PERMISSIONS.ANALYTICS_READ)],
    },
    async (request, reply) => {
      const stats = await dashboardService.getStats();

      return reply.send({
        success: true,
        data: stats,
      });
    }
  );

  /**
   * GET /admin/dashboard/health
   * Get system health status
   */
  fastify.get(
    '/dashboard/health',
    {
      schema: {
        tags: ['Admin Dashboard'],
        summary: 'Get system health',
      },
      preHandler: [adminAuth, requireRole(['super_admin', 'admin'])],
    },
    async (request, reply) => {
      const health = await dashboardService.getSystemHealth();

      return reply.send({
        success: true,
        data: health,
      });
    }
  );

  // ==================== USER MANAGEMENT ROUTES ====================

  /**
   * GET /admin/users
   * Get users list
   */
  fastify.get(
    '/users',
    {
      schema: {
        tags: ['Admin Users'],
        summary: 'Get users list',
      },
      preHandler: [adminAuth, requirePermission(ADMIN_PERMISSIONS.USERS_READ), validateQuery(adminUsersQuerySchema)],
    },
    async (request, reply) => {
      const query = request.query as any;
      const result = await moderationService.getUsers(query);

      return reply.send({
        success: true,
        data: result.users,
        pagination: result.pagination,
      });
    }
  );

  /**
   * GET /admin/users/:userId
   * Get user detail
   */
  fastify.get(
    '/users/:userId',
    {
      schema: {
        tags: ['Admin Users'],
        summary: 'Get user detail',
      },
      preHandler: [adminAuth, requirePermission(ADMIN_PERMISSIONS.USERS_READ), validateParams(userIdParamsSchema)],
    },
    async (request, reply) => {
      const { userId } = request.params as { userId: string };
      const user = await moderationService.getUserDetail(userId);

      return reply.send({
        success: true,
        data: user,
      });
    }
  );

  /**
   * POST /admin/users/:userId/ban
   * Ban user
   */
  fastify.post(
    '/users/:userId/ban',
    {
      schema: {
        tags: ['Admin Users'],
        summary: 'Ban user',
      },
      preHandler: [
        adminAuth,
        requirePermission(ADMIN_PERMISSIONS.USERS_BAN),
        validateParams(userIdParamsSchema),
        validateBody(banUserSchema),
      ],
    },
    async (request, reply) => {
      const { userId } = request.params as { userId: string };
      const { reason, permanent } = request.body as { reason: string; permanent?: boolean };
      const clientInfo = getClientInfo(request);

      await moderationService.banUser(userId, request.adminId!, reason, permanent, clientInfo);

      return reply.send({ success: true, message: 'User banned successfully' });
    }
  );

  /**
   * POST /admin/users/:userId/unban
   * Unban user
   */
  fastify.post(
    '/users/:userId/unban',
    {
      schema: {
        tags: ['Admin Users'],
        summary: 'Unban user',
      },
      preHandler: [adminAuth, requirePermission(ADMIN_PERMISSIONS.USERS_BAN), validateParams(userIdParamsSchema)],
    },
    async (request, reply) => {
      const { userId } = request.params as { userId: string };
      const clientInfo = getClientInfo(request);

      await moderationService.unbanUser(userId, request.adminId!, clientInfo);

      return reply.send({ success: true, message: 'User unbanned successfully' });
    }
  );

  /**
   * POST /admin/users/:userId/suspend
   * Suspend user
   */
  fastify.post(
    '/users/:userId/suspend',
    {
      schema: {
        tags: ['Admin Users'],
        summary: 'Suspend user',
      },
      preHandler: [
        adminAuth,
        requirePermission(ADMIN_PERMISSIONS.USERS_BAN),
        validateParams(userIdParamsSchema),
        validateBody(suspendUserSchema),
      ],
    },
    async (request, reply) => {
      const { userId } = request.params as { userId: string };
      const { reason, duration } = request.body as { reason: string; duration: number };
      const clientInfo = getClientInfo(request);

      const result = await moderationService.suspendUser(
        userId,
        request.adminId!,
        reason,
        duration,
        clientInfo
      );

      return reply.send({
        success: true,
        message: 'User suspended successfully',
        data: { suspendedUntil: result.suspendedUntil.toISOString() },
      });
    }
  );

  /**
   * POST /admin/users/:userId/unsuspend
   * Unsuspend user
   */
  fastify.post(
    '/users/:userId/unsuspend',
    {
      schema: {
        tags: ['Admin Users'],
        summary: 'Unsuspend user',
      },
      preHandler: [adminAuth, requirePermission(ADMIN_PERMISSIONS.USERS_BAN), validateParams(userIdParamsSchema)],
    },
    async (request, reply) => {
      const { userId } = request.params as { userId: string };
      const clientInfo = getClientInfo(request);

      await moderationService.unsuspendUser(userId, request.adminId!, clientInfo);

      return reply.send({ success: true, message: 'User unsuspended successfully' });
    }
  );

  /**
   * POST /admin/users/:userId/verify
   * Verify/unverify user
   */
  fastify.post(
    '/users/:userId/verify',
    {
      schema: {
        tags: ['Admin Users'],
        summary: 'Verify user',
      },
      preHandler: [
        adminAuth,
        requirePermission(ADMIN_PERMISSIONS.USERS_VERIFY),
        validateParams(userIdParamsSchema),
        validateBody(verifyUserSchema),
      ],
    },
    async (request, reply) => {
      const { userId } = request.params as { userId: string };
      const { verified } = request.body as { verified: boolean };
      const clientInfo = getClientInfo(request);

      await moderationService.verifyUser(userId, request.adminId!, verified, clientInfo);

      return reply.send({
        success: true,
        message: verified ? 'User verified successfully' : 'User verification removed',
      });
    }
  );

  // ==================== REPORTS ROUTES ====================

  /**
   * GET /admin/reports
   * Get reports
   */
  fastify.get(
    '/reports',
    {
      schema: {
        tags: ['Admin Reports'],
        summary: 'Get reports',
      },
      preHandler: [adminAuth, requirePermission(ADMIN_PERMISSIONS.REPORTS_READ), validateQuery(adminReportsQuerySchema)],
    },
    async (request, reply) => {
      const query = request.query as any;
      const result = await reportsService.getReports(query);

      return reply.send({
        success: true,
        data: result.reports,
        pagination: result.pagination,
      });
    }
  );

  /**
   * GET /admin/reports/:reportId
   * Get report detail
   */
  fastify.get(
    '/reports/:reportId',
    {
      schema: {
        tags: ['Admin Reports'],
        summary: 'Get report detail',
      },
      preHandler: [adminAuth, requirePermission(ADMIN_PERMISSIONS.REPORTS_READ), validateParams(reportIdParamsSchema)],
    },
    async (request, reply) => {
      const { reportId } = request.params as { reportId: string };
      const report = await reportsService.getReport(reportId);

      return reply.send({
        success: true,
        data: report,
      });
    }
  );

  /**
   * POST /admin/reports/:reportId/resolve
   * Resolve report
   */
  fastify.post(
    '/reports/:reportId/resolve',
    {
      schema: {
        tags: ['Admin Reports'],
        summary: 'Resolve report',
      },
      preHandler: [
        adminAuth,
        requirePermission(ADMIN_PERMISSIONS.REPORTS_MANAGE),
        validateParams(reportIdParamsSchema),
        validateBody(resolveReportSchema),
      ],
    },
    async (request, reply) => {
      const { reportId } = request.params as { reportId: string };
      const dto = request.body as any;
      const clientInfo = getClientInfo(request);

      const report = await reportsService.resolveReport(reportId, request.adminId!, dto, clientInfo);

      return reply.send({
        success: true,
        data: report,
      });
    }
  );

  /**
   * POST /admin/reports/:reportId/dismiss
   * Dismiss report
   */
  fastify.post(
    '/reports/:reportId/dismiss',
    {
      schema: {
        tags: ['Admin Reports'],
        summary: 'Dismiss report',
      },
      preHandler: [adminAuth, requirePermission(ADMIN_PERMISSIONS.REPORTS_MANAGE), validateParams(reportIdParamsSchema)],
    },
    async (request, reply) => {
      const { reportId } = request.params as { reportId: string };
      const { notes } = (request.body as any) || {};
      const clientInfo = getClientInfo(request);

      const report = await reportsService.dismissReport(reportId, request.adminId!, notes, clientInfo);

      return reply.send({
        success: true,
        data: report,
      });
    }
  );

  // ==================== FEATURE FLAGS ROUTES ====================

  /**
   * GET /admin/feature-flags
   * Get all feature flags
   */
  fastify.get(
    '/feature-flags',
    {
      schema: {
        tags: ['Admin Feature Flags'],
        summary: 'Get feature flags',
      },
      preHandler: [adminAuth, requirePermission(ADMIN_PERMISSIONS.FLAGS_READ), validateQuery(featureFlagsQuerySchema)],
    },
    async (request, reply) => {
      const query = request.query as any;
      const flags = await featureFlagsService.getAllFlags(query);

      return reply.send({
        success: true,
        data: flags,
      });
    }
  );

  /**
   * GET /admin/feature-flags/:key
   * Get feature flag by key
   */
  fastify.get(
    '/feature-flags/:key',
    {
      schema: {
        tags: ['Admin Feature Flags'],
        summary: 'Get feature flag',
      },
      preHandler: [adminAuth, requirePermission(ADMIN_PERMISSIONS.FLAGS_READ), validateParams(flagKeyParamsSchema)],
    },
    async (request, reply) => {
      const { key } = request.params as { key: string };
      const flag = await featureFlagsService.getFlag(key);

      return reply.send({
        success: true,
        data: flag,
      });
    }
  );

  /**
   * POST /admin/feature-flags
   * Create feature flag
   */
  fastify.post(
    '/feature-flags',
    {
      schema: {
        tags: ['Admin Feature Flags'],
        summary: 'Create feature flag',
      },
      preHandler: [adminAuth, requirePermission(ADMIN_PERMISSIONS.FLAGS_WRITE), validateBody(createFeatureFlagSchema)],
    },
    async (request, reply) => {
      const dto = request.body as any;
      const clientInfo = getClientInfo(request);

      const flag = await featureFlagsService.createFlag(dto, request.adminId!, clientInfo);

      return reply.status(201).send({
        success: true,
        data: flag,
      });
    }
  );

  /**
   * PATCH /admin/feature-flags/:key
   * Update feature flag
   */
  fastify.patch(
    '/feature-flags/:key',
    {
      schema: {
        tags: ['Admin Feature Flags'],
        summary: 'Update feature flag',
      },
      preHandler: [
        adminAuth,
        requirePermission(ADMIN_PERMISSIONS.FLAGS_WRITE),
        validateParams(flagKeyParamsSchema),
        validateBody(updateFeatureFlagSchema),
      ],
    },
    async (request, reply) => {
      const { key } = request.params as { key: string };
      const dto = request.body as any;
      const clientInfo = getClientInfo(request);

      const flag = await featureFlagsService.updateFlag(key, dto, request.adminId!, clientInfo);

      return reply.send({
        success: true,
        data: flag,
      });
    }
  );

  /**
   * DELETE /admin/feature-flags/:key
   * Delete feature flag
   */
  fastify.delete(
    '/feature-flags/:key',
    {
      schema: {
        tags: ['Admin Feature Flags'],
        summary: 'Delete feature flag',
      },
      preHandler: [adminAuth, requirePermission(ADMIN_PERMISSIONS.FLAGS_WRITE), validateParams(flagKeyParamsSchema)],
    },
    async (request, reply) => {
      const { key } = request.params as { key: string };
      const clientInfo = getClientInfo(request);

      await featureFlagsService.deleteFlag(key, request.adminId!, clientInfo);

      return reply.send({ success: true });
    }
  );

  /**
   * POST /admin/feature-flags/:key/toggle
   * Toggle feature flag
   */
  fastify.post(
    '/feature-flags/:key/toggle',
    {
      schema: {
        tags: ['Admin Feature Flags'],
        summary: 'Toggle feature flag',
      },
      preHandler: [adminAuth, requirePermission(ADMIN_PERMISSIONS.FLAGS_WRITE), validateParams(flagKeyParamsSchema)],
    },
    async (request, reply) => {
      const { key } = request.params as { key: string };
      const clientInfo = getClientInfo(request);

      const flag = await featureFlagsService.toggleFlag(key, request.adminId!, clientInfo);

      return reply.send({
        success: true,
        data: flag,
      });
    }
  );

  // ==================== ADMIN LOGS ROUTES ====================

  /**
   * GET /admin/logs
   * Get admin action logs
   */
  fastify.get(
    '/logs',
    {
      schema: {
        tags: ['Admin Logs'],
        summary: 'Get admin logs',
      },
      preHandler: [adminAuth, requireRole(['super_admin', 'admin']), validateQuery(adminLogsQuerySchema)],
    },
    async (request, reply) => {
      const query = request.query as any;

      // Parse dates if provided
      if (query.startDate) query.startDate = new Date(query.startDate);
      if (query.endDate) query.endDate = new Date(query.endDate);

      const result = await moderationService.getLogs(query);

      return reply.send({
        success: true,
        data: result.logs,
        pagination: result.pagination,
      });
    }
  );

  // ==================== ADMIN MANAGEMENT ROUTES ====================

  /**
   * GET /admin/admins
   * Get all admins (super admin only)
   */
  fastify.get(
    '/admins',
    {
      schema: {
        tags: ['Admin Management'],
        summary: 'Get all admins',
      },
      preHandler: [adminAuth, superAdminOnly],
    },
    async (request, reply) => {
      const admins = await AdminUser.findActiveAdmins();

      return reply.send({
        success: true,
        data: admins.map((admin) => ({
          id: admin._id.toString(),
          email: admin.email,
          name: admin.name,
          role: admin.role,
          status: admin.status,
          lastLoginAt: admin.lastLoginAt?.toISOString(),
          createdAt: admin.createdAt.toISOString(),
        })),
      });
    }
  );

  /**
   * POST /admin/admins
   * Create new admin (super admin only)
   */
  fastify.post(
    '/admins',
    {
      schema: {
        tags: ['Admin Management'],
        summary: 'Create admin',
      },
      preHandler: [adminAuth, superAdminOnly, validateBody(createAdminSchema)],
    },
    async (request, reply) => {
      const dto = request.body as any;

      const admin = await AdminUser.createAdmin(dto);

      return reply.status(201).send({
        success: true,
        data: {
          id: admin._id.toString(),
          email: admin.email,
          name: admin.name,
          role: admin.role,
        },
      });
    }
  );
};
