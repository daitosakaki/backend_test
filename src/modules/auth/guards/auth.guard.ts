// backend/src/modules/auth/guards/auth.guard.ts

/**
 * Auth Guards
 * Fastify hooks for protecting routes with authentication
 */

import { FastifyRequest, FastifyReply, HookHandlerDoneFunction } from 'fastify';
import { AppError } from '../../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../../shared/errors/error-codes.js';

// ==================== AUTH GUARD ====================

/**
 * Require authentication for a route
 * Use as onRequest hook
 *
 * @example
 * fastify.get('/protected', { onRequest: [authGuard] }, handler)
 */
export async function authGuard(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  try {
    // Verify JWT token
    await request.jwtVerify();

    // Check token type
    if (request.user.type !== 'access') {
      throw AppError.unauthorized('Invalid token type', ERROR_CODES.TOKEN_INVALID);
    }

    // Check blacklist (for logout all functionality)
    const blacklistKey = `blacklist:user:${request.user.userId}`;
    const isBlacklisted = await request.server.redis.get(blacklistKey);

    if (isBlacklisted) {
      throw AppError.unauthorized('Token has been revoked', ERROR_CODES.TOKEN_REVOKED);
    }
  } catch (error) {
    // Handle JWT verification errors
    if (error instanceof AppError) {
      throw error;
    }

    const message = error instanceof Error ? error.message : 'Unknown error';

    if (message.includes('expired')) {
      throw AppError.unauthorized('Token has expired', ERROR_CODES.TOKEN_EXPIRED);
    }

    if (message.includes('malformed') || message.includes('invalid')) {
      throw AppError.unauthorized('Invalid token', ERROR_CODES.TOKEN_INVALID);
    }

    throw AppError.unauthorized('Authentication required', ERROR_CODES.UNAUTHORIZED);
  }
}

// ==================== OPTIONAL AUTH GUARD ====================

/**
 * Optional authentication - doesn't fail if no token
 * Useful for routes that work differently for authenticated users
 * Use as onRequest hook
 *
 * @example
 * fastify.get('/posts', { onRequest: [optionalAuthGuard] }, handler)
 */
export async function optionalAuthGuard(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  try {
    // Check if authorization header exists
    const authHeader = request.headers.authorization;

    if (!authHeader) {
      // No token - continue without authentication
      return;
    }

    // Verify JWT token
    await request.jwtVerify();

    // Check token type
    if (request.user.type !== 'access') {
      // Invalid token type - treat as unauthenticated
      request.user = undefined as any;
      return;
    }

    // Check blacklist
    const blacklistKey = `blacklist:user:${request.user.userId}`;
    const isBlacklisted = await request.server.redis.get(blacklistKey);

    if (isBlacklisted) {
      // Token is revoked - treat as unauthenticated
      request.user = undefined as any;
    }
  } catch {
    // Token invalid - continue without authentication
    request.user = undefined as any;
  }
}

// ==================== ADMIN GUARD ====================

/**
 * Require admin role
 * Must be used after authGuard
 *
 * @example
 * fastify.get('/admin/users', { onRequest: [authGuard, adminGuard] }, handler)
 */
export async function adminGuard(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  // User must be authenticated first
  if (!request.user?.userId) {
    throw AppError.unauthorized('Authentication required', ERROR_CODES.UNAUTHORIZED);
  }

  // Get user from database to check role
  const User = request.server.mongoose.model('User');
  const user = await User.findById(request.user.userId).select('role status');

  if (!user) {
    throw AppError.unauthorized('User not found', ERROR_CODES.USER_NOT_FOUND);
  }

  // Check user status
  if (user.status !== 'active') {
    throw AppError.forbidden('Account is not active', ERROR_CODES.ACCOUNT_INACTIVE);
  }

  // Check admin role
  if (user.role !== 'admin' && user.role !== 'superadmin') {
    throw AppError.forbidden('Admin access required', ERROR_CODES.FORBIDDEN);
  }
}

// ==================== VERIFIED EMAIL GUARD ====================

/**
 * Require verified email
 * Must be used after authGuard
 *
 * @example
 * fastify.post('/posts', { onRequest: [authGuard, verifiedEmailGuard] }, handler)
 */
export async function verifiedEmailGuard(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  // User must be authenticated first
  if (!request.user?.userId) {
    throw AppError.unauthorized('Authentication required', ERROR_CODES.UNAUTHORIZED);
  }

  // Get user from database to check verification status
  const User = request.server.mongoose.model('User');
  const user = await User.findById(request.user.userId).select('verification.email');

  if (!user) {
    throw AppError.unauthorized('User not found', ERROR_CODES.USER_NOT_FOUND);
  }

  // Check email verification
  if (!user.verification?.email) {
    throw AppError.forbidden('Email verification required', ERROR_CODES.EMAIL_NOT_VERIFIED);
  }
}

