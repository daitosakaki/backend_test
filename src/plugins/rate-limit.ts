// backend/src/plugins/rate-limit.ts

/**
 * Rate Limiting Plugin
 * Request throttling with Redis store
 */

import fp from 'fastify-plugin';
import rateLimit from '@fastify/rate-limit';
import { FastifyInstance, FastifyRequest } from 'fastify';
import { env } from '../config/env.js';
import { RATE_LIMITS } from '../config/constants.js';

// ==================== TYPES ====================

interface RateLimitConfig {
  max: number;
  window: string;
}

// ==================== PLUGIN ====================

async function rateLimitPlugin(fastify: FastifyInstance): Promise<void> {
  await fastify.register(rateLimit, {
    global: true,
    max: env.RATE_LIMIT_MAX,
    timeWindow: env.RATE_LIMIT_WINDOW_MS,

    // Use Redis for distributed rate limiting
    redis: fastify.redis,

    // Key generator - use user ID if authenticated, otherwise IP
    keyGenerator: (request: FastifyRequest) => {
      const userId = (request.user as { userId?: string })?.userId;
      if (userId) {
        return `rate:user:${userId}`;
      }
      return `rate:ip:${request.ip}`;
    },

    // Error response builder
    errorResponseBuilder: (request, context) => {
      return {
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: `Too many requests. Please try again in ${Math.ceil(context.ttl / 1000)} seconds.`,
          details: {
            limit: context.max,
            remaining: 0,
            resetIn: Math.ceil(context.ttl / 1000),
          },
        },
      };
    },

    // Add rate limit headers
    addHeaders: {
      'x-ratelimit-limit': true,
      'x-ratelimit-remaining': true,
      'x-ratelimit-reset': true,
      'retry-after': true,
    },

    // Add rate limit headers on exceeded
    addHeadersOnExceeding: {
      'x-ratelimit-limit': true,
      'x-ratelimit-remaining': true,
      'x-ratelimit-reset': true,
    },
  });

  fastify.log.info('Rate limit plugin registered');
}

export const rateLimitPluginExport = fp(rateLimitPlugin, {
  name: 'rate-limit',
  dependencies: ['redis'],
});

// Re-export with consistent naming
export { rateLimitPluginExport as rateLimitPlugin };

// ==================== ROUTE-SPECIFIC LIMITS ====================

/**
 * Get rate limit config for specific routes
 * Use in route options: { config: { rateLimit: getRateLimitConfig('LOGIN') } }
 */
export function getRateLimitConfig(
  type: keyof typeof RATE_LIMITS
): { max: number; timeWindow: number } {
  const config = RATE_LIMITS[type];
  return {
    max: config.max,
    timeWindow: config.window,
  };
}

/**
 * Create custom rate limit for a route
 */
export function createRateLimit(max: number, window: string) {
  return {
    config: {
      rateLimit: {
        max,
        timeWindow: window,
      },
    },
  };
}
