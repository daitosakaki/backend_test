// favorites/favorites.routes.ts
import { FastifyPluginAsync } from 'fastify';
import { FavoritesService } from './favorites.service.js';

interface FavoritesRoutesDependencies {
  favoritesService: FavoritesService;
}

export const favoritesRoutes = (
  deps: FavoritesRoutesDependencies
): FastifyPluginAsync => {
  const { favoritesService } = deps;

  return async (fastify) => {
    // All favorites routes require authentication
    fastify.addHook('preHandler', fastify.authenticate);

    // ==================== GET USER FAVORITES ====================
    fastify.get<{
      Querystring: {
        limit?: number;
        offset?: number;
      };
    }>(
      '/',
      {
        schema: {
          description: 'Get user favorites',
          tags: ['Favorites'],
          querystring: {
            type: 'object',
            properties: {
              limit: { type: 'integer', minimum: 1, maximum: 50, default: 20 },
              offset: { type: 'integer', minimum: 0, default: 0 },
            },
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
                      id: { type: 'string' },
                      listingId: { type: 'string' },
                      listing: { type: 'object' },
                      createdAt: { type: 'string' },
                    },
                  },
                },
                pagination: {
                  type: 'object',
                  properties: {
                    total: { type: 'number' },
                    hasMore: { type: 'boolean' },
                    offset: { type: 'number' },
                    limit: { type: 'number' },
                  },
                },
              },
            },
          },
        },
      },
      async (request, reply) => {
        const userId = request.user.userId;
        const { limit = 20, offset = 0 } = request.query;

        const result = await favoritesService.getUserFavorites(userId, limit, offset);

        return reply.send({
          success: true,
          ...result,
        });
      }
    );

    // ==================== GET FAVORITES COUNT ====================
    fastify.get(
      '/count',
      {
        schema: {
          description: 'Get user favorites count',
          tags: ['Favorites'],
          response: {
            200: {
              type: 'object',
              properties: {
                success: { type: 'boolean' },
                data: {
                  type: 'object',
                  properties: {
                    count: { type: 'number' },
                  },
                },
              },
            },
          },
        },
      },
      async (request, reply) => {
        const userId = request.user.userId;
        const count = await favoritesService.getFavoritesCount(userId);

        return reply.send({
          success: true,
          data: { count },
        });
      }
    );

    // ==================== ADD FAVORITE ====================
    fastify.post<{
      Params: { listingId: string };
    }>(
      '/:listingId',
      {
        schema: {
          description: 'Add listing to favorites',
          tags: ['Favorites'],
          params: {
            type: 'object',
            properties: {
              listingId: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
            },
            required: ['listingId'],
          },
          response: {
            201: {
              type: 'object',
              properties: {
                success: { type: 'boolean' },
                data: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    listingId: { type: 'string' },
                    createdAt: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
      async (request, reply) => {
        const userId = request.user.userId;
        const { listingId } = request.params;

        const favorite = await favoritesService.addFavorite(userId, listingId);

        return reply.status(201).send({
          success: true,
          data: favorite,
        });
      }
    );

    // ==================== REMOVE FAVORITE ====================
    fastify.delete<{
      Params: { listingId: string };
    }>(
      '/:listingId',
      {
        schema: {
          description: 'Remove listing from favorites',
          tags: ['Favorites'],
          params: {
            type: 'object',
            properties: {
              listingId: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
            },
            required: ['listingId'],
          },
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
      },
      async (request, reply) => {
        const userId = request.user.userId;
        const { listingId } = request.params;

        await favoritesService.removeFavorite(userId, listingId);

        return reply.send({
          success: true,
          message: 'Listing removed from favorites',
        });
      }
    );

    // ==================== CHECK IF FAVORITED ====================
    fastify.get<{
      Params: { listingId: string };
    }>(
      '/:listingId/check',
      {
        schema: {
          description: 'Check if listing is favorited',
          tags: ['Favorites'],
          params: {
            type: 'object',
            properties: {
              listingId: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
            },
            required: ['listingId'],
          },
          response: {
            200: {
              type: 'object',
              properties: {
                success: { type: 'boolean' },
                data: {
                  type: 'object',
                  properties: {
                    isFavorited: { type: 'boolean' },
                  },
                },
              },
            },
          },
        },
      },
      async (request, reply) => {
        const userId = request.user.userId;
        const { listingId } = request.params;

        const isFavorited = await favoritesService.isFavorited(userId, listingId);

        return reply.send({
          success: true,
          data: { isFavorited },
        });
      }
    );
  };
};