// ==================== PREMIUM GUARD ====================

/**
 * Require premium subscription
 * Must be used after authGuard
 *
 * @example
 * fastify.post('/premium-feature', { onRequest: [authGuard, premiumGuard] }, handler)
 */
export async function premiumGuard(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  // User must be authenticated first
  if (!request.user?.userId) {
    throw AppError.unauthorized('Authentication required', ERROR_CODES.UNAUTHORIZED);
  }

  // Get user from database to check subscription
  const User = request.server.mongoose.model('User');
  const user = await User.findById(request.user.userId).select('subscription');

  if (!user) {
    throw AppError.unauthorized('User not found', ERROR_CODES.USER_NOT_FOUND);
  }

  // Check subscription status
  const now = new Date();
  const isPremium =
    user.subscription?.plan &&
    user.subscription.plan !== 'free' &&
    user.subscription.expiresAt &&
    user.subscription.expiresAt > now;

  if (!isPremium) {
    throw AppError.forbidden('Premium subscription required', ERROR_CODES.PREMIUM_REQUIRED);
  }
}

// ==================== RATE LIMIT GUARD ====================

/**
 * Create a custom rate limit guard for specific actions
 *
 * @example
 * const postCreateLimit = createRateLimitGuard('post_create', 30, 60);
 * fastify.post('/posts', { onRequest: [authGuard, postCreateLimit] }, handler)
 */
export function createRateLimitGuard(
  action: string,
  maxRequests: number,
  windowSeconds: number
) {
  return async function rateLimitGuard(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    const userId = request.user?.userId;

    if (!userId) {
      return; // Skip for unauthenticated users (they use IP-based limits)
    }

    const key = `ratelimit:${action}:${userId}`;
    const redis = request.server.redis;

    // Get current count
    const current = await redis.incr(key);

    // Set expiry on first request
    if (current === 1) {
      await redis.expire(key, windowSeconds);
    }

    // Check if over limit
    if (current > maxRequests) {
      const ttl = await redis.ttl(key);
      throw AppError.tooManyRequests(
        `Rate limit exceeded. Try again in ${ttl} seconds.`,
        ERROR_CODES.RATE_LIMITED
      );
    }

    // Add rate limit headers
    reply.header('X-RateLimit-Limit', maxRequests);
    reply.header('X-RateLimit-Remaining', Math.max(0, maxRequests - current));
    reply.header('X-RateLimit-Reset', Math.floor(Date.now() / 1000) + windowSeconds);
  };
}

// ==================== DEVICE ID GUARD ====================

/**
 * Require device ID header
 * Useful for mobile apps that need device tracking
 *
 * @example
 * fastify.post('/auth/login', { onRequest: [deviceIdGuard] }, handler)
 */
export async function deviceIdGuard(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const deviceId = request.headers['x-device-id'];

  if (!deviceId || typeof deviceId !== 'string') {
    throw AppError.badRequest('Device ID header is required', ERROR_CODES.MISSING_DEVICE_ID);
  }

  // Basic UUID validation
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidRegex.test(deviceId)) {
    throw AppError.badRequest('Invalid device ID format', ERROR_CODES.INVALID_DEVICE_ID);
  }
}

// ==================== OWNERSHIP GUARD FACTORY ====================

/**
 * Create a guard that checks resource ownership
 *
 * @example
 * const postOwnerGuard = createOwnershipGuard('Post', 'postId');
 * fastify.delete('/posts/:postId', { onRequest: [authGuard, postOwnerGuard] }, handler)
 */
export function createOwnershipGuard(modelName: string, paramName: string) {
  return async function ownershipGuard(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    const userId = request.user?.userId;
    const resourceId = (request.params as Record<string, string>)[paramName];

    if (!userId) {
      throw AppError.unauthorized('Authentication required', ERROR_CODES.UNAUTHORIZED);
    }

    if (!resourceId) {
      throw AppError.badRequest(`Missing ${paramName}`, ERROR_CODES.VALIDATION_ERROR);
    }

    // Get the model
    const Model = request.server.mongoose.model(modelName);
    const resource = await Model.findById(resourceId).select('author userId owner');

    if (!resource) {
      throw AppError.notFound(`${modelName} not found`, ERROR_CODES.NOT_FOUND);
    }

    // Check ownership (supports different field names)
    const ownerId =
      resource.author?.toString() ||
      resource.userId?.toString() ||
      resource.owner?.toString();

    if (ownerId !== userId) {
      throw AppError.forbidden('You do not have permission to access this resource', ERROR_CODES.FORBIDDEN);
    }
  };
}
