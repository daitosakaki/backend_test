// categories/categories.routes.ts
import { FastifyPluginAsync } from 'fastify';
import { CategoriesService } from './categories.service.js';

interface CategoriesRoutesDependencies {
  categoriesService: CategoriesService;
}

export const categoriesRoutes = (
  deps: CategoriesRoutesDependencies
): FastifyPluginAsync => {
  const { categoriesService } = deps;

  return async (fastify) => {
    // ==================== GET CATEGORY TREE ====================
    fastify.get(
      '/',
      {
        schema: {
          description: 'Get category tree structure',
          tags: ['Categories'],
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
                      slug: { type: 'string' },
                      name: {
                        type: 'object',
                        properties: {
                          tr: { type: 'string' },
                          en: { type: 'string' },
                        },
                      },
                      path: { type: 'string' },
                      level: { type: 'number' },
                      icon: { type: 'string' },
                      listingsCount: { type: 'number' },
                      children: { type: 'array' },
                    },
                  },
                },
              },
            },
          },
        },
      },
      async (request, reply) => {
        const categories = await categoriesService.getCategoryTree();

        return reply.send({
          success: true,
          data: categories,
        });
      }
    );

    // ==================== GET ALL CATEGORIES (FLAT) ====================
    fastify.get(
      '/all',
      {
        schema: {
          description: 'Get all categories as flat list',
          tags: ['Categories'],
        },
      },
      async (request, reply) => {
        const categories = await categoriesService.getAllCategories();

        return reply.send({
          success: true,
          data: categories,
        });
      }
    );

    // ==================== GET CATEGORY BY SLUG ====================
    fastify.get<{
      Params: { slug: string };
    }>(
      '/:slug',
      {
        schema: {
          description: 'Get category by slug with children',
          tags: ['Categories'],
          params: {
            type: 'object',
            properties: {
              slug: { type: 'string' },
            },
            required: ['slug'],
          },
        },
      },
      async (request, reply) => {
        const category = await categoriesService.getCategoryBySlug(request.params.slug);

        return reply.send({
          success: true,
          data: category,
        });
      }
    );

    // ==================== GET CATEGORY ATTRIBUTES ====================
    fastify.get<{
      Params: { slug: string };
    }>(
      '/:slug/attributes',
      {
        schema: {
          description: 'Get required attributes for a category',
          tags: ['Categories'],
          params: {
            type: 'object',
            properties: {
              slug: { type: 'string' },
            },
            required: ['slug'],
          },
        },
      },
      async (request, reply) => {
        const attributes = await categoriesService.getCategoryAttributes(
          request.params.slug
        );

        return reply.send({
          success: true,
          data: attributes,
        });
      }
    );
  };
};
