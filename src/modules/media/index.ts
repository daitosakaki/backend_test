// backend/src/modules/media/index.ts

/**
 * Media Module
 * File upload, processing, and storage management
 *
 * Features:
 * - Multipart file upload
 * - Image processing (Sharp)
 *   - Resize and compress
 *   - Thumbnail generation
 *   - Blurhash generation
 *   - Format conversion (WebP, AVIF)
 *   - Watermark support
 * - Video processing (FFmpeg)
 *   - Transcoding (H.264/MP4)
 *   - Multiple quality variants
 *   - Thumbnail extraction
 *   - Duration/metadata extraction
 * - Voice message support
 * - Generic file uploads
 * - Google Cloud Storage integration
 * - CDN URL generation
 * - Processing status tracking
 * - Ownership validation
 * - TTL-based cleanup for unused uploads
 */

import { FastifyPluginAsync } from 'fastify';
import { mediaRoutes } from './media.routes.js';
import { StorageService } from './storage.service.js';
import { ImageProcessor } from './processors/image.processor.js';
import { VideoProcessor } from './processors/video.processor.js';
import { MediaService } from './media.service.js';

// ==================== MODULE PLUGIN ====================

export const mediaModule: FastifyPluginAsync = async (fastify) => {
  // Initialize services with dependency injection
  const storageService = new StorageService();
  const imageProcessor = new ImageProcessor();
  const videoProcessor = new VideoProcessor();
  const mediaService = new MediaService(storageService, imageProcessor, videoProcessor);

  // Decorate fastify instance with services
  fastify.decorate('mediaService', mediaService);
  fastify.decorate('storageService', storageService);

  // Register media routes
  await fastify.register(mediaRoutes);

  fastify.log.info('Media module registered');
};

// ==================== TYPE AUGMENTATION ====================

declare module 'fastify' {
  interface FastifyInstance {
    mediaService: MediaService;
    storageService: StorageService;
  }
}

// ==================== EXPORTS ====================

// Types
export * from './media.types.js';

// Schemas
export * from './media.schema.js';

// Models
export {
  Media,
  MediaDocument,
  MediaModel,
} from './media.model.js';

// Services
export { MediaService } from './media.service.js';
export { StorageService } from './storage.service.js';

// Processors
export { ImageProcessor } from './processors/image.processor.js';
export { VideoProcessor } from './processors/video.processor.js';
