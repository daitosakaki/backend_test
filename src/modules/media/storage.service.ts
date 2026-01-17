// backend/src/modules/media/storage.service.ts

/**
 * Storage Service
 * Google Cloud Storage (GCS) integration for media files
 */

import { Storage, Bucket, File } from '@google-cloud/storage';
import { createReadStream, createWriteStream } from 'fs';
import { unlink, stat } from 'fs/promises';
import { pipeline } from 'stream/promises';
import { randomUUID } from 'crypto';
import path from 'path';
import { env } from '../../config/env.js';
import { StorageConfig, StorageUploadResult, MediaType } from './media.types.js';

// ==================== CONSTANTS ====================

const CONTENT_TYPES: Record<string, string> = {
  // Images
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  // Videos
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.avi': 'video/x-msvideo',
  // Audio
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  // Documents
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.txt': 'text/plain',
  '.csv': 'text/csv',
};

const FOLDER_PREFIXES: Record<MediaType, string> = {
  image: 'images',
  video: 'videos',
  voice: 'voice',
  file: 'files',
};

// ==================== SERVICE ====================

export class StorageService {
  private storage: Storage;
  private bucket: Bucket;
  private config: StorageConfig;

  constructor(config?: Partial<StorageConfig>) {
    this.config = {
      bucket: config?.bucket || env.GCS_BUCKET || 'media-bucket',
      projectId: config?.projectId || env.GCP_PROJECT_ID,
      keyFilename: config?.keyFilename || env.GCS_KEY_FILE,
      basePath: config?.basePath || '',
      cdnBaseUrl: config?.cdnBaseUrl || env.CDN_BASE_URL,
    };

    // Initialize GCS client
    const storageOptions: { projectId?: string; keyFilename?: string } = {};

    if (this.config.projectId) {
      storageOptions.projectId = this.config.projectId;
    }

    if (this.config.keyFilename) {
      storageOptions.keyFilename = this.config.keyFilename;
    }

    this.storage = new Storage(storageOptions);
    this.bucket = this.storage.bucket(this.config.bucket);
  }

  // ==================== UPLOAD ====================

  /**
   * Upload a file from local path to GCS
   */
  async uploadFile(
    localPath: string,
    mediaType: MediaType,
    options?: {
      filename?: string;
      contentType?: string;
      metadata?: Record<string, string>;
      public?: boolean;
    }
  ): Promise<StorageUploadResult> {
    const ext = path.extname(localPath).toLowerCase();
    const filename = options?.filename || `${randomUUID()}${ext}`;
    const folder = FOLDER_PREFIXES[mediaType];
    const destination = this.buildPath(folder, filename);
    const contentType = options?.contentType || CONTENT_TYPES[ext] || 'application/octet-stream';

    const file = this.bucket.file(destination);

    // Get file size
    const stats = await stat(localPath);

    // Upload with streaming
    await pipeline(
      createReadStream(localPath),
      file.createWriteStream({
        resumable: false,
        contentType,
        metadata: {
          cacheControl: 'public, max-age=31536000', // 1 year
          ...options?.metadata,
        },
      })
    );

    // Make public if needed
    if (options?.public !== false) {
      await file.makePublic();
    }

    const url = this.getPublicUrl(destination);

    return {
      url,
      bucket: this.config.bucket,
      path: destination,
      size: stats.size,
      contentType,
    };
  }

  /**
   * Upload a buffer to GCS
   */
  async uploadBuffer(
    buffer: Buffer,
    mediaType: MediaType,
    options: {
      filename: string;
      contentType: string;
      metadata?: Record<string, string>;
      public?: boolean;
    }
  ): Promise<StorageUploadResult> {
    const folder = FOLDER_PREFIXES[mediaType];
    const destination = this.buildPath(folder, options.filename);

    const file = this.bucket.file(destination);

    await file.save(buffer, {
      resumable: false,
      contentType: options.contentType,
      metadata: {
        cacheControl: 'public, max-age=31536000',
        ...options.metadata,
      },
    });

    if (options.public !== false) {
      await file.makePublic();
    }

    const url = this.getPublicUrl(destination);

    return {
      url,
      bucket: this.config.bucket,
      path: destination,
      size: buffer.length,
      contentType: options.contentType,
    };
  }

  /**
   * Upload a stream to GCS
   */
  async uploadStream(
    stream: NodeJS.ReadableStream,
    mediaType: MediaType,
    options: {
      filename: string;
      contentType: string;
      metadata?: Record<string, string>;
      public?: boolean;
    }
  ): Promise<StorageUploadResult> {
    const folder = FOLDER_PREFIXES[mediaType];
    const destination = this.buildPath(folder, options.filename);

    const file = this.bucket.file(destination);

    await pipeline(
      stream,
      file.createWriteStream({
        resumable: false,
        contentType: options.contentType,
        metadata: {
          cacheControl: 'public, max-age=31536000',
          ...options.metadata,
        },
      })
    );

    if (options.public !== false) {
      await file.makePublic();
    }

    // Get file metadata for size
    const [metadata] = await file.getMetadata();

    const url = this.getPublicUrl(destination);

    return {
      url,
      bucket: this.config.bucket,
      path: destination,
      size: Number(metadata.size) || 0,
      contentType: options.contentType,
    };
  }

