// backend/src/modules/admin/admin.middleware.ts

/**
 * Admin Middleware
 * Authentication and authorization middleware for admin routes
 */

import { FastifyRequest, FastifyReply } from 'fastify';
import jwt from 'jsonwebtoken';
import { AdminUser, AdminUserDocument } from './admin-users.model.js';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import { env } from '../../config/env.js';
import { AdminPermission } from './admin.types.js';

// ==================== TYPES ====================

interface AdminJwtPayload {
  adminId: string;
  email: string;
  role: string;
  type: 'admin_access';
}

declare module 'fastify' {
  interface FastifyRequest {
    admin?: AdminUserDocument;
    adminId?: string;
  }
}

// ==================== JWT CONFIG ====================

const ADMIN_JWT_SECRET = env.ADMIN_JWT_SECRET || env.JWT_SECRET;
const ADMIN_JWT_EXPIRES_IN = '8h';

// ==================== TOKEN HELPERS ====================

/**
 * Generate admin access token
 */
export function generateAdminToken(admin: AdminUserDocument): string {
  const payload: AdminJwtPayload = {
    adminId: admin._id.toString(),
    email: admin.email,
    role: admin.role,
    type: 'admin_access',
  };

  return jwt.sign(payload, ADMIN_JWT_SECRET, {
    expiresIn: ADMIN_JWT_EXPIRES_IN,
  });
}

/**
 * Verify admin token
 */
export function verifyAdminToken(token: string): AdminJwtPayload {
  try {
    const payload = jwt.verify(token, ADMIN_JWT_SECRET) as AdminJwtPayload;

    if (payload.type !== 'admin_access') {
      throw new Error('Invalid token type');
    }

    return payload;
  } catch (error) {
    throw AppError.unauthorized('Invalid or expired token', ERROR_CODES.INVALID_TOKEN);
  }
}

// ==================== AUTHENTICATION MIDDLEWARE ====================

/**
 * Admin authentication middleware
 * Verifies JWT token and attaches admin to request
 */
export async function adminAuth(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  try {
    // Get token from header
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw AppError.unauthorized('No token provided', ERROR_CODES.NO_TOKEN);
    }

    const token = authHeader.substring(7);

    // Verify token
    const payload = verifyAdminToken(token);

    // Get admin from database
    const admin = await AdminUser.findById(payload.adminId);

    if (!admin) {
      throw AppError.unauthorized('Admin not found', ERROR_CODES.ADMIN_NOT_FOUND);
    }

    if (admin.status !== 'active') {
      throw AppError.forbidden('Admin account is suspended', ERROR_CODES.ADMIN_SUSPENDED);
    }

    // Attach admin to request
    request.admin = admin;
    request.adminId = admin._id.toString();
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw AppError.unauthorized('Authentication failed', ERROR_CODES.AUTH_FAILED);
  }
}

// ==================== AUTHORIZATION MIDDLEWARE ====================

/**
 * Check if admin has required permission
 */
export function requirePermission(permission: AdminPermission) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (!request.admin) {
      throw AppError.unauthorized('Not authenticated', ERROR_CODES.NOT_AUTHENTICATED);
    }

    if (!request.admin.hasPermission(permission)) {
      throw AppError.forbidden(
        `Permission denied: ${permission}`,
        ERROR_CODES.PERMISSION_DENIED
      );
    }
  };
}

/**
 * Check if admin has any of the required permissions
 */
export function requireAnyPermission(permissions: AdminPermission[]) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (!request.admin) {
      throw AppError.unauthorized('Not authenticated', ERROR_CODES.NOT_AUTHENTICATED);
    }

    if (!request.admin.hasAnyPermission(permissions)) {
      throw AppError.forbidden('Permission denied', ERROR_CODES.PERMISSION_DENIED);
    }
  };
}

/**
 * Check if admin has all of the required permissions
 */
export function requireAllPermissions(permissions: AdminPermission[]) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (!request.admin) {
      throw AppError.unauthorized('Not authenticated', ERROR_CODES.NOT_AUTHENTICATED);
    }

    if (!request.admin.hasAllPermissions(permissions)) {
      throw AppError.forbidden('Permission denied', ERROR_CODES.PERMISSION_DENIED);
    }
  };
}

/**
 * Check if admin has required role
 */
export function requireRole(roles: string | string[]) {
  const allowedRoles = Array.isArray(roles) ? roles : [roles];

  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (!request.admin) {
      throw AppError.unauthorized('Not authenticated', ERROR_CODES.NOT_AUTHENTICATED);
    }

    if (!allowedRoles.includes(request.admin.role)) {
      throw AppError.forbidden('Role not authorized', ERROR_CODES.ROLE_NOT_AUTHORIZED);
    }
  };
}

/**
 * Super admin only middleware
 */
export async function superAdminOnly(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  if (!request.admin) {
    throw AppError.unauthorized('Not authenticated', ERROR_CODES.NOT_AUTHENTICATED);
  }

  if (request.admin.role !== 'super_admin') {
    throw AppError.forbidden('Super admin access required', ERROR_CODES.SUPER_ADMIN_REQUIRED);
  }
}

// ==================== RATE LIMITING ====================

// Admin login attempts tracking
const loginAttempts = new Map<string, { count: number; lastAttempt: number }>();

const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCKOUT_DURATION = 15 * 60 * 1000; // 15 minutes

/**
 * Rate limit admin login attempts
 */
export async function rateLimitAdminLogin(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const ip = request.ip;
  const now = Date.now();

  const attempts = loginAttempts.get(ip);

  if (attempts) {
    // Check if lockout period has passed
    if (now - attempts.lastAttempt > LOGIN_LOCKOUT_DURATION) {
      loginAttempts.delete(ip);
    } else if (attempts.count >= MAX_LOGIN_ATTEMPTS) {
      const remainingTime = Math.ceil(
        (LOGIN_LOCKOUT_DURATION - (now - attempts.lastAttempt)) / 1000 / 60
      );
      throw AppError.tooManyRequests(
        `Too many login attempts. Try again in ${remainingTime} minutes`,
        ERROR_CODES.TOO_MANY_LOGIN_ATTEMPTS
      );
    }
  }
}

/**
 * Record failed login attempt
 */
export function recordFailedLogin(ip: string): void {
  const now = Date.now();
  const attempts = loginAttempts.get(ip);

  if (attempts) {
    attempts.count++;
    attempts.lastAttempt = now;
  } else {
    loginAttempts.set(ip, { count: 1, lastAttempt: now });
  }
}

/**
 * Clear login attempts on successful login
 */
export function clearLoginAttempts(ip: string): void {
  loginAttempts.delete(ip);
}

// ==================== LOGGING HELPER ====================

/**
 * Get client info for logging
 */
export function getClientInfo(request: FastifyRequest): {
  ip: string;
  userAgent: string;
} {
  return {
    ip: request.ip,
    userAgent: request.headers['user-agent'] || 'Unknown',
  };
}
