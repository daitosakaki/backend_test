// search/search.routes.ts
import { FastifyPluginAsync } from 'fastify';
import { SearchService, SearchParams } from './search.service.js';

interface SearchRoutesDependencies {
  searchService: SearchService;
}

export const searchRoutes = (deps: SearchRoutesDependencies): FastifyPluginAsync => {
  const { searchService } = deps;

  return async (fastify) => {
    // ==================== SEARCH LISTINGS ====================
    fastify.get<{
      Querystring: SearchParams;
    }>(
      '/',
      {
        schema: {
          description: 'Search listings with full-text search and filters',
          tags: ['Search'],
          querystring: {
            type: 'object',
            properties: {
              q: { type: 'string', minLength: 1, maxLength: 200 },
              category: { type: 'string' },
              city: { type: 'string' },
              district: { type: 'string' },
              minPrice: { type: 'number', minimum: 0 },
              maxPrice: { type: 'number', minimum: 0 },
              lat: { type: 'number', minimum: -90, maximum: 90 },
              lng: { type: 'number', minimum: -180, maximum: 180 },
              radius: { type: 'number', minimum: 1, maximum: 500, default: 50 },
              cursor: { type: 'string' },
              limit: { type: 'integer', minimum: 1, maximum: 50, default: 20 },
              sort: {
                type: 'string',
                enum: ['relevance', 'newest', 'price_asc', 'price_desc'],
                default: 'relevance',
              },
            },
          },
          response: {
            200: {
              type: 'object',
              properties: {
                success: { type: 'boolean' },
                data: { type: 'array' },
                pagination: {
                  type: 'object',
                  properties: {
                    hasMore: { type: 'boolean' },
                    nextCursor: { type: 'string', nullable: true },
                  },
                },
              },
            },
          },
        },
        preHandler: [fastify.optionalAuth],
      },
      async (request, reply) => {
        const userId = request.user?.userId;

        // Save search to recent if user is logged in and has query
        if (userId && request.query.q) {
          searchService.saveRecentSearch(userId, request.query.q).catch(console.error);
        }

        const result = await searchService.searchListings(request.query);

        return reply.send({
          success: true,
          ...result,
        });
      }
    );

    // ==================== GET SEARCH SUGGESTIONS ====================
    fastify.get<{
      Querystring: { q: string };
    }>(
      '/suggestions',
      {
        schema: {
          description: 'Get search suggestions based on query',
          tags: ['Search'],
          querystring: {
            type: 'object',
            properties: {
              q: { type: 'string', minLength: 2, maxLength: 100 },
            },
            required: ['q'],
          },
          response: {
            200: {
              type: 'object',
              properties: {
                success: { type: 'boolean' },
                data: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      type: {
                        type: 'string',
                        enum: ['category', 'location', 'keyword'],
                      },
                      value: { type: 'string' },
                      displayText: { type: 'string' },
                      count: { type: 'number' },
                    },
                  },
                },
              },
            },
          },
        },
      },
      async (request, reply) => {
        const suggestions = await searchService.getSearchSuggestions(request.query.q);

        return reply.send({
          success: true,
          data: suggestions,
        });
      }
    );

    // ==================== GET POPULAR SEARCHES ====================
    fastify.get(
      '/popular',
      {
        schema: {
          description: 'Get popular searches',
          tags: ['Search'],
          querystring: {
            type: 'object',
            properties: {
              limit: { type: 'integer', minimum: 1, maximum: 20, default: 10 },
            },
          },
          response: {
            200: {
              type: 'object',
              properties: {
                success: { type: 'boolean' },
                data: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
            },
          },
        },
      },
      async (request, reply) => {
        const limit = (request.query as { limit?: number }).limit || 10;
        const popularSearches = await searchService.getPopularSearches(limit);

        return reply.send({
          success: true,
          data: popularSearches,
        });
      }
    );

    // ==================== GET RECENT SEARCHES ====================
    fastify.get(
      '/recent',
      {
        schema: {
          description: 'Get user recent searches',
          tags: ['Search'],
          response: {
            200: {
              type: 'object',
              properties: {
                success: { type: 'boolean' },
                data: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
            },
          },
        },
        preHandler: [fastify.authenticate],
      },
      async (request, reply) => {
        const userId = request.user.userId;
        const recentSearches = await searchService.getRecentSearches(userId);

        return reply.send({
          success: true,
          data: recentSearches,
        });
      }
    );

    // ==================== CLEAR RECENT SEARCHES ====================
    fastify.delete(
      '/recent',
      {
        schema: {
          description: 'Clear user recent searches',
          tags: ['Search'],
          response: {
            200: {
              type: 'object',
              properties: {
                success: { type: 'boolean' },
                message: { type: 'string' },
              },
            },
          },
        },
        preHandler: [fastify.authenticate],
      },
      async (request, reply) => {
        const userId = request.user.userId;
        await searchService.clearRecentSearches(userId);

        return reply.send({
          success: true,
          message: 'Recent searches cleared',
        });
      }
    );
  };
};
