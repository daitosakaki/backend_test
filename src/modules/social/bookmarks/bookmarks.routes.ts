// backend/src/modules/social/bookmarks/bookmarks.routes.ts

/**
 * Bookmarks Routes
 * HTTP endpoint handlers for bookmark management
 */

import { FastifyPluginAsync } from 'fastify';
import { BookmarksService } from './bookmarks.service.js';
import { z } from 'zod';

// ==================== SCHEMAS ====================

const bookmarkPostBodySchema = z.object({
  folderId: z.string().optional(),
});

const createFolderBodySchema = z.object({
  name: z.string().min(1).max(50),
  isPrivate: z.boolean().default(true),
});

const updateFolderBodySchema = z.object({
  name: z.string().min(1).max(50).optional(),
  isPrivate: z.boolean().optional(),
});

const paginationQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(50).default(20),
  folderId: z.string().optional(),
});

type BookmarkPostBody = z.infer<typeof bookmarkPostBodySchema>;
type CreateFolderBody = z.infer<typeof createFolderBodySchema>;
type UpdateFolderBody = z.infer<typeof updateFolderBodySchema>;
type PaginationQuery = z.infer<typeof paginationQuerySchema>;

// ==================== ROUTE PLUGIN ====================

export const bookmarksRoutes: FastifyPluginAsync = async (fastify) => {
  const bookmarksService = new BookmarksService(fastify);

  // ==================== BOOKMARK ROUTES ====================

  /**
   * GET /bookmarks
   * Get user's bookmarks
   */
  fastify.get<{ Querystring: PaginationQuery }>(
    '/',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const params = paginationQuerySchema.parse(request.query);
      const result = await bookmarksService.getBookmarks(request.user.userId, params);
      return { success: true, ...result };
    }
  );

  /**
   * POST /posts/:id/bookmark
   * Bookmark a post
   */
  fastify.post<{ Params: { id: string }; Body: BookmarkPostBody }>(
    '/posts/:id/bookmark',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const body = bookmarkPostBodySchema.parse(request.body || {});
      await bookmarksService.bookmarkPost(
        request.params.id,
        request.user.userId,
        body.folderId
      );
      return { success: true };
    }
  );

  /**
   * DELETE /posts/:id/bookmark
   * Remove bookmark from a post
   */
  fastify.delete<{ Params: { id: string } }>(
    '/posts/:id/bookmark',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      await bookmarksService.unbookmarkPost(request.params.id, request.user.userId);
      return { success: true };
    }
  );

  // ==================== FOLDER ROUTES ====================

  /**
   * GET /bookmarks/folders
   * Get user's bookmark folders
   */
  fastify.get(
    '/folders',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const folders = await bookmarksService.getFolders(request.user.userId);
      return { success: true, data: folders };
    }
  );

  /**
   * POST /bookmarks/folders
   * Create a bookmark folder
   */
  fastify.post<{ Body: CreateFolderBody }>(
    '/folders',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const body = createFolderBodySchema.parse(request.body) as CreateFolderBody;
      const folder = await bookmarksService.createFolder(body, request.user.userId);
      return reply.code(201).send({ success: true, data: folder });
    }
  );

  /**
   * PATCH /bookmarks/folders/:id
   * Update a bookmark folder
   */
  fastify.patch<{ Params: { id: string }; Body: UpdateFolderBody }>(
    '/folders/:id',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const body = updateFolderBodySchema.parse(request.body);
      const folder = await bookmarksService.updateFolder(
        request.params.id,
        body,
        request.user.userId
      );
      return { success: true, data: folder };
    }
  );

  /**
   * DELETE /bookmarks/folders/:id
   * Delete a bookmark folder
   */
  fastify.delete<{ Params: { id: string } }>(
    '/folders/:id',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      await bookmarksService.deleteFolder(request.params.id, request.user.userId);
      return { success: true };
    }
  );
};
