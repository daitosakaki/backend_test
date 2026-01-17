// backend/src/modules/social/trending/trending.routes.ts

/**
 * Trending Routes
 * HTTP endpoint handlers for trending topics
 */

import { FastifyPluginAsync } from 'fastify';
import { TrendingService } from './trending.service.js';
import { z } from 'zod';

// ==================== SCHEMAS ====================

const trendingQuerySchema = z.object({
  region: z.string().default('TR'),
  period: z.enum(['hourly', 'daily', 'weekly']).default('daily'),
  limit: z.coerce.number().min(1).max(50).default(10),
});

const searchTrendingQuerySchema = z.object({
  q: z.string().min(1).max(50),
  region: z.string().default('TR'),
  limit: z.coerce.number().min(1).max(20).default(10),
});

type TrendingQuery = z.infer<typeof trendingQuerySchema>;
type SearchTrendingQuery = z.infer<typeof searchTrendingQuerySchema>;

// ==================== FASTIFY JSON SCHEMAS ====================

const trendingResponseSchema = {
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: {
          type: 'object',
          properties: {
            hashtags: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  tag: { type: 'string' },
                  postsCount: { type: 'number' },
                  rank: { type: 'number' },
                },
              },
            },
            period: { type: 'string', enum: ['hourly', 'daily', 'weekly'] },
            region: { type: 'string' },
            updatedAt: { type: 'string', format: 'date-time' },
          },
        },
      },
    },
  },
};

// ==================== ROUTE PLUGIN ====================

export const trendingRoutes: FastifyPluginAsync = async (fastify) => {
  const trendingService = new TrendingService(fastify);

  /**
   * GET /trending
   * Get trending hashtags/topics
   */
  fastify.get<{ Querystring: TrendingQuery }>(
    '/',
    {
      onRequest: [fastify.optionalAuthenticate],
      schema: trendingResponseSchema,
    },
    async (request) => {
      const params = trendingQuerySchema.parse(request.query);
      const result = await trendingService.getTrending(params);
      return { success: true, data: result };
    }
  );

  /**
   * GET /trending/search
   * Search trending topics
   */
  fastify.get<{ Querystring: SearchTrendingQuery }>(
    '/search',
    {
      onRequest: [fastify.optionalAuthenticate],
    },
    async (request) => {
      const params = searchTrendingQuerySchema.parse(request.query);
      const result = await trendingService.searchTrending(params.q, {
        region: params.region,
        limit: params.limit,
      });
      return { success: true, data: result };
    }
  );
};
