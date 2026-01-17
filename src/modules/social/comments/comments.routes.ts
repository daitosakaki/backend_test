// backend/src/modules/social/comments/comments.routes.ts

/**
 * Comments Routes
 * HTTP endpoint handlers for comment management
 */

import { FastifyPluginAsync } from 'fastify';
import { CommentsService } from './comments.service.js';
import { InteractionsService } from '../interactions/interactions.service.js';
import { z } from 'zod';

// ==================== SCHEMAS ====================

const createCommentBodySchema = z.object({
  content: z.string().min(1).max(500),
  parentId: z.string().optional(),
});

const paginationQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(50).default(20),
  parentId: z.string().optional(),
});

type CreateCommentBody = z.infer<typeof createCommentBodySchema>;
type PaginationQuery = z.infer<typeof paginationQuerySchema>;

// ==================== FASTIFY JSON SCHEMAS ====================

const commentResponseSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    author: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        username: { type: 'string' },
        displayName: { type: 'string' },
        avatar: { type: 'string', nullable: true },
        isVerified: { type: 'boolean' },
      },
    },
    content: { type: 'string' },
    stats: {
      type: 'object',
      properties: {
        likesCount: { type: 'number' },
        repliesCount: { type: 'number' },
      },
    },
    isLiked: { type: 'boolean' },
    parentId: { type: 'string', nullable: true },
    createdAt: { type: 'string', format: 'date-time' },
  },
};

const getCommentsSchema = {
  params: {
    type: 'object',
    required: ['postId'],
    properties: {
      postId: { type: 'string' },
    },
  },
  querystring: {
    type: 'object',
    properties: {
      cursor: { type: 'string' },
      limit: { type: 'number', minimum: 1, maximum: 50 },
      parentId: { type: 'string' },
    },
  },
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: { type: 'array', items: commentResponseSchema },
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
};

const createCommentSchema = {
  params: {
    type: 'object',
    required: ['postId'],
    properties: {
      postId: { type: 'string' },
    },
  },
  body: {
    type: 'object',
    required: ['content'],
    properties: {
      content: { type: 'string', minLength: 1, maxLength: 500 },
      parentId: { type: 'string' },
    },
  },
  response: {
    201: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: commentResponseSchema,
      },
    },
  },
};

// ==================== ROUTE PLUGIN ====================

export const commentsRoutes: FastifyPluginAsync = async (fastify) => {
  const commentsService = new CommentsService(fastify);
  const interactionsService = new InteractionsService(fastify);

  // ==================== COMMENT CRUD ====================

  /**
   * GET /posts/:postId/comments
   * Get comments for a post
   */
  fastify.get<{ Params: { postId: string }; Querystring: PaginationQuery }>(
    '/posts/:postId/comments',
    {
      onRequest: [fastify.authenticate],
      schema: getCommentsSchema,
    },
    async (request) => {
      const params = paginationQuerySchema.parse(request.query);
      const result = await commentsService.getComments(
        request.params.postId,
        request.user.userId,
        params
      );
      return { success: true, ...result };
    }
  );

  /**
   * POST /posts/:postId/comments
   * Create a comment on a post
   */
  fastify.post<{ Params: { postId: string }; Body: CreateCommentBody }>(
    '/posts/:postId/comments',
    {
      onRequest: [fastify.authenticate],
      schema: createCommentSchema,
    },
    async (request, reply) => {
      const body = createCommentBodySchema.parse(request.body) as CreateCommentBody;
      const comment = await commentsService.createComment(
        request.params.postId,
        body,
        request.user.userId
      );
      return reply.code(201).send({ success: true, data: comment });
    }
  );

  /**
   * GET /comments/:id/replies
   * Get replies to a comment
   */
  fastify.get<{ Params: { id: string }; Querystring: PaginationQuery }>(
    '/comments/:id/replies',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const params = paginationQuerySchema.parse(request.query);
      const result = await commentsService.getReplies(
        request.params.id,
        request.user.userId,
        { limit: params.limit, cursor: params.cursor }
      );
      return { success: true, ...result };
    }
  );

  /**
   * DELETE /comments/:id
   * Delete a comment
   */
  fastify.delete<{ Params: { id: string } }>(
    '/comments/:id',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      await commentsService.deleteComment(request.params.id, request.user.userId);
      return { success: true };
    }
  );

  // ==================== COMMENT LIKES ====================

  /**
   * POST /comments/:id/like
   * Like a comment
   */
  fastify.post<{ Params: { id: string } }>(
    '/comments/:id/like',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const result = await interactionsService.likeComment(
        request.params.id,
        request.user.userId
      );
      return { success: true, data: result };
    }
  );

  /**
   * DELETE /comments/:id/like
   * Unlike a comment
   */
  fastify.delete<{ Params: { id: string } }>(
    '/comments/:id/like',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const result = await interactionsService.unlikeComment(
        request.params.id,
        request.user.userId
      );
      return { success: true, data: result };
    }
  );
};
