// backend/src/plugins/redis.ts

/**
 * Redis Plugin
 * ioredis connection with retry logic
 */

import fp from 'fastify-plugin';
import { Redis } from 'ioredis';
import { FastifyInstance } from 'fastify';
import { env } from '../config/env.js';

// ==================== PLUGIN ====================

async function redis(fastify: FastifyInstance): Promise<void> {
  const redisClient = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: 3,
    retryStrategy(times: number) {
      const delay = Math.min(times * 100, 3000);
      fastify.log.warn(`Redis retry attempt ${times}, waiting ${delay}ms`);
      return delay;
    },
    reconnectOnError(err: Error) {
      const targetErrors = ['READONLY', 'ECONNRESET', 'ETIMEDOUT'];
      if (targetErrors.some((e) => err.message.includes(e))) {
        return true;
      }
      return false;
    },
    lazyConnect: false,
    enableReadyCheck: true,
    connectTimeout: 10000,
  });

  // Connection event handlers
  redisClient.on('connect', () => {
    fastify.log.info('Redis connecting...');
  });

  redisClient.on('ready', () => {
    fastify.log.info('✅ Redis connected and ready');
  });

  redisClient.on('error', (error: Error) => {
    fastify.log.error({ error }, 'Redis error');
  });

  redisClient.on('close', () => {
    fastify.log.warn('Redis connection closed');
  });

  redisClient.on('reconnecting', (delay: number) => {
    fastify.log.info(`Redis reconnecting in ${delay}ms`);
  });

  // Wait for connection
  await new Promise<void>((resolve, reject) => {
    if (redisClient.status === 'ready') {
      resolve();
      return;
    }

    const timeout = setTimeout(() => {
      reject(new Error('Redis connection timeout'));
    }, 10000);

    redisClient.once('ready', () => {
      clearTimeout(timeout);
      resolve();
    });

    redisClient.once('error', (error: Error) => {
      clearTimeout(timeout);
      reject(error);
    });
  });

  // Decorate fastify instance
  fastify.decorate('redis', redisClient);

  // Cleanup on close
  fastify.addHook('onClose', async () => {
    await redisClient.quit();
    fastify.log.info('Redis connection closed');
  });
}

export const redisPlugin = fp(redis, {
  name: 'redis',
});

// ==================== TYPE AUGMENTATION ====================

declare module 'fastify' {
  interface FastifyInstance {
    redis: Redis;
  }
}
