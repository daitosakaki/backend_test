// backend/src/plugins/cors.ts

/**
 * CORS Plugin
 * Cross-Origin Resource Sharing configuration
 */

import fp from 'fastify-plugin';
import cors from '@fastify/cors';
import { FastifyInstance } from 'fastify';
import { env, isProd } from '../config/env.js';

// ==================== PLUGIN ====================

async function corsPlugin(fastify: FastifyInstance): Promise<void> {
  // Parse allowed origins from env
  const allowedOrigins = env.CORS_ORIGINS.split(',').map((origin) =>
    origin.trim()
  );

  await fastify.register(cors, {
    // Origin configuration
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile apps, Postman, etc.)
      if (!origin) {
        callback(null, true);
        return;
      }

      // Allow all in development
      if (!isProd && env.CORS_ORIGINS === '*') {
        callback(null, true);
        return;
      }

      // Check against allowed origins
      if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      // Check for pattern matching (e.g., *.example.com)
      const isAllowed = allowedOrigins.some((allowed) => {
        if (allowed.startsWith('*.')) {
          const domain = allowed.slice(2);
          return origin.endsWith(domain);
        }
        return false;
      });

      if (isAllowed) {
        callback(null, true);
        return;
      }

      // Reject
      callback(new Error('Not allowed by CORS'), false);
    },

    // Allowed methods
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

    // Allowed headers
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Request-Id',
      'X-Device-Id',
      'X-Platform',
      'X-App-Version',
      'Accept-Language',
    ],

    // Exposed headers (accessible to frontend)
    exposedHeaders: [
      'X-Request-Id',
      'X-Response-Time',
      'X-Rate-Limit-Limit',
      'X-Rate-Limit-Remaining',
      'X-Rate-Limit-Reset',
    ],

    // Allow credentials (cookies, auth headers)
    credentials: true,

    // Preflight cache duration (24 hours)
    maxAge: 86400,

    // Return 204 for OPTIONS
    optionsSuccessStatus: 204,

    // Strictly check origin
    strictPreflight: true,
  });

  fastify.log.info('CORS plugin registered');
}

export const corsPluginExport = fp(corsPlugin, {
  name: 'cors',
});

// Re-export with consistent naming
export { corsPluginExport as corsPlugin };
