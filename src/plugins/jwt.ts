// backend/src/plugins/jwt.ts

/**
 * JWT Authentication Plugin
 * Token verification and authentication decorators
 */

import fp from 'fastify-plugin';
import fastifyJwt from '@fastify/jwt';
import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { env } from '../config/env.js';
import { AppError } from '../shared/errors/app-error.js';
import { ERROR_CODES } from '../shared/errors/error-codes.js';

// ==================== TYPES ====================

export interface JwtPayload {
  userId: string;
  deviceId?: string;
  type: 'access' | 'refresh';
  iat?: number;
  exp?: number;
}

// ==================== PLUGIN ====================

async function jwt(fastify: FastifyInstance): Promise<void> {
  // Register @fastify/jwt
  await fastify.register(fastifyJwt, {
    secret: env.JWT_SECRET,
    sign: {
      algorithm: 'HS256',
    },
    verify: {
      algorithms: ['HS256'],
    },
  });

  // Authenticate decorator - verifies access token
  fastify.decorate(
    'authenticate',
    async function (request: FastifyRequest, _reply: FastifyReply): Promise<void> {
      try {
        // Verify JWT
        await request.jwtVerify();

        const payload = request.user as JwtPayload;

        // Check token type
        if (payload.type !== 'access') {
          throw AppError.unauthorized('Invalid token type', ERROR_CODES.TOKEN_INVALID);
        }

        // Check blacklist (for logout all devices)
        const blacklisted = await fastify.redis.get(
          `blacklist:user:${payload.userId}`
        );
        if (blacklisted) {
          throw AppError.unauthorized('Token has been revoked', ERROR_CODES.TOKEN_REVOKED);
        }

        // Check individual token blacklist
        const tokenBlacklisted = await fastify.redis.get(
          `blacklist:token:${request.headers.authorization?.split(' ')[1]}`
        );
        if (tokenBlacklisted) {
          throw AppError.unauthorized('Token has been revoked', ERROR_CODES.TOKEN_REVOKED);
        }
      } catch (error) {
        if (error instanceof AppError) {
          throw error;
        }

        // Handle JWT-specific errors
        const err = error as Error;
        if (err.message.includes('expired')) {
          throw AppError.unauthorized('Token has expired', ERROR_CODES.TOKEN_EXPIRED);
        }
        if (err.message.includes('invalid') || err.message.includes('malformed')) {
          throw AppError.unauthorized('Invalid token', ERROR_CODES.TOKEN_INVALID);
        }

        throw AppError.unauthorized('Authentication required', ERROR_CODES.UNAUTHORIZED);
      }
    }
  );

  // Optional authenticate - doesn't throw if no token
  fastify.decorate(
    'authenticateOptional',
    async function (request: FastifyRequest, _reply: FastifyReply): Promise<void> {
      try {
        const auth = request.headers.authorization;
        if (!auth || !auth.startsWith('Bearer ')) {
          return;
        }

        await request.jwtVerify();

        const payload = request.user as JwtPayload | undefined;
        if (!payload || payload.type !== 'access') {
          (request as any).user = undefined;
          return;
        }

        // Check blacklist
        const blacklisted = await fastify.redis.get(
          `blacklist:user:${payload.userId}`
        );
        if (blacklisted) {
          (request as any).user = undefined;
        }
      } catch {
        // Silently fail - user will be undefined
        (request as any).user = undefined;
      }
    }
  );

  // Admin authenticate decorator
  fastify.decorate(
    'authenticateAdmin',
    async function (request: FastifyRequest, reply: FastifyReply): Promise<void> {
      // First, verify JWT
      await fastify.authenticate(request, reply);

      // Then check admin status
      // This would query the database or cache for user role
      // For now, we'll check a claim in the token or query DB

      const payload = request.user as JwtPayload;

      // Check if user is admin (you'd implement this based on your User model)
      // const user = await User.findById(payload.userId).select('role');
      // if (!user || !['admin', 'super_admin'].includes(user.role)) {
      //   throw AppError.forbidden('Admin access required', ERROR_CODES.FORBIDDEN);
      // }

      // Placeholder - you can check Redis cache for admin status
      const adminStatus = await fastify.redis.get(`admin:${payload.userId}`);
      if (!adminStatus) {
        // Query database and cache result
        // For now, throw error
        throw AppError.forbidden('Admin access required', ERROR_CODES.FORBIDDEN);
      }
    }
  );
}

export const jwtPlugin = fp(jwt, {
  name: 'jwt',
  dependencies: ['redis'],
});

// ==================== TYPE AUGMENTATION ====================

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    authenticateOptional: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    authenticateAdmin: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: JwtPayload;
    user: JwtPayload | undefined;
  }
}
