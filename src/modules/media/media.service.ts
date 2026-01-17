// backend/src/modules/media/media.service.ts

/**
 * Media Service
 * File upload, processing, and management
 */

import { Types } from 'mongoose';
import { randomUUID } from 'crypto';
import path from 'path';
import { unlink, stat } from 'fs/promises';
import { Media, MediaDocument } from './media.model.js';
import { StorageService } from './storage.service.js';
import { ImageProcessor } from './processors/image.processor.js';
import { VideoProcessor } from './processors/video.processor.js';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import { emitter } from '../../shared/events/emitter.js';
import {
  MediaType,
  MediaStatus,
  UploadedFile,
  UploadOptions,
  MediaResponse,
  UploadResponse,
  ALLOWED_IMAGE_TYPES,
  ALLOWED_VIDEO_TYPES,
  ALLOWED_VOICE_TYPES,
  ALLOWED_FILE_TYPES,
  MAX_FILE_SIZES,
  IMAGE_SIZES,
} from './media.types.js';

// ==================== TYPES ====================

interface PaginatedMediaResult {
  media: MediaResponse[];
  pagination: {
    hasMore: boolean;
    nextCursor: string | null;
  };
}

// ==================== SERVICE ====================

export class MediaService {
  constructor(
    private storageService: StorageService,
    private imageProcessor: ImageProcessor,
    private videoProcessor: VideoProcessor
  ) {}

  // ==================== UPLOAD ====================

  /**
   * Upload and process media
   */
  async uploadMedia(
    userId: string,
    file: UploadedFile,
    type: MediaType,
    options?: UploadOptions
  ): Promise<UploadResponse> {
    // Validate file
    await this.validateFile(file, type);

    // Create media record
    const media = await Media.create({
      userId: new Types.ObjectId(userId),
      type,
      status: 'uploading',
      originalUrl: '',
      originalFilename: file.filename,
      metadata: {
        mimeType: file.mimetype,
        size: file.size,
      },
    });

    try {
      // Upload original file to storage
      const filename = `${media._id}_original${path.extname(file.filename)}`;
      const uploadResult = await this.storageService.uploadFile(file.filepath, type, {
        filename,
        contentType: file.mimetype,
      });

      // Update media with original URL
      media.originalUrl = uploadResult.url;
      media.status = 'processing';
      await media.save();

      // Process based on type
      let result: UploadResponse;

      switch (type) {
        case 'image':
          result = await this.processImage(media, file.filepath, options);
          break;
        case 'video':
          result = await this.processVideoAsync(media, file.filepath, options);
          break;
        case 'voice':
          result = await this.processVoice(media, file.filepath);
          break;
        case 'file':
          result = await this.processFile(media, uploadResult.url);
          break;
        default:
          throw new Error(`Unsupported media type: ${type}`);
      }

      // Cleanup temp file
      await this.cleanupTempFile(file.filepath);

      return result;
    } catch (error) {
      // Mark as failed
      await media.markAsFailed((error as Error).message);

      // Cleanup temp file
      await this.cleanupTempFile(file.filepath);

      throw error;
    }
  }

  // ==================== PROCESS IMAGE ====================

