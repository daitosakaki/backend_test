// backend/src/modules/media/media.types.ts

/**
 * Media Module Types
 * File upload, processing, and storage type definitions
 */

import { Types } from 'mongoose';

// ==================== MEDIA TYPES ====================

export type MediaType = 'image' | 'video' | 'voice' | 'file';

export type MediaStatus = 'uploading' | 'processing' | 'ready' | 'failed';

export type ImageFormat = 'jpeg' | 'png' | 'webp' | 'avif' | 'gif';

export type VideoQuality = '360p' | '480p' | '720p' | '1080p';

// ==================== MEDIA INTERFACES ====================

export interface MediaDimensions {
  width: number;
  height: number;
}

export interface MediaMetadata {
  mimeType: string;
  size: number;
  width?: number;
  height?: number;
  duration?: number; // Video/voice duration in seconds
  blurhash?: string;
  aspectRatio?: number;
  format?: string;
  codec?: string;
  bitrate?: number;
  frameRate?: number;
}

export interface MediaVariant {
  quality: string;
  url: string;
  width?: number;
  height?: number;
  size?: number;
}

export interface IMedia {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  type: MediaType;
  status: MediaStatus;
  
  // Original file
  originalUrl: string;
  originalFilename: string;
  
  // Processed files
  url?: string;
  thumbnailUrl?: string;
  variants?: MediaVariant[];
  
  // Metadata
  metadata: MediaMetadata;
  
  // Processing
  processingError?: string;
  processingAttempts: number;
  processedAt?: Date;
  
  // Usage tracking
  usedIn?: {
    type: 'post' | 'message' | 'profile' | 'listing';
    id: Types.ObjectId;
  };
  
  // Timestamps
  expiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== UPLOAD TYPES ====================

export interface UploadOptions {
  maxSize?: number;
  allowedMimeTypes?: string[];
  generateThumbnail?: boolean;
  generateBlurhash?: boolean;
  resize?: ImageResizeOptions;
}

export interface ImageResizeOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  format?: ImageFormat;
  fit?: 'cover' | 'contain' | 'fill' | 'inside' | 'outside';
}

export interface VideoProcessingOptions {
  qualities?: VideoQuality[];
  generateThumbnail?: boolean;
  thumbnailTime?: number; // Seconds
  maxDuration?: number;
}

export interface UploadedFile {
  fieldname: string;
  filename: string;
  mimetype: string;
  encoding: string;
  filepath: string;
  size: number;
}

// ==================== PROCESSING TYPES ====================

export interface ImageProcessingResult {
  url: string;
  thumbnailUrl?: string;
  blurhash?: string;
  width: number;
  height: number;
  size: number;
  format: string;
}

export interface VideoProcessingResult {
  url: string;
  thumbnailUrl?: string;
  variants: MediaVariant[];
  duration: number;
  width: number;
  height: number;
}

export interface ProcessingJob {
  mediaId: string;
  type: MediaType;
  originalUrl: string;
  options?: ImageResizeOptions | VideoProcessingOptions;
}

// ==================== STORAGE TYPES ====================

export interface StorageUploadResult {
  url: string;
  bucket: string;
  path: string;
  size: number;
  contentType: string;
}

export interface StorageConfig {
  bucket: string;
  projectId?: string;
  keyFilename?: string;
  basePath?: string;
  cdnBaseUrl?: string;
}

// ==================== DTO TYPES ====================

export interface UploadMediaDto {
  type: MediaType;
  file: UploadedFile;
  usedIn?: {
    type: 'post' | 'message' | 'profile' | 'listing';
    id: string;
  };
}

export interface UpdateMediaUsageDto {
  usedIn: {
    type: 'post' | 'message' | 'profile' | 'listing';
    id: string;
  };
}

// ==================== RESPONSE TYPES ====================

export interface MediaResponse {
  id: string;
  type: MediaType;
  status: MediaStatus;
  url?: string;
  thumbnailUrl?: string;
  mimeType: string;
  size: number;
  width?: number;
  height?: number;
  duration?: number;
  blurhash?: string;
  createdAt: string;
}

export interface UploadResponse {
  id: string;
  status: MediaStatus;
  url?: string;
  thumbnailUrl?: string;
  type: MediaType;
  mimeType: string;
  size: number;
  width?: number;
  height?: number;
  blurhash?: string;
}

// ==================== CONSTANTS ====================

export const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/avif',
];

export const ALLOWED_VIDEO_TYPES = [
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-msvideo',
];

export const ALLOWED_VOICE_TYPES = [
  'audio/mpeg',
  'audio/mp4',
  'audio/aac',
  'audio/ogg',
  'audio/webm',
  'audio/wav',
];

export const ALLOWED_FILE_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/csv',
];

export const MAX_FILE_SIZES = {
  image: 10 * 1024 * 1024, // 10MB
  video: 100 * 1024 * 1024, // 100MB
  voice: 10 * 1024 * 1024, // 10MB
  file: 50 * 1024 * 1024, // 50MB
};

export const IMAGE_SIZES = {
  thumbnail: { width: 200, height: 200 },
  small: { width: 480, height: 480 },
  medium: { width: 720, height: 720 },
  large: { width: 1080, height: 1080 },
  xlarge: { width: 1920, height: 1920 },
};

export const VIDEO_QUALITIES: Record<VideoQuality, { width: number; height: number; bitrate: string }> = {
  '360p': { width: 640, height: 360, bitrate: '800k' },
  '480p': { width: 854, height: 480, bitrate: '1500k' },
  '720p': { width: 1280, height: 720, bitrate: '3000k' },
  '1080p': { width: 1920, height: 1080, bitrate: '6000k' },
};
