// backend/src/app.ts

/**
 * Fastify Application Builder
 * Main application setup and configuration
 */

import Fastify, { FastifyInstance } from 'fastify';
import helmet from '@fastify/helmet';
import { env, isProd } from './config/env.js';
import { APP } from './config/constants.js';

// Plugins
import { databasePlugin } from './plugins/database.js';
import { redisPlugin } from './plugins/redis.js';
import { jwtPlugin } from './plugins/jwt.js';
import { corsPlugin } from './plugins/cors.js';
import { rateLimitPlugin } from './plugins/rate-limit.js';
import { errorHandlerPlugin } from './plugins/error-handler.js';
import { swaggerPlugin } from './plugins/swagger.js';
import { multipartPlugin } from './plugins/multipart.js';
import { socketPlugin } from './plugins/socket.js';

// Event handlers
import { initEventHandlers } from './shared/events/handlers/index.js';

// Jobs
import { initQueues } from './jobs/queues.js';

// ==================== APP BUILDER ====================

export async function buildApp(): Promise<FastifyInstance> {
  // Create Fastify instance
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      transport: isProd
        ? undefined
        : {
            target: 'pino-pretty',
            options: {
              colorize: true,
              translateTime: 'HH:MM:ss Z',
              ignore: 'pid,hostname',
            },
          },
    },
    trustProxy: true,
    requestIdHeader: 'x-request-id',
    requestIdLogLabel: 'requestId',
    disableRequestLogging: false,
    bodyLimit: 10 * 1024 * 1024, // 10MB
  });

  // ==================== GLOBAL PLUGINS ====================

  // Error handler (must be first)
  await app.register(errorHandlerPlugin);

  // Security headers
  await app.register(helmet, {
    contentSecurityPolicy: isProd ? undefined : false,
    crossOriginEmbedderPolicy: false,
  });

  // CORS
  await app.register(corsPlugin);

  // Database connections
  await app.register(databasePlugin);
  await app.register(redisPlugin);

  // Initialize job queues after Redis is ready
  initQueues(env.REDIS_URL);

  // Rate limiting (depends on Redis)
  await app.register(rateLimitPlugin);

  // JWT authentication (depends on Redis)
  await app.register(jwtPlugin);

  // File uploads
  await app.register(multipartPlugin);

  // Socket.IO (depends on Redis and JWT)
  if (env.ENABLE_SOCKET) {
    await app.register(socketPlugin);
  }

  // API documentation (non-prod only)
  if (env.ENABLE_SWAGGER && !isProd) {
    await app.register(swaggerPlugin);
  }

  // ==================== EVENT HANDLERS ====================

  initEventHandlers(app);

  // ==================== GLOBAL HOOKS ====================

  // Add response time header
  app.addHook('onResponse', (_request, reply, done) => {
    const responseTime = reply.elapsedTime;
    reply.header('X-Response-Time', `${responseTime.toFixed(2)}ms`);
    done();
  });

  // ==================== HEALTH CHECKS ====================

  app.get('/health', {
    schema: {
      tags: ['Health'],
      summary: 'Basic health check',
      response: {
        200: {
          type: 'object',
          properties: {
            status: { type: 'string' },
            timestamp: { type: 'string' },
            version: { type: 'string' },
          },
        },
      },
    },
  }, async () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: APP.VERSION,
  }));

  app.get('/health/ready', {
    schema: {
      tags: ['Health'],
      summary: 'Readiness check (dependencies)',
      response: {
        200: {
          type: 'object',
          properties: {
            status: { type: 'string' },
            mongo: { type: 'boolean' },
            redis: { type: 'boolean' },
          },
        },
      },
    },
  }, async (_request, reply) => {
    const mongoOk = app.mongoose.connection.readyState === 1;
    const redisOk = app.redis.status === 'ready';

    if (!mongoOk || !redisOk) {
      return reply.code(503).send({
        status: 'not ready',
        mongo: mongoOk,
        redis: redisOk,
      });
    }

    return {
      status: 'ready',
      mongo: mongoOk,
      redis: redisOk,
    };
  });

  app.get('/health/live', {
    schema: {
      tags: ['Health'],
      summary: 'Liveness check',
      response: {
        200: {
          type: 'object',
          properties: {
            status: { type: 'string' },
            uptime: { type: 'number' },
            memory: { type: 'object' },
          },
        },
      },
    },
  }, async () => ({
    status: 'alive',
    uptime: process.uptime(),
    memory: process.memoryUsage(),
  }));

  // ==================== API ROUTES ====================

  await app.register(
    async (api) => {
      // Import modules
      const { authModule } = await import('./modules/auth/index.js');
      const { usersModule } = await import('./modules/users/index.js');
      const { socialModule } = await import('./modules/social/index.js');
      const { messagingModule } = await import('./modules/messaging/index.js');
      const { notificationsModule } = await import('./modules/notifications/index.js');
      const { mediaModule } = await import('./modules/media/index.js');
      const { adminModule } = await import('./modules/admin/index.js');
      const { listingsModule } = await import('./modules/listings/index.js');
      const { datingModule } = await import('./modules/dating/index.js');

      // ==================== CORE MODULES (MVP) ====================

      // Authentication - /v1/auth
      await api.register(authModule, { prefix: '/auth' });

      // Users - /v1/users
      await api.register(usersModule, { prefix: '/users' });

      // Social - /v1/posts, /v1/feed, /v1/comments, etc. (has internal prefixes)
      await api.register(socialModule);

      // Messaging - /v1/conversations (has internal prefixes)
      await api.register(messagingModule, { prefix: '/conversations' });

      // Notifications - /v1/notifications
      await api.register(notificationsModule, { prefix: '/notifications' });

      // Media - /v1/media
      await api.register(mediaModule, { prefix: '/media' });

      // Admin - /v1/admin
      await api.register(adminModule, { prefix: '/admin' });

      // ==================== FUTURE MODULES ====================

      // Listings (Faz 2) - /v1/listings
      // Enable in non-production or when ENABLE_LISTINGS=true
      if (!isProd || env.ENABLE_LISTINGS) {
        await api.register(listingsModule, { prefix: '/listings' });
      }

      // Dating (Faz 3) - /v1/dating
      // Enable in non-production or when ENABLE_DATING=true
      if (!isProd || env.ENABLE_DATING) {
        await api.register(datingModule, { prefix: '/dating' });
      }

      // ==================== API INFO ====================

      // API info endpoint
      api.get('/', async () => ({
        success: true,
        data: {
          name: APP.NAME,
          version: APP.VERSION,
          description: APP.DESCRIPTION,
          endpoints: {
            auth: '/auth',
            users: '/users',
            social: {
              posts: '/posts',
              feed: '/feed',
              comments: '/comments',
              interactions: '/interactions',
              bookmarks: '/bookmarks',
              trending: '/trending',
            },
            messaging: '/conversations',
            notifications: '/notifications',
            media: '/media',
            admin: '/admin',
            ...(env.NODE_ENV !== 'production' || env.ENABLE_LISTINGS
              ? { listings: '/listings' }
              : {}),
            ...(env.NODE_ENV !== 'production' || env.ENABLE_DATING
              ? { dating: '/dating' }
              : {}),
          },
        },
      }));
    },
    { prefix: `/${env.API_VERSION}` }
  );

  // ==================== ROOT REDIRECT ====================

  app.get('/', async (_request, reply) => {
    return reply.redirect(`/${env.API_VERSION}`);
  });

  return app;
}

// ==================== TYPE AUGMENTATION ====================

declare module 'fastify' {
  interface FastifyInstance {
    mongoose: typeof import('mongoose');
  }
}
