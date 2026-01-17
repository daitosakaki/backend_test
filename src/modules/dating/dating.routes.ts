// backend/src/modules/dating/dating.routes.ts

/**
 * Dating Routes
 * REST API endpoints for dating module
 */

import { FastifyPluginAsync } from 'fastify';
import { datingService } from './dating.service.js';
import { validateBody, validateQuery, validateParams } from '../../shared/middlewares/validate.middleware.js';
import {
  createDatingProfileSchema,
  updateDatingProfileSchema,
  updateLocationSchema,
  swipeSchema,
  discoverQuerySchema,
  matchesQuerySchema,
  likesQuerySchema,
  matchIdParamsSchema,
} from './dating.schema.js';
import { SwipeAction } from './dating.types.js';

// ==================== ROUTES ====================

export const datingRoutes: FastifyPluginAsync = async (fastify) => {
  // All routes require authentication
  fastify.addHook('onRequest', fastify.authenticate);

  // ==================== PROFILE ====================

  /**
   * GET /dating/profile
   * Get current user's dating profile
   */
  fastify.get(
    '/profile',
    {
      schema: {
        tags: ['Dating'],
        summary: 'Get dating profile',
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'object' },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const profile = await datingService.getProfile(userId);

      return reply.send({
        success: true,
        data: profile,
      });
    }
  );

  /**
   * POST /dating/profile
   * Create dating profile
   */
  fastify.post(
    '/profile',
    {
      schema: {
        tags: ['Dating'],
        summary: 'Create dating profile',
        body: {
          type: 'object',
          properties: {
            photos: { type: 'array' },
            bio: { type: 'string' },
            prompts: { type: 'array' },
            basics: { type: 'object' },
            lifestyle: { type: 'object' },
            interests: { type: 'array' },
            preferences: { type: 'object' },
            settings: { type: 'object' },
          },
        },
        response: {
          201: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'object' },
            },
          },
        },
      },
      preHandler: validateBody(createDatingProfileSchema),
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const profile = await datingService.createProfile(userId, request.body as any);

      return reply.status(201).send({
        success: true,
        data: profile,
      });
    }
  );

  /**
   * PATCH /dating/profile
   * Update dating profile
   */
  fastify.patch(
    '/profile',
    {
      schema: {
        tags: ['Dating'],
        summary: 'Update dating profile',
        body: {
          type: 'object',
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'object' },
            },
          },
        },
      },
      preHandler: validateBody(updateDatingProfileSchema),
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const profile = await datingService.updateProfile(userId, request.body as any);

      return reply.send({
        success: true,
        data: profile,
      });
    }
  );

  /**
   * DELETE /dating/profile
   * Delete dating profile
   */
  fastify.delete(
    '/profile',
    {
      schema: {
        tags: ['Dating'],
        summary: 'Delete dating profile',
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;
      await datingService.deleteProfile(userId);

      return reply.send({ success: true });
    }
  );

  // ==================== LOCATION ====================

  /**
   * PUT /dating/location
   * Update user location
   */
  fastify.put(
    '/location',
    {
      schema: {
        tags: ['Dating'],
        summary: 'Update location',
        body: {
          type: 'object',
          properties: {
            latitude: { type: 'number' },
            longitude: { type: 'number' },
          },
          required: ['latitude', 'longitude'],
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
            },
          },
        },
      },
      preHandler: validateBody(updateLocationSchema),
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const { latitude, longitude } = request.body as { latitude: number; longitude: number };

      await datingService.updateLocation(userId, latitude, longitude);

      return reply.send({ success: true });
    }
  );

  // ==================== BOOST ====================

  /**
   * POST /dating/boost
   * Activate profile boost
   */
  fastify.post(
    '/boost',
    {
      schema: {
        tags: ['Dating'],
        summary: 'Activate boost',
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  expiresAt: { type: 'string' },
                },
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const result = await datingService.activateBoost(userId);

      return reply.send({
        success: true,
        data: {
          expiresAt: result.expiresAt.toISOString(),
        },
      });
    }
  );

  // ==================== DISCOVER ====================

  /**
   * GET /dating/discover
   * Get profiles to swipe on
   */
  fastify.get(
    '/discover',
    {
      schema: {
        tags: ['Dating'],
        summary: 'Get discover profiles',
        querystring: {
          type: 'object',
          properties: {
            limit: { type: 'number', minimum: 1, maximum: 20 },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'array' },
            },
          },
        },
      },
      preHandler: validateQuery(discoverQuerySchema),
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const query = request.query as { limit?: number };

      // Build user context
      const context = {
        userId,
        isPremium: (request.user as any).isPremium || false,
        displayName: (request.user as any).displayName || 'User',
        birthDate: (request.user as any).birthDate,
        gender: (request.user as any).gender,
      };

      const profiles = await datingService.getDiscover(context, { limit: query.limit });

      return reply.send({
        success: true,
        data: profiles,
      });
    }
  );

  /**
   * GET /dating/top-picks
   * Get top picks (premium)
   */
  fastify.get(
    '/top-picks',
    {
      schema: {
        tags: ['Dating'],
        summary: 'Get top picks (premium)',
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'array' },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const isPremium = (request.user as any).isPremium || false;

      const context = {
        userId,
        isPremium,
        displayName: (request.user as any).displayName || 'User',
        birthDate: (request.user as any).birthDate,
        gender: (request.user as any).gender,
      };

      const profiles = await datingService.getTopPicks(context);

      return reply.send({
        success: true,
        data: profiles,
      });
    }
  );

  // ==================== SWIPE ====================

  /**
   * POST /dating/swipe
   * Swipe on a profile
   */
  fastify.post(
    '/swipe',
    {
      schema: {
        tags: ['Dating'],
        summary: 'Swipe on profile',
        body: {
          type: 'object',
          properties: {
            targetId: { type: 'string' },
            action: { type: 'string', enum: ['like', 'pass', 'superlike'] },
          },
          required: ['targetId', 'action'],
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  match: { type: 'boolean' },
                  matchId: { type: 'string' },
                  conversationId: { type: 'string' },
                },
              },
            },
          },
        },
      },
      preHandler: validateBody(swipeSchema),
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const isPremium = (request.user as any).isPremium || false;
      const { targetId, action } = request.body as { targetId: string; action: SwipeAction };

      const result = await datingService.swipe(userId, targetId, action, isPremium);

      return reply.send({
        success: true,
        data: result,
      });
    }
  );

  /**
   * POST /dating/rewind
   * Rewind last swipe (premium)
   */
  fastify.post(
    '/rewind',
    {
      schema: {
        tags: ['Dating'],
        summary: 'Rewind last swipe (premium)',
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  targetId: { type: 'string' },
                },
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const isPremium = (request.user as any).isPremium || false;

      const result = await datingService.rewind(userId, isPremium);

      return reply.send({
        success: true,
        data: result,
      });
    }
  );

  // ==================== LIKES ====================

  /**
   * GET /dating/likes
   * Get users who liked you (premium)
   */
  fastify.get(
    '/likes',
    {
      schema: {
        tags: ['Dating'],
        summary: 'Get likes received (premium)',
        querystring: {
          type: 'object',
          properties: {
            cursor: { type: 'string' },
            limit: { type: 'number', minimum: 1, maximum: 50 },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'array' },
              pagination: { type: 'object' },
            },
          },
        },
      },
      preHandler: validateQuery(likesQuerySchema),
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const isPremium = (request.user as any).isPremium || false;
      const query = request.query as { cursor?: string; limit?: number };

      const result = await datingService.getLikesReceived(userId, isPremium, query);

      return reply.send({
        success: true,
        data: result.likes,
        pagination: result.pagination,
      });
    }
  );

  // ==================== MATCHES ====================

  /**
   * GET /dating/matches
   * Get matches
   */
  fastify.get(
    '/matches',
    {
      schema: {
        tags: ['Dating'],
        summary: 'Get matches',
        querystring: {
          type: 'object',
          properties: {
            cursor: { type: 'string' },
            limit: { type: 'number', minimum: 1, maximum: 50 },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'array' },
              pagination: { type: 'object' },
            },
          },
        },
      },
      preHandler: validateQuery(matchesQuerySchema),
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const query = request.query as { cursor?: string; limit?: number };

      const result = await datingService.getMatches(userId, query);

      return reply.send({
        success: true,
        data: result.matches,
        pagination: result.pagination,
      });
    }
  );

  /**
   * DELETE /dating/matches/:matchId
   * Unmatch
   */
  fastify.delete(
    '/matches/:matchId',
    {
      schema: {
        tags: ['Dating'],
        summary: 'Unmatch',
        params: {
          type: 'object',
          properties: {
            matchId: { type: 'string' },
          },
          required: ['matchId'],
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
            },
          },
        },
      },
      preHandler: validateParams(matchIdParamsSchema),
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const { matchId } = request.params as { matchId: string };

      await datingService.unmatch(userId, matchId);

      return reply.send({ success: true });
    }
  );

  // ==================== LIMITS & STATS ====================

  /**
   * GET /dating/limits
   * Get remaining daily limits
   */
  fastify.get(
    '/limits',
    {
      schema: {
        tags: ['Dating'],
        summary: 'Get remaining daily limits',
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  likes: { type: 'number' },
                  superLikes: { type: 'number' },
                  rewinds: { type: 'number' },
                },
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const isPremium = (request.user as any).isPremium || false;

      const limits = await datingService.getRemainingLimits(userId, isPremium);

      return reply.send({
        success: true,
        data: limits,
      });
    }
  );

  /**
   * GET /dating/stats
   * Get dating stats
   */
  fastify.get(
    '/stats',
    {
      schema: {
        tags: ['Dating'],
        summary: 'Get dating stats',
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  likesReceived: { type: 'number' },
                  likesSent: { type: 'number' },
                  matchesCount: { type: 'number' },
                  superLikesReceived: { type: 'number' },
                },
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;

      const stats = await datingService.getStats(userId);

      return reply.send({
        success: true,
        data: stats,
      });
    }
  );
};
