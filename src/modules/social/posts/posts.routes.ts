// backend/src/modules/social/posts/posts.routes.ts

/**
 * Posts Routes
 * HTTP endpoint handlers for post management
 */

import { FastifyPluginAsync } from 'fastify';
import { PostsService } from './posts.service.js';
import { InteractionsService } from '../interactions/interactions.service.js';
import {
  createPostBodySchema,
  updatePostBodySchema,
  createQuoteBodySchema,
  votePollBodySchema,
  searchPostsQuerySchema,
  paginationQuerySchema,
  CreatePostBody,
  UpdatePostBody,
  CreateQuoteBody,
  VotePollBody,
  SearchPostsQuery,
  PaginationQuery,
} from './posts.schema.js';
import {
  getPostSchema,
  getPostsSchema,
  createPostSchema,
  deletePostSchema,
  interactionResponseSchema,
} from './posts.schema.js';

// ==================== ROUTE PLUGIN ====================

export const postsRoutes: FastifyPluginAsync = async (fastify) => {
  const postsService = new PostsService(fastify);
  const interactionsService = new InteractionsService(fastify);

  // ==================== POST CRUD ====================

  /**
   * GET /posts
   * Get posts list (with optional author filter)
   */
  fastify.get<{ Querystring: PaginationQuery & { authorId?: string } }>(
    '/',
    {
      onRequest: [fastify.authenticate],
      schema: getPostsSchema,
    },
    async (request) => {
      const { authorId, ...pagination } = paginationQuerySchema.extend({
        authorId: require('zod').z.string().optional(),
      }).parse(request.query);

      if (authorId) {
        const result = await postsService.getPostsByAuthor(
          authorId,
          request.user.userId,
          pagination
        );
        return { success: true, ...result };
      }

      // Default: return empty if no author specified
      return { success: true, data: [], pagination: { hasMore: false, nextCursor: null } };
    }
  );

  /**
   * GET /posts/search
   * Search posts
   */
  fastify.get<{ Querystring: SearchPostsQuery }>(
    '/search',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const params = searchPostsQuerySchema.parse(request.query);
      const result = await postsService.searchPosts(
        params.q,
        request.user.userId,
        { limit: params.limit, cursor: params.cursor }
      );
      return { success: true, ...result };
    }
  );

  /**
   * GET /posts/:id
   * Get a single post
   */
  fastify.get<{ Params: { id: string } }>(
    '/:id',
    {
      onRequest: [fastify.optionalAuthenticate],
      schema: getPostSchema,
    },
    async (request) => {
      const post = await postsService.getPost(request.params.id, request.user?.userId);
      return { success: true, data: post };
    }
  );

  /**
   * POST /posts
   * Create a new post
   */
  fastify.post<{ Body: CreatePostBody }>(
    '/',
    {
      onRequest: [fastify.authenticate],
      schema: createPostSchema,
    },
    async (request, reply) => {
      const body = createPostBodySchema.parse(request.body) as CreatePostBody;
      const post = await postsService.createPost(body, request.user.userId);
      return reply.code(201).send({ success: true, data: post });
    }
  );

  /**
   * PATCH /posts/:id
   * Update a post
   */
  fastify.patch<{ Params: { id: string }; Body: UpdatePostBody }>(
    '/:id',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const body = updatePostBodySchema.parse(request.body);
      const post = await postsService.updatePost(
        request.params.id,
        body,
        request.user.userId
      );
      return { success: true, data: post };
    }
  );

  /**
   * DELETE /posts/:id
   * Delete a post
   */
  fastify.delete<{ Params: { id: string } }>(
    '/:id',
    {
      onRequest: [fastify.authenticate],
      schema: deletePostSchema,
    },
    async (request) => {
      await postsService.deletePost(request.params.id, request.user.userId);
      return { success: true };
    }
  );

  /**
   * POST /posts/:id/pin
   * Pin/unpin a post
   */
  fastify.post<{ Params: { id: string } }>(
    '/:id/pin',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const result = await postsService.togglePinPost(
        request.params.id,
        request.user.userId
      );
      return { success: true, data: result };
    }
  );

  // ==================== REPOST & QUOTE ====================

  /**
   * POST /posts/:id/repost
   * Repost a post
   */
  fastify.post<{ Params: { id: string } }>(
    '/:id/repost',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const result = await postsService.createRepost(
        request.params.id,
        request.user.userId
      );
      return reply.code(201).send({ success: true, data: result });
    }
  );

  /**
   * DELETE /posts/:id/repost
   * Remove a repost
   */
  fastify.delete<{ Params: { id: string } }>(
    '/:id/repost',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      await postsService.removeRepost(request.params.id, request.user.userId);
      return { success: true };
    }
  );

  /**
   * POST /posts/:id/quote
   * Quote a post
   */
  fastify.post<{ Params: { id: string }; Body: CreateQuoteBody }>(
    '/:id/quote',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const body = createQuoteBodySchema.parse(request.body);
      const post = await postsService.createQuote(
        request.params.id,
        body,
        request.user.userId
      );
      return reply.code(201).send({ success: true, data: post });
    }
  );

  // ==================== POLL ====================

  /**
   * POST /posts/:id/vote
   * Vote on a poll
   */
  fastify.post<{ Params: { id: string }; Body: VotePollBody }>(
    '/:id/vote',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const body = votePollBodySchema.parse(request.body) as VotePollBody;
      const post = await postsService.votePoll(
        request.params.id,
        body,
        request.user.userId
      );
      return { success: true, data: post };
    }
  );

  // ==================== INTERACTIONS ====================

  /**
   * POST /posts/:id/like
   * Like a post
   */
  fastify.post<{ Params: { id: string } }>(
    '/:id/like',
    {
      onRequest: [fastify.authenticate],
      schema: interactionResponseSchema,
    },
    async (request) => {
      const result = await interactionsService.likePost(
        request.params.id,
        request.user.userId
      );
      return { success: true, data: result };
    }
  );

  /**
   * DELETE /posts/:id/like
   * Unlike a post
   */
  fastify.delete<{ Params: { id: string } }>(
    '/:id/like',
    {
      onRequest: [fastify.authenticate],
      schema: interactionResponseSchema,
    },
    async (request) => {
      const result = await interactionsService.unlikePost(
        request.params.id,
        request.user.userId
      );
      return { success: true, data: result };
    }
  );

  /**
   * POST /posts/:id/dislike
   * Dislike a post
   */
  fastify.post<{ Params: { id: string } }>(
    '/:id/dislike',
    {
      onRequest: [fastify.authenticate],
      schema: interactionResponseSchema,
    },
    async (request) => {
      const result = await interactionsService.dislikePost(
        request.params.id,
        request.user.userId
      );
      return { success: true, data: result };
    }
  );

  /**
   * DELETE /posts/:id/dislike
   * Remove dislike from a post
   */
  fastify.delete<{ Params: { id: string } }>(
    '/:id/dislike',
    {
      onRequest: [fastify.authenticate],
      schema: interactionResponseSchema,
    },
    async (request) => {
      const result = await interactionsService.removeDislike(
        request.params.id,
        request.user.userId
      );
      return { success: true, data: result };
    }
  );
};
