// backend/src/modules/media/media.routes.ts

/**
 * Media Routes
 * REST API endpoints for media upload and management
 */

import { FastifyPluginAsync } from 'fastify';
import { validateBody, validateQuery, validateParams } from '../../shared/middlewares/validate.middleware.js';
import {
  uploadQuerySchema,
  mediaIdParamsSchema,
  getMediaQuerySchema,
  bulkMediaIdsSchema,
  validateMediaSchema,
} from './media.schema.js';
import { MediaType, MAX_FILE_SIZES, UploadedFile } from './media.types.js';

// ==================== ROUTES ====================

export const mediaRoutes: FastifyPluginAsync = async (fastify) => {
  // Get services from Fastify instance
  const mediaService = fastify.mediaService;

  // All routes require authentication
  fastify.addHook('onRequest', async (request, reply) => {
    await fastify.authenticate(request, reply);
    // After authentication, user is guaranteed to exist
  });

  // ==================== UPLOAD ====================

  /**
   * POST /media/upload
   * Upload a media file
   */
  fastify.post(
    '/upload',
    {
      schema: {
        tags: ['Media'],
        summary: 'Upload media file',
        description: 'Upload an image, video, voice, or file',
        consumes: ['multipart/form-data'],
        querystring: {
          type: 'object',
          properties: {
            type: {
              type: 'string',
              enum: ['image', 'video', 'voice', 'file'],
              default: 'image',
            },
          },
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
                  status: { type: 'string' },
                  url: { type: 'string' },
                  thumbnailUrl: { type: 'string' },
                  type: { type: 'string' },
                  mimeType: { type: 'string' },
                  size: { type: 'number' },
                  width: { type: 'number' },
                  height: { type: 'number' },
                  blurhash: { type: 'string' },
                },
              },
            },
          },
        },
      },
      preHandler: validateQuery(uploadQuerySchema),
    },
    async (request, reply) => {
      const userId = (request.user as { userId: string }).userId;
      const { type = 'image' } = request.query as { type?: MediaType };

      // Get uploaded file
      const data = await request.file({
        limits: {
          fileSize: MAX_FILE_SIZES[type],
        },
      });

      if (!data) {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'MISSING_FILE',
            message: 'No file uploaded',
          },
        });
      }

      // Save to temp file
      const tempPath = `/tmp/${Date.now()}_${data.filename}`;
      const chunks: Buffer[] = [];
      
      for await (const chunk of data.file) {
        chunks.push(chunk);
      }
      
      const buffer = Buffer.concat(chunks);
      const { writeFile } = await import('fs/promises');
      await writeFile(tempPath, buffer);

      // Create uploaded file object
      const uploadedFile: UploadedFile = {
        fieldname: data.fieldname,
        filename: data.filename,
        mimetype: data.mimetype,
        encoding: data.encoding,
        filepath: tempPath,
        size: buffer.length,
      };

      // Upload and process
      const result = await mediaService.uploadMedia(userId, uploadedFile, type);

      return reply.status(201).send({
        success: true,
        data: result,
      });
    }
  );

  // ==================== GET ====================

  /**
   * GET /media
   * Get user's media files
   */
  fastify.get(
    '/',
    {
      schema: {
        tags: ['Media'],
        summary: 'Get user media',
        querystring: {
          type: 'object',
          properties: {
            cursor: { type: 'string' },
            limit: { type: 'number', minimum: 1, maximum: 50 },
            type: { type: 'string', enum: ['image', 'video', 'voice', 'file'] },
            status: { type: 'string', enum: ['uploading', 'processing', 'ready', 'failed'] },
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
      preHandler: validateQuery(getMediaQuerySchema),
    },
    async (request, reply) => {
      const userId = (request.user as { userId: string }).userId;
      const query = request.query as {
        cursor?: string;
        limit?: number;
        type?: MediaType;
        status?: string;
      };

      const result = await mediaService.getUserMedia(userId, query as any);

      return reply.send({
        success: true,
        data: result.media,
        pagination: result.pagination,
      });
    }
  );

  /**
   * GET /media/:id
   * Get single media file
   */
  fastify.get(
    '/:id',
    {
      schema: {
        tags: ['Media'],
        summary: 'Get media by ID',
        params: {
          type: 'object',
          properties: {
            id: { type: 'string' },
          },
          required: ['id'],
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
      preHandler: validateParams(mediaIdParamsSchema),
    },
    async (request, reply) => {
      const userId = (request.user as { userId: string }).userId;
      const { id } = request.params as { id: string };

      const media = await mediaService.getMedia(id, userId);

      return reply.send({
        success: true,
        data: media,
      });
    }
  );

  // ==================== DELETE ====================

  /**
   * DELETE /media/:id
   * Delete a media file
   */
  fastify.delete(
    '/:id',
    {
      schema: {
        tags: ['Media'],
        summary: 'Delete media',
        params: {
          type: 'object',
          properties: {
            id: { type: 'string' },
          },
          required: ['id'],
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
      preHandler: validateParams(mediaIdParamsSchema),
    },
    async (request, reply) => {
      const userId = (request.user as { userId: string }).userId;
      const { id } = request.params as { id: string };

      await mediaService.deleteMedia(id, userId);

      return reply.send({ success: true });
    }
  );

  // ==================== VALIDATION ====================

  /**
   * POST /media/validate
   * Validate media IDs for use
   */
  fastify.post(
    '/validate',
    {
      schema: {
        tags: ['Media'],
        summary: 'Validate media IDs',
        body: {
          type: 'object',
          properties: {
            mediaIds: { type: 'array', items: { type: 'string' } },
            expectedType: { type: 'string', enum: ['image', 'video', 'voice', 'file'] },
          },
          required: ['mediaIds'],
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  valid: { type: 'boolean' },
                  owned: { type: 'boolean' },
                  ready: { type: 'boolean' },
                },
              },
            },
          },
        },
      },
      preHandler: validateBody(validateMediaSchema),
    },
    async (request, reply) => {
      const userId = (request.user as { userId: string }).userId;
      const { mediaIds } = request.body as { mediaIds: string[] };

      const owned = await mediaService.validateOwnership(mediaIds, userId);
      const ready = await mediaService.validateReady(mediaIds);

      return reply.send({
        success: true,
        data: {
          valid: owned && ready,
          owned,
          ready,
        },
      });
    }
  );

  // ==================== BULK DELETE ====================

  /**
   * POST /media/delete-bulk
   * Delete multiple media files
   */
  fastify.post(
    '/delete-bulk',
    {
      schema: {
        tags: ['Media'],
        summary: 'Delete multiple media files',
        body: {
          type: 'object',
          properties: {
            mediaIds: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 10 },
          },
          required: ['mediaIds'],
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  deletedCount: { type: 'number' },
                },
              },
            },
          },
        },
      },
      preHandler: validateBody(bulkMediaIdsSchema),
    },
    async (request, reply) => {
      const userId = (request.user as { userId: string }).userId;
      const { mediaIds } = request.body as { mediaIds: string[] };

      let deletedCount = 0;
      for (const mediaId of mediaIds) {
        try {
          await mediaService.deleteMedia(mediaId, userId);
          deletedCount++;
        } catch {
          // Continue with other deletions
        }
      }

      return reply.send({
        success: true,
        data: { deletedCount },
      });
    }
  );
};
