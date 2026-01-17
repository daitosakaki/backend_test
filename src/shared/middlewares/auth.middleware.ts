// backend/src/shared/middlewares/auth.middleware.ts

/**
 * Authentication Middleware
 * JWT verification and user authentication
 */

import { FastifyRequest, FastifyReply, FastifyInstance } from 'fastify';
import { AppError } from '../errors/app-error.js';
import { ERROR_CODES } from '../errors/error-codes.js';
import type { JwtPayload } from '../types/fastify.d.ts';

// ==================== TYPES ====================

export type AuthenticatedUser = JwtPayload;

// ==================== MIDDLEWARE FACTORY ====================

/**
 * Create authentication middleware
 */
export function createAuthMiddleware(fastify: FastifyInstance) {
  /**
   * Authenticate middleware - requires valid JWT
   */
  async function authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      // Verify JWT token
      await request.jwtVerify();

      // Check if token is blacklisted (e.g., after logout all devices)
      const blacklistKey = `blacklist:user:${request.user.userId}`;
      const isBlacklisted = await fastify.redis.get(blacklistKey);

      if (isBlacklisted) {
        throw AppError.unauthorized('Token has been revoked', ERROR_CODES.TOKEN_REVOKED);
      }

      // Check token type (only access tokens allowed for API requests)
      if (request.user.type === 'refresh') {
        throw AppError.unauthorized('Invalid token type', ERROR_CODES.TOKEN_INVALID);
      }
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }

      // JWT verification failed
      const message = (error as Error).message || 'Invalid or expired token';
      throw AppError.unauthorized(message, ERROR_CODES.TOKEN_INVALID);
    }
  }

  /**
   * Optional authentication middleware
   * Attaches user if token is present, but doesn't require it
   */
  async function optionalAuthenticate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const authHeader = request.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return; // No token, continue without user
      }

      await request.jwtVerify();

      // Check blacklist
      const blacklistKey = `blacklist:user:${request.user.userId}`;
      const isBlacklisted = await fastify.redis.get(blacklistKey);

      if (isBlacklisted) {
        // Token revoked, but don't throw - just continue without user
        (request as any).user = undefined;
        return;
      }
    } catch {
      // Invalid token, continue without user
      (request as any).user = undefined;
    }
  }

  return {
    authenticate,
    optionalAuthenticate,
  };
}

// ==================== DECORATOR REGISTRATION ====================

/**
 * Register authentication decorators on Fastify instance
 */
export async function registerAuthMiddleware(fastify: FastifyInstance): Promise<void> {
  const { authenticate, optionalAuthenticate } = createAuthMiddleware(fastify);

  // Decorate fastify instance
  fastify.decorate('authenticate', authenticate);
  fastify.decorate('optionalAuthenticate', optionalAuthenticate);
  fastify.decorate('optionalAuth', optionalAuthenticate);

  fastify.log.info('Auth middleware registered');
}
