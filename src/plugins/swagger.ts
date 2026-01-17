// backend/src/plugins/swagger.ts

/**
 * Swagger Plugin
 * API documentation with OpenAPI 3.0
 */

import fp from 'fastify-plugin';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { FastifyInstance } from 'fastify';
import { APP } from '../config/constants.js';
import { env } from '../config/env.js';

// ==================== PLUGIN ====================

async function swaggerPlugin(fastify: FastifyInstance): Promise<void> {
  // Register Swagger (OpenAPI spec generator)
  await fastify.register(swagger, {
    openapi: {
      info: {
        title: `${APP.NAME} API`,
        description: APP.DESCRIPTION,
        version: APP.VERSION,
        contact: {
          name: 'API Support',
          email: 'support@superapp.com',
        },
        license: {
          name: 'MIT',
          url: 'https://opensource.org/licenses/MIT',
        },
      },
      servers: [
        {
          url: `http://localhost:${env.PORT}`,
          description: 'Local development server',
        },
        {
          url: 'https://api-staging.superapp.com',
          description: 'Staging server',
        },
        {
          url: 'https://api.superapp.com',
          description: 'Production server',
        },
      ],
      tags: [
        { name: 'Auth', description: 'Authentication endpoints' },
        { name: 'Users', description: 'User management endpoints' },
        { name: 'Posts', description: 'Post management endpoints' },
        { name: 'Feed', description: 'Feed endpoints' },
        { name: 'Comments', description: 'Comment endpoints' },
        { name: 'Interactions', description: 'Like, repost, bookmark endpoints' },
        { name: 'Messaging', description: 'Direct messaging endpoints' },
        { name: 'Notifications', description: 'Notification endpoints' },
        { name: 'Media', description: 'Media upload endpoints' },
        { name: 'Admin', description: 'Admin panel endpoints' },
        { name: 'Health', description: 'Health check endpoints' },
      ],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
            description: 'Enter your JWT access token',
          },
        },
        schemas: {
          // Common response schemas
          SuccessResponse: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              data: { type: 'object' },
            },
          },
          ErrorResponse: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: false },
              error: {
                type: 'object',
                properties: {
                  code: { type: 'string', example: 'NOT_FOUND' },
                  message: { type: 'string', example: 'Resource not found' },
                  details: { type: 'object' },
                },
              },
            },
          },
          PaginationMeta: {
            type: 'object',
            properties: {
              hasMore: { type: 'boolean' },
              nextCursor: { type: 'string', nullable: true },
            },
          },
          // Common entity schemas
          User: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              username: { type: 'string' },
              displayName: { type: 'string' },
              avatar: { type: 'string', nullable: true },
              bio: { type: 'string', nullable: true },
              isVerified: { type: 'boolean' },
              followersCount: { type: 'number' },
              followingCount: { type: 'number' },
              createdAt: { type: 'string', format: 'date-time' },
            },
          },
          Post: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              type: {
                type: 'string',
                enum: ['text', 'image', 'video', 'poll', 'repost', 'quote'],
              },
              content: { type: 'string' },
              author: { $ref: '#/components/schemas/User' },
              media: {
                type: 'array',
                items: { $ref: '#/components/schemas/Media' },
              },
              stats: {
                type: 'object',
                properties: {
                  likesCount: { type: 'number' },
                  commentsCount: { type: 'number' },
                  repostsCount: { type: 'number' },
                },
              },
              createdAt: { type: 'string', format: 'date-time' },
            },
          },
          Media: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              type: { type: 'string', enum: ['image', 'video', 'voice'] },
              url: { type: 'string' },
              thumbnailUrl: { type: 'string', nullable: true },
              width: { type: 'number', nullable: true },
              height: { type: 'number', nullable: true },
              blurhash: { type: 'string', nullable: true },
            },
          },
        },
      },
      security: [{ bearerAuth: [] }],
    },
  });

  // Register Swagger UI
  await fastify.register(swaggerUi, {
    routePrefix: '/docs',
    uiConfig: {
      docExpansion: 'list',
      deepLinking: true,
      persistAuthorization: true,
      displayRequestDuration: true,
      filter: true,
      syntaxHighlight: {
        activate: true,
        theme: 'monokai',
      },
    },
    uiHooks: {
      onRequest: function (request, reply, next) {
        next();
      },
      preHandler: function (request, reply, next) {
        next();
      },
    },
    staticCSP: true,
    transformStaticCSP: (header) => header,
  });

  fastify.log.info('Swagger documentation available at /docs');
}

export const swaggerPluginExport = fp(swaggerPlugin, {
  name: 'swagger',
});

// Re-export with consistent naming
export { swaggerPluginExport as swaggerPlugin };