  // ==================== DOWNLOAD ====================

  /**
   * Download a file from GCS to local path
   */
  async downloadFile(gcsPath: string, localPath: string): Promise<void> {
    const file = this.bucket.file(gcsPath);

    await pipeline(
      file.createReadStream(),
      createWriteStream(localPath)
    );
  }

  /**
   * Download a file as buffer
   */
  async downloadBuffer(gcsPath: string): Promise<Buffer> {
    const file = this.bucket.file(gcsPath);
    const [buffer] = await file.download();
    return buffer;
  }

  /**
   * Get a readable stream for a file
   */
  getReadStream(gcsPath: string): NodeJS.ReadableStream {
    return this.bucket.file(gcsPath).createReadStream();
  }

  // ==================== DELETE ====================

  /**
   * Delete a file from GCS
   */
  async deleteFile(gcsPath: string): Promise<void> {
    const file = this.bucket.file(gcsPath);

    try {
      await file.delete();
    } catch (error: any) {
      // Ignore if file doesn't exist
      if (error.code !== 404) {
        throw error;
      }
    }
  }

  /**
   * Delete multiple files
   */
  async deleteFiles(gcsPaths: string[]): Promise<void> {
    await Promise.all(gcsPaths.map((path) => this.deleteFile(path)));
  }

  /**
   * Delete files by prefix (folder)
   */
  async deleteByPrefix(prefix: string): Promise<number> {
    const [files] = await this.bucket.getFiles({ prefix });
    await Promise.all(files.map((file) => file.delete()));
    return files.length;
  }

  // ==================== UTILITIES ====================

  /**
   * Check if a file exists
   */
  async exists(gcsPath: string): Promise<boolean> {
    const [exists] = await this.bucket.file(gcsPath).exists();
    return exists;
  }

  /**
   * Get file metadata
   */
  async getMetadata(gcsPath: string): Promise<{
    size: number;
    contentType: string;
    created: Date;
    updated: Date;
  }> {
    const [metadata] = await this.bucket.file(gcsPath).getMetadata();

    return {
      size: Number(metadata.size) || 0,
      contentType: metadata.contentType || 'application/octet-stream',
      created: new Date(metadata.timeCreated || Date.now()),
      updated: new Date(metadata.updated || Date.now()),
    };
  }

  /**
   * Generate a signed URL for temporary access
   */
  async getSignedUrl(
    gcsPath: string,
    expiresInMinutes = 60
  ): Promise<string> {
    const [url] = await this.bucket.file(gcsPath).getSignedUrl({
      action: 'read',
      expires: Date.now() + expiresInMinutes * 60 * 1000,
    });

    return url;
  }

  /**
   * Copy a file within GCS
   */
  async copyFile(sourcePath: string, destinationPath: string): Promise<void> {
    const sourceFile = this.bucket.file(sourcePath);
    const destinationFile = this.bucket.file(destinationPath);

    await sourceFile.copy(destinationFile);
  }

  /**
   * Move a file within GCS
   */
  async moveFile(sourcePath: string, destinationPath: string): Promise<void> {
    await this.copyFile(sourcePath, destinationPath);
    await this.deleteFile(sourcePath);
  }

  // ==================== HELPERS ====================

  /**
   * Build full GCS path
   */
  private buildPath(folder: string, filename: string): string {
    const parts = [this.config.basePath, folder, this.getDateFolder(), filename]
      .filter(Boolean);
    return parts.join('/');
  }

  /**
   * Get date-based folder (YYYY/MM/DD)
   */
  private getDateFolder(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}/${month}/${day}`;
  }

  /**
   * Get public URL for a file
   */
  private getPublicUrl(gcsPath: string): string {
    if (this.config.cdnBaseUrl) {
      return `${this.config.cdnBaseUrl}/${gcsPath}`;
    }
    return `https://storage.googleapis.com/${this.config.bucket}/${gcsPath}`;
  }

  /**
   * Extract GCS path from URL
   */
  extractPath(url: string): string | null {
    // CDN URL
    if (this.config.cdnBaseUrl && url.startsWith(this.config.cdnBaseUrl)) {
      return url.slice(this.config.cdnBaseUrl.length + 1);
    }

    // Direct GCS URL
    const gcsPrefix = `https://storage.googleapis.com/${this.config.bucket}/`;
    if (url.startsWith(gcsPrefix)) {
      return url.slice(gcsPrefix.length);
    }

    return null;
  }

  /**
   * Get content type from extension
   */
  getContentType(filename: string): string {
    const ext = path.extname(filename).toLowerCase();
    return CONTENT_TYPES[ext] || 'application/octet-stream';
  }
}

// Singleton pattern removed - use constructor injection
