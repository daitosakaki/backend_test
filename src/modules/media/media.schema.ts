// backend/src/modules/media/media.schema.ts

/**
 * Media Module Validation Schemas
 * Zod schemas for request validation
 */

import { z } from 'zod';
import { Types } from 'mongoose';

// ==================== HELPERS ====================

const objectIdSchema = z.string().refine(
  (val) => Types.ObjectId.isValid(val),
  { message: 'Invalid ObjectId format' }
);

// ==================== TYPE SCHEMAS ====================

export const mediaTypeSchema = z.enum(['image', 'video', 'voice', 'file']);

export const mediaStatusSchema = z.enum(['uploading', 'processing', 'ready', 'failed']);

export const usedInTypeSchema = z.enum(['post', 'message', 'profile', 'listing']);

// ==================== UPLOAD SCHEMAS ====================

export const uploadMediaSchema = z.object({
  type: mediaTypeSchema,
  usedInType: usedInTypeSchema.optional(),
  usedInId: objectIdSchema.optional(),
});

export const uploadQuerySchema = z.object({
  type: mediaTypeSchema.default('image'),
});

// ==================== MEDIA ID PARAMS ====================

export const mediaIdParamsSchema = z.object({
  id: objectIdSchema,
});

// ==================== UPDATE SCHEMAS ====================

export const updateMediaUsageSchema = z.object({
  usedIn: z.object({
    type: usedInTypeSchema,
    id: objectIdSchema,
  }),
});

// ==================== QUERY SCHEMAS ====================

export const getMediaQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(50).default(20),
  type: mediaTypeSchema.optional(),
  status: mediaStatusSchema.optional(),
});

// ==================== BULK OPERATIONS ====================

export const bulkMediaIdsSchema = z.object({
  mediaIds: z.array(objectIdSchema).min(1).max(10),
});

export const validateMediaSchema = z.object({
  mediaIds: z.array(objectIdSchema).min(1).max(10),
  expectedType: mediaTypeSchema.optional(),
});

// ==================== RESIZE OPTIONS ====================

export const imageResizeOptionsSchema = z.object({
  maxWidth: z.number().min(1).max(4096).optional(),
  maxHeight: z.number().min(1).max(4096).optional(),
  quality: z.number().min(1).max(100).optional(),
  format: z.enum(['jpeg', 'png', 'webp', 'avif']).optional(),
  fit: z.enum(['cover', 'contain', 'fill', 'inside', 'outside']).optional(),
});

export const videoProcessingOptionsSchema = z.object({
  qualities: z.array(z.enum(['360p', '480p', '720p', '1080p'])).optional(),
  generateThumbnail: z.boolean().optional(),
  thumbnailTime: z.number().min(0).optional(),
  maxDuration: z.number().min(1).optional(),
});

// ==================== TYPE EXPORTS ====================

export type UploadMediaInput = z.infer<typeof uploadMediaSchema>;
export type UploadQueryInput = z.infer<typeof uploadQuerySchema>;
export type MediaIdParams = z.infer<typeof mediaIdParamsSchema>;
export type UpdateMediaUsageInput = z.infer<typeof updateMediaUsageSchema>;
export type GetMediaQueryInput = z.infer<typeof getMediaQuerySchema>;
export type BulkMediaIdsInput = z.infer<typeof bulkMediaIdsSchema>;
export type ValidateMediaInput = z.infer<typeof validateMediaSchema>;
export type ImageResizeOptionsInput = z.infer<typeof imageResizeOptionsSchema>;
export type VideoProcessingOptionsInput = z.infer<typeof videoProcessingOptionsSchema>;
