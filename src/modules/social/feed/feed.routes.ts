// backend/src/modules/social/feed/feed.routes.ts

/**
 * Feed Routes
 * HTTP endpoint handlers for various feed types
 */

import { FastifyPluginAsync } from 'fastify';
import { FeedService } from './feed.service.js';
import { z } from 'zod';

// ==================== SCHEMAS ====================

const paginationQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(50).default(20),
});

const nearbyQuerySchema = paginationQuerySchema.extend({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  maxDistance: z.coerce.number().min(100).max(100000).default(10000),
});

type PaginationQuery = z.infer<typeof paginationQuerySchema>;
type NearbyQuery = z.infer<typeof nearbyQuerySchema>;

// ==================== ROUTE PLUGIN ====================

export const feedRoutes: FastifyPluginAsync = async (fastify) => {
  const feedService = new FeedService(fastify);

  /**
   * GET /feed
   * Get home feed (posts from followed users)
   */
  fastify.get<{ Querystring: PaginationQuery }>(
    '/',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const params = paginationQuerySchema.parse(request.query);
      const result = await feedService.getHomeFeed(request.user.userId, params);
      return { success: true, ...result };
    }
  );

  /**
   * GET /feed/explore
   * Get explore feed (algorithmic/trending)
   */
  fastify.get<{ Querystring: PaginationQuery }>(
    '/explore',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const params = paginationQuerySchema.parse(request.query);
      const result = await feedService.getExploreFeed(request.user.userId, params);
      return { success: true, ...result };
    }
  );

  /**
   * GET /feed/user/:userId
   * Get user timeline
   */
  fastify.get<{ Params: { userId: string }; Querystring: PaginationQuery }>(
    '/user/:userId',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const params = paginationQuerySchema.parse(request.query);
      const result = await feedService.getUserTimeline(
        request.params.userId,
        request.user.userId,
        params
      );
      return { success: true, ...result };
    }
  );

  /**
   * GET /feed/hashtag/:tag
   * Get posts by hashtag
   */
  fastify.get<{ Params: { tag: string }; Querystring: PaginationQuery }>(
    '/hashtag/:tag',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const params = paginationQuerySchema.parse(request.query);
      const result = await feedService.getHashtagFeed(
        request.params.tag,
        request.user.userId,
        params
      );
      return { success: true, ...result };
    }
  );

  /**
   * GET /feed/nearby
   * Get posts near a location
   */
  fastify.get<{ Querystring: NearbyQuery }>(
    '/nearby',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const params = nearbyQuerySchema.parse(request.query);
      const result = await feedService.getNearbyFeed(
        request.user.userId,
        [params.longitude, params.latitude],
        { limit: params.limit, cursor: params.cursor, maxDistance: params.maxDistance }
      );
      return { success: true, ...result };
    }
  );
};