  /**
   * Process uploaded image
   */
  private async processImage(
    media: MediaDocument,
    filepath: string,
    options?: UploadOptions
  ): Promise<UploadResponse> {
    // Get image metadata
    const imageMetadata = await this.imageProcessor.getMetadata(filepath);

    // Process main image
    const processed = await this.imageProcessor.processImage(filepath, {
      maxWidth: options?.resize?.maxWidth || IMAGE_SIZES.xlarge.width,
      maxHeight: options?.resize?.maxHeight || IMAGE_SIZES.xlarge.height,
      quality: options?.resize?.quality || 85,
      format: 'webp',
    });

    // Upload processed image
    const processedFilename = `${media._id}.webp`;
    const processedResult = await this.storageService.uploadBuffer(
      processed.buffer,
      'image',
      {
        filename: processedFilename,
        contentType: 'image/webp',
      }
    );

    // Generate thumbnail
    let thumbnailUrl: string | undefined;
    if (options?.generateThumbnail !== false) {
      const thumbnail = await this.imageProcessor.generateThumbnail(filepath);
      const thumbFilename = `${media._id}_thumb.webp`;
      const thumbResult = await this.storageService.uploadBuffer(
        thumbnail.buffer,
        'image',
        {
          filename: thumbFilename,
          contentType: 'image/webp',
        }
      );
      thumbnailUrl = thumbResult.url;
    }

    // Generate blurhash
    let blurhash: string | undefined;
    if (options?.generateBlurhash !== false) {
      blurhash = await this.imageProcessor.generateBlurhash(filepath);
    }

    // Update media record
    media.status = 'ready';
    media.url = processedResult.url;
    media.thumbnailUrl = thumbnailUrl;
    media.metadata = {
      ...media.metadata,
      width: processed.width,
      height: processed.height,
      size: processed.size,
      blurhash,
      format: 'webp',
      aspectRatio: processed.width / processed.height,
    };
    media.processedAt = new Date();
    media.expiresAt = undefined;
    await media.save();

    // Emit event
    emitter.emit('media.processed', { mediaId: media._id.toString() });

    return this.formatUploadResponse(media);
  }

  // ==================== PROCESS VIDEO ====================

  /**
   * Queue video for async processing
   */
  private async processVideoAsync(
    media: MediaDocument,
    filepath: string,
    options?: UploadOptions
  ): Promise<UploadResponse> {
    // Get video metadata
    const videoMetadata = await this.videoProcessor.getMetadata(filepath);

    // Update media with metadata
    media.metadata = {
      ...media.metadata,
      width: videoMetadata.width,
      height: videoMetadata.height,
      duration: videoMetadata.duration,
      codec: videoMetadata.codec,
      bitrate: videoMetadata.bitrate,
      frameRate: videoMetadata.frameRate,
    };
    await media.save();

    // Emit event for async processing
    emitter.emit('media.videoQueued', {
      mediaId: media._id.toString(),
      filepath,
      originalUrl: media.originalUrl,
    });

    return this.formatUploadResponse(media);
  }

  /**
   * Process video (called by worker)
   */
  async processVideoJob(mediaId: string, filepath: string): Promise<void> {
    const media = await Media.findById(mediaId);
    if (!media) {
      throw new Error(`Media not found: ${mediaId}`);
    }

    try {
      // Process video
      const result = await this.videoProcessor.processVideo(filepath, {
        qualities: ['720p', '480p'],
        generateThumbnail: true,
      });

      // Upload processed video
      const processedFilename = `${media._id}.mp4`;
      const processedResult = await this.storageService.uploadFile(
        result.url,
        'video',
        {
          filename: processedFilename,
          contentType: 'video/mp4',
        }
      );

      // Upload thumbnail
      let thumbnailUrl: string | undefined;
      if (result.thumbnailUrl) {
        const thumbFilename = `${media._id}_thumb.jpg`;
        const thumbResult = await this.storageService.uploadFile(
          result.thumbnailUrl,
          'video',
          {
            filename: thumbFilename,
            contentType: 'image/jpeg',
          }
        );
        thumbnailUrl = thumbResult.url;
      }

      // Upload variants
      const uploadedVariants = await Promise.all(
        result.variants.map(async (variant) => {
          const variantFilename = `${media._id}_${variant.quality}.mp4`;
          const variantResult = await this.storageService.uploadFile(
            variant.url,
            'video',
            {
              filename: variantFilename,
              contentType: 'video/mp4',
            }
          );
          return {
            ...variant,
            url: variantResult.url,
          };
        })
      );

      // Update media record
      media.status = 'ready';
      media.url = processedResult.url;
      media.thumbnailUrl = thumbnailUrl;
      media.variants = uploadedVariants;
      media.metadata = {
        ...media.metadata,
        width: result.width,
        height: result.height,
        duration: result.duration,
      };
      media.processedAt = new Date();
      media.expiresAt = undefined;
      await media.save();

      // Cleanup temp files
      await this.videoProcessor.cleanup([
        result.url,
        result.thumbnailUrl || '',
        ...result.variants.map((v) => v.url),
      ]);

      // Emit event
      emitter.emit('media.processed', { mediaId: media._id.toString() });
    } catch (error) {
      await media.markAsFailed((error as Error).message);
      throw error;
    }
  }

