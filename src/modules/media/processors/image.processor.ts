// backend/src/modules/media/processors/image.processor.ts

/**
 * Image Processor
 * Sharp-based image processing with resize, compress, and blurhash
 */

import sharp from 'sharp';
// @ts-ignore - blurhash doesn't have type definitions
import { encode } from 'blurhash';
import { readFile, writeFile, unlink } from 'fs/promises';
import { randomUUID } from 'crypto';
import path from 'path';
import os from 'os';
import {
  ImageResizeOptions,
  ImageProcessingResult,
  MediaDimensions,
  IMAGE_SIZES,
} from '../media.types.js';

// ==================== TYPES ====================

interface ProcessedImage {
  buffer: Buffer;
  width: number;
  height: number;
  size: number;
  format: string;
}

interface ThumbnailResult {
  buffer: Buffer;
  width: number;
  height: number;
}

// ==================== PROCESSOR ====================

export class ImageProcessor {
  private defaultQuality = 80;
  private defaultFormat: 'jpeg' | 'webp' = 'webp';

  // ==================== PROCESS IMAGE ====================

  /**
   * Process an image with resize and optimization
   */
  async processImage(
    input: Buffer | string,
    options: ImageResizeOptions = {}
  ): Promise<ProcessedImage> {
    const {
      maxWidth = IMAGE_SIZES.large.width,
      maxHeight = IMAGE_SIZES.large.height,
      quality = this.defaultQuality,
      format = this.defaultFormat,
      fit = 'inside',
    } = options;

    // Read input
    const inputBuffer = typeof input === 'string' ? await readFile(input) : input;

    // Get original metadata
    const metadata = await sharp(inputBuffer).metadata();

    // Check if resize is needed
    const needsResize =
      (metadata.width && metadata.width > maxWidth) ||
      (metadata.height && metadata.height > maxHeight);

    // Build sharp pipeline
    let pipeline = sharp(inputBuffer);

    // Resize if needed
    if (needsResize) {
      pipeline = pipeline.resize({
        width: maxWidth,
        height: maxHeight,
        fit,
        withoutEnlargement: true,
      });
    }

    // Auto-rotate based on EXIF
    pipeline = pipeline.rotate();

    // Convert to target format
    switch (format) {
      case 'jpeg':
        pipeline = pipeline.jpeg({ quality, progressive: true });
        break;
      case 'png':
        pipeline = pipeline.png({ quality, compressionLevel: 9 });
        break;
      case 'webp':
        pipeline = pipeline.webp({ quality, effort: 4 });
        break;
      case 'avif':
        pipeline = pipeline.avif({ quality, effort: 4 });
        break;
    }

    // Process
    const outputBuffer = await pipeline.toBuffer({ resolveWithObject: true });

    return {
      buffer: outputBuffer.data,
      width: outputBuffer.info.width,
      height: outputBuffer.info.height,
      size: outputBuffer.info.size,
      format: outputBuffer.info.format,
    };
  }

  // ==================== THUMBNAIL ====================

  /**
   * Generate a thumbnail
   */
  async generateThumbnail(
    input: Buffer | string,
    options: {
      width?: number;
      height?: number;
      quality?: number;
      format?: 'jpeg' | 'webp';
    } = {}
  ): Promise<ThumbnailResult> {
    const {
      width = IMAGE_SIZES.thumbnail.width,
      height = IMAGE_SIZES.thumbnail.height,
      quality = 70,
      format = 'webp',
    } = options;

    const inputBuffer = typeof input === 'string' ? await readFile(input) : input;

    let pipeline = sharp(inputBuffer)
      .resize({
        width,
        height,
        fit: 'cover',
        position: 'centre',
      })
      .rotate();

    if (format === 'jpeg') {
      pipeline = pipeline.jpeg({ quality, progressive: true });
    } else {
      pipeline = pipeline.webp({ quality });
    }

    const outputBuffer = await pipeline.toBuffer({ resolveWithObject: true });

    return {
      buffer: outputBuffer.data,
      width: outputBuffer.info.width,
      height: outputBuffer.info.height,
    };
  }

  // ==================== BLURHASH ====================

  /**
   * Generate a blurhash for an image
   */
  async generateBlurhash(
    input: Buffer | string,
    options: {
      componentX?: number;
      componentY?: number;
    } = {}
  ): Promise<string> {
    const { componentX = 4, componentY = 3 } = options;

    const inputBuffer = typeof input === 'string' ? await readFile(input) : input;

    // Resize to small size for faster processing
    const { data, info } = await sharp(inputBuffer)
      .resize(32, 32, { fit: 'inside' })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    // Generate blurhash
    const blurhash = encode(
      new Uint8ClampedArray(data),
      info.width,
      info.height,
      componentX,
      componentY
    );

    return blurhash;
  }

  // ==================== METADATA ====================

