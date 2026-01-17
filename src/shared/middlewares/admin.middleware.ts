// backend/src/shared/middlewares/admin.middleware.ts

/**
 * Admin Middleware
 * Role-based access control for admin routes
 */

import { FastifyRequest, FastifyReply, FastifyInstance } from 'fastify';
import { AppError } from '../errors/app-error.js';
import { ERROR_CODES } from '../errors/error-codes.js';
import { UserRole } from '../types/common.js';

// ==================== TYPES ====================

export interface AdminUser {
  userId: string;
  role: UserRole;
}

// ==================== ROLE HIERARCHY ====================

const ROLE_HIERARCHY: Record<UserRole, number> = {
  user: 0,
  admin: 1,
  superadmin: 2,
};

/**
 * Check if a role has at least the required permission level
 */
export function hasRole(userRole: UserRole, requiredRole: UserRole): boolean {
  return ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[requiredRole];
}

// ==================== MIDDLEWARE FACTORY ====================

/**
 * Create admin middleware
 */
export function createAdminMiddleware(fastify: FastifyInstance) {
  /**
   * Require admin role
   */
  async function requireAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    // First, ensure user is authenticated
    if (!request.user?.userId) {
      throw AppError.unauthorized('Authentication required', ERROR_CODES.UNAUTHORIZED);
    }

    // Check admin status from cache or database
    const cacheKey = `admin:${request.user.userId}`;
    let adminData = await fastify.redis.get(cacheKey);

    if (!adminData) {
      // Fetch from database
      // const user = await User.findById(request.user.userId).select('role');
      // For now, we'll assume role is in JWT or needs to be fetched
      // This is a placeholder - implement based on your user model
      
      // Cache the result
      // await fastify.redis.setex(cacheKey, 300, JSON.stringify({ role: user.role }));
    }

    // Parse cached data
    const admin = adminData ? JSON.parse(adminData) : null;
    
    // For now, check if user has admin claim (this should come from JWT or DB)
    const userRole: UserRole = (request.user as any).role || 'user';

    if (!hasRole(userRole, 'admin')) {
      throw AppError.forbidden('Admin access required', ERROR_CODES.ADMIN_ACCESS_DENIED);
    }
  }

  /**
   * Require superadmin role
   */
  async function requireSuperAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    if (!request.user?.userId) {
      throw AppError.unauthorized('Authentication required', ERROR_CODES.UNAUTHORIZED);
    }

    const userRole: UserRole = (request.user as any).role || 'user';

    if (!hasRole(userRole, 'superadmin')) {
      throw AppError.forbidden('Superadmin access required', ERROR_CODES.INSUFFICIENT_PERMISSIONS);
    }
  }

  /**
   * Create a middleware that requires a specific role
   */
  function requireRole(requiredRole: UserRole) {
    return async function (request: FastifyRequest, reply: FastifyReply): Promise<void> {
      if (!request.user?.userId) {
        throw AppError.unauthorized('Authentication required', ERROR_CODES.UNAUTHORIZED);
      }

      const userRole: UserRole = (request.user as any).role || 'user';

      if (!hasRole(userRole, requiredRole)) {
        throw AppError.forbidden(
          `${requiredRole} access required`,
          ERROR_CODES.INSUFFICIENT_PERMISSIONS
        );
      }
    };
  }

  return {
    requireAdmin,
    requireSuperAdmin,
    requireRole,
    hasRole,
  };
}

// ==================== DECORATOR REGISTRATION ====================

/**
 * Register admin middleware decorators on Fastify instance
 */
export async function registerAdminMiddleware(fastify: FastifyInstance): Promise<void> {
  const { requireAdmin, requireSuperAdmin, requireRole } = createAdminMiddleware(fastify);

  fastify.decorate('requireAdmin', requireAdmin);
  fastify.decorate('requireSuperAdmin', requireSuperAdmin);
  fastify.decorate('requireRole', requireRole);

  fastify.log.info('Admin middleware registered');
}

// ==================== TYPE AUGMENTATION ====================

declare module 'fastify' {
  interface FastifyInstance {
    requireAdmin: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireSuperAdmin: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireRole: (role: UserRole) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}