  // ==================== PROCESS VOICE ====================

  /**
   * Process voice message
   */
  private async processVoice(
    media: MediaDocument,
    filepath: string
  ): Promise<UploadResponse> {
    // Get duration using video processor
    const duration = await this.videoProcessor.getDuration(filepath);

    // Upload (voice files are typically small, no transcoding needed)
    const filename = `${media._id}${path.extname(filepath)}`;
    const uploadResult = await this.storageService.uploadFile(filepath, 'voice', {
      filename,
      contentType: media.metadata.mimeType,
    });

    // Update media record
    media.status = 'ready';
    media.url = uploadResult.url;
    media.metadata = {
      ...media.metadata,
      duration,
    };
    media.processedAt = new Date();
    media.expiresAt = undefined;
    await media.save();

    return this.formatUploadResponse(media);
  }

  // ==================== PROCESS FILE ====================

  /**
   * Process generic file (no processing, just storage)
   */
  private async processFile(
    media: MediaDocument,
    url: string
  ): Promise<UploadResponse> {
    // Update media record
    media.status = 'ready';
    media.url = url;
    media.processedAt = new Date();
    media.expiresAt = undefined;
    await media.save();

    return this.formatUploadResponse(media);
  }

  // ==================== GET ====================

  /**
   * Get media by ID
   */
  async getMedia(mediaId: string, userId?: string): Promise<MediaResponse> {
    const query: Record<string, unknown> = {
      _id: new Types.ObjectId(mediaId),
    };

    if (userId) {
      query.userId = new Types.ObjectId(userId);
    }

    const media = await Media.findOne(query);

    if (!media) {
      throw AppError.notFound('Media', ERROR_CODES.NOT_FOUND);
    }

    return this.formatMediaResponse(media);
  }

  /**
   * Get user's media with pagination
   */
  async getUserMedia(
    userId: string,
    options: {
      cursor?: string;
      limit?: number;
      type?: MediaType;
      status?: MediaStatus;
    } = {}
  ): Promise<PaginatedMediaResult> {
    const limit = options.limit || 20;

    const media = await Media.findByUser(userId, {
      limit,
      cursor: options.cursor,
      type: options.type,
      status: options.status,
    });

    const hasMore = media.length > limit;
    const resultMedia = hasMore ? media.slice(0, limit) : media;

    let nextCursor: string | null = null;
    if (hasMore && resultMedia.length > 0) {
      const lastItem = resultMedia[resultMedia.length - 1];
      nextCursor = Buffer.from(
        JSON.stringify({ createdAt: lastItem.createdAt.toISOString() })
      ).toString('base64url');
    }

    return {
      media: resultMedia.map((m) => this.formatMediaResponse(m)),
      pagination: {
        hasMore,
        nextCursor,
      },
    };
  }

  // ==================== DELETE ====================

  /**
   * Delete media
   */
  async deleteMedia(mediaId: string, userId: string): Promise<void> {
    const media = await Media.findOne({
      _id: new Types.ObjectId(mediaId),
      userId: new Types.ObjectId(userId),
    });

    if (!media) {
      throw AppError.notFound('Media', ERROR_CODES.NOT_FOUND);
    }

    // Delete from storage
    const pathsToDelete: string[] = [];

    if (media.originalUrl) {
      const originalPath = this.storageService.extractPath(media.originalUrl);
      if (originalPath) pathsToDelete.push(originalPath);
    }

    if (media.url) {
      const urlPath = this.storageService.extractPath(media.url);
      if (urlPath) pathsToDelete.push(urlPath);
    }

    if (media.thumbnailUrl) {
      const thumbPath = this.storageService.extractPath(media.thumbnailUrl);
      if (thumbPath) pathsToDelete.push(thumbPath);
    }

    if (media.variants) {
      for (const variant of media.variants) {
        const variantPath = this.storageService.extractPath(variant.url);
        if (variantPath) pathsToDelete.push(variantPath);
      }
    }

    await this.storageService.deleteFiles(pathsToDelete);

    // Delete from database
    await media.deleteOne();

    // Emit event
    emitter.emit('media.deleted', { mediaId: media._id.toString() });
  }

