// backend/src/shared/types/fastify.d.ts

/**
 * Fastify Type Augmentations
 * Extends Fastify types with custom decorators and properties
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { Redis } from 'ioredis';
import mongoose from 'mongoose';

// ==================== JWT PAYLOAD ====================

export interface JwtPayload {
  userId: string;
  deviceId?: string;
  type?: 'access' | 'refresh';
  sessionId?: string;
  role?: 'user' | 'admin' | 'superadmin';
  iat?: number;
  exp?: number;
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: JwtPayload;
    user: JwtPayload;
  }
}

// ==================== FASTIFY INSTANCE ====================

declare module 'fastify' {
  interface FastifyInstance {
    // Database connections
    mongoose: typeof mongoose;
    redis: Redis;

    // Authentication middleware
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    optionalAuthenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    optionalAuth: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;

    // Admin middleware
    requireAdmin: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireSuperAdmin: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireRole: (role: 'user' | 'admin' | 'superadmin') => (
      request: FastifyRequest,
      reply: FastifyReply
    ) => Promise<void>;
  }

  interface FastifyRequest {
    user: JwtPayload;
  }
}

// ==================== SOCKET.IO ====================

declare module 'socket.io' {
  interface Socket {
    userId?: string;
    deviceId?: string;
  }
}