  /**
   * Get image metadata
   */
  async getMetadata(input: Buffer | string): Promise<{
    width: number;
    height: number;
    format: string;
    size: number;
    hasAlpha: boolean;
    orientation?: number;
  }> {
    const inputBuffer = typeof input === 'string' ? await readFile(input) : input;
    const metadata = await sharp(inputBuffer).metadata();

    return {
      width: metadata.width || 0,
      height: metadata.height || 0,
      format: metadata.format || 'unknown',
      size: inputBuffer.length,
      hasAlpha: metadata.hasAlpha || false,
      orientation: metadata.orientation,
    };
  }

  /**
   * Get image dimensions
   */
  async getDimensions(input: Buffer | string): Promise<MediaDimensions> {
    const metadata = await this.getMetadata(input);
    return {
      width: metadata.width,
      height: metadata.height,
    };
  }

  // ==================== VARIANTS ====================

  /**
   * Generate multiple size variants
   */
  async generateVariants(
    input: Buffer | string,
    sizes: Array<{ name: string; width: number; height: number }>
  ): Promise<Map<string, ProcessedImage>> {
    const results = new Map<string, ProcessedImage>();

    for (const size of sizes) {
      const processed = await this.processImage(input, {
        maxWidth: size.width,
        maxHeight: size.height,
        fit: 'inside',
      });

      results.set(size.name, processed);
    }

    return results;
  }

  // ==================== UTILITIES ====================

  /**
   * Convert image format
   */
  async convert(
    input: Buffer | string,
    format: 'jpeg' | 'png' | 'webp' | 'avif',
    quality = 80
  ): Promise<Buffer> {
    const inputBuffer = typeof input === 'string' ? await readFile(input) : input;

    let pipeline = sharp(inputBuffer);

    switch (format) {
      case 'jpeg':
        pipeline = pipeline.jpeg({ quality, progressive: true });
        break;
      case 'png':
        pipeline = pipeline.png({ quality });
        break;
      case 'webp':
        pipeline = pipeline.webp({ quality });
        break;
      case 'avif':
        pipeline = pipeline.avif({ quality });
        break;
    }

    return pipeline.toBuffer();
  }

  /**
   * Crop image
   */
  async crop(
    input: Buffer | string,
    options: {
      left: number;
      top: number;
      width: number;
      height: number;
    }
  ): Promise<Buffer> {
    const inputBuffer = typeof input === 'string' ? await readFile(input) : input;

    return sharp(inputBuffer)
      .extract(options)
      .toBuffer();
  }

  /**
   * Rotate image
   */
  async rotate(
    input: Buffer | string,
    angle: number,
    background = { r: 255, g: 255, b: 255, alpha: 1 }
  ): Promise<Buffer> {
    const inputBuffer = typeof input === 'string' ? await readFile(input) : input;

    return sharp(inputBuffer)
      .rotate(angle, { background })
      .toBuffer();
  }

  /**
   * Add watermark
   */
  async addWatermark(
    input: Buffer | string,
    watermark: Buffer | string,
    options: {
      position?: 'center' | 'northwest' | 'northeast' | 'southwest' | 'southeast';
      opacity?: number;
    } = {}
  ): Promise<Buffer> {
    const { position = 'southeast', opacity = 0.5 } = options;

    const inputBuffer = typeof input === 'string' ? await readFile(input) : input;
    const watermarkBuffer = typeof watermark === 'string' ? await readFile(watermark) : watermark;

    // Get input dimensions
    const metadata = await sharp(inputBuffer).metadata();
    const inputWidth = metadata.width || 0;
    const inputHeight = metadata.height || 0;

    // Process watermark
    const watermarkResized = await sharp(watermarkBuffer)
      .resize({
        width: Math.floor(inputWidth * 0.2),
        fit: 'inside',
      })
      .ensureAlpha()
      .toBuffer();

    // Calculate position
    const gravity = this.positionToGravity(position);

    return sharp(inputBuffer)
      .composite([
        {
          input: watermarkResized,
          gravity,
          blend: 'over',
        },
      ])
      .toBuffer();
  }

  /**
   * Validate image file
   */
  async isValidImage(input: Buffer | string): Promise<boolean> {
    try {
      const inputBuffer = typeof input === 'string' ? await readFile(input) : input;
      const metadata = await sharp(inputBuffer).metadata();
      return !!metadata.format && !!metadata.width && !!metadata.height;
    } catch {
      return false;
    }
  }

  // ==================== HELPERS ====================

  private positionToGravity(
    position: 'center' | 'northwest' | 'northeast' | 'southwest' | 'southeast'
  ): sharp.Gravity {
    const gravityMap: Record<string, sharp.Gravity> = {
      center: 'center',
      northwest: 'northwest',
      northeast: 'northeast',
      southwest: 'southwest',
      southeast: 'southeast',
    };
    return gravityMap[position] || 'southeast';
  }
}

// Singleton pattern removed - use constructor injection