  // ==================== VALIDATION ====================

  /**
   * Validate uploaded file
   */
  private async validateFile(file: UploadedFile, type: MediaType): Promise<void> {
    // Check file size
    const maxSize = MAX_FILE_SIZES[type];
    if (file.size > maxSize) {
      throw AppError.badRequest(
        `File size exceeds limit of ${maxSize / 1024 / 1024}MB`,
        ERROR_CODES.FILE_TOO_LARGE
      );
    }

    // Check mime type
    const allowedTypes = this.getAllowedMimeTypes(type);
    if (!allowedTypes.includes(file.mimetype)) {
      throw AppError.badRequest(
        `Invalid file type. Allowed: ${allowedTypes.join(', ')}`,
        ERROR_CODES.INVALID_FILE_TYPE
      );
    }

    // Additional validation for images
    if (type === 'image') {
      const isValid = await this.imageProcessor.isValidImage(file.filepath);
      if (!isValid) {
        throw AppError.badRequest('Invalid image file', ERROR_CODES.INVALID_FILE_TYPE);
      }
    }

    // Additional validation for videos
    if (type === 'video') {
      const isValid = await this.videoProcessor.isValidVideo(file.filepath);
      if (!isValid) {
        throw AppError.badRequest('Invalid video file', ERROR_CODES.INVALID_FILE_TYPE);
      }
    }
  }

  /**
   * Validate media ownership
   */
  async validateOwnership(mediaIds: string[], userId: string): Promise<boolean> {
    return Media.validateOwnership(mediaIds, userId);
  }

  /**
   * Validate media ready for use
   */
  async validateReady(mediaIds: string[]): Promise<boolean> {
    const media = await Media.find({
      _id: { $in: mediaIds.map((id) => new Types.ObjectId(id)) },
      status: 'ready',
    });

    return media.length === mediaIds.length;
  }

  // ==================== HELPERS ====================

  private getAllowedMimeTypes(type: MediaType): string[] {
    switch (type) {
      case 'image':
        return ALLOWED_IMAGE_TYPES;
      case 'video':
        return ALLOWED_VIDEO_TYPES;
      case 'voice':
        return ALLOWED_VOICE_TYPES;
      case 'file':
        return ALLOWED_FILE_TYPES;
      default:
        return [];
    }
  }

  private async cleanupTempFile(filepath: string): Promise<void> {
    try {
      await unlink(filepath);
    } catch {
      // Ignore errors
    }
  }

  private formatMediaResponse(media: MediaDocument): MediaResponse {
    return {
      id: media._id.toString(),
      type: media.type,
      status: media.status,
      url: media.url,
      thumbnailUrl: media.thumbnailUrl,
      mimeType: media.metadata.mimeType,
      size: media.metadata.size,
      width: media.metadata.width,
      height: media.metadata.height,
      duration: media.metadata.duration,
      blurhash: media.metadata.blurhash,
      createdAt: media.createdAt.toISOString(),
    };
  }

  private formatUploadResponse(media: MediaDocument): UploadResponse {
    return {
      id: media._id.toString(),
      status: media.status,
      url: media.url,
      thumbnailUrl: media.thumbnailUrl,
      type: media.type,
      mimeType: media.metadata.mimeType,
      size: media.metadata.size,
      width: media.metadata.width,
      height: media.metadata.height,
      blurhash: media.metadata.blurhash,
    };
  }
}

// Singleton pattern removed - use constructor injection
