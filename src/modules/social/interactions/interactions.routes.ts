// backend/src/modules/social/interactions/interactions.routes.ts

/**
 * Interactions Routes
 * HTTP endpoint handlers for likes, dislikes, etc.
 */

import { FastifyPluginAsync } from 'fastify';
import { InteractionsService } from './interactions.service.js';
import { z } from 'zod';

// ==================== SCHEMAS ====================

const paginationQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(50).default(20),
});

type PaginationQuery = z.infer<typeof paginationQuerySchema>;

// ==================== ROUTE PLUGIN ====================

export const interactionsRoutes: FastifyPluginAsync = async (fastify) => {
  const interactionsService = new InteractionsService(fastify);

  // ==================== POST LIKES ====================

  /**
   * GET /posts/:id/likes
   * Get users who liked a post
   */
  fastify.get<{ Params: { id: string }; Querystring: PaginationQuery }>(
    '/posts/:id/likes',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const params = paginationQuerySchema.parse(request.query);
      const result = await interactionsService.getPostLikers(request.params.id, params);
      return { success: true, ...result };
    }
  );
};
