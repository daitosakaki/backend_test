// backend/src/modules/media/processors/video.processor.ts

/**
 * Video Processor
 * FFmpeg-based video processing with transcoding, thumbnails, and variants
 */

import { spawn } from 'child_process';
import { readFile, writeFile, unlink, stat, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { randomUUID } from 'crypto';
import path from 'path';
import os from 'os';
import {
  VideoProcessingOptions,
  VideoProcessingResult,
  MediaVariant,
  VideoQuality,
  VIDEO_QUALITIES,
} from '../media.types.js';

// ==================== TYPES ====================

interface VideoMetadata {
  duration: number;
  width: number;
  height: number;
  bitrate: number;
  codec: string;
  frameRate: number;
  audioCodec?: string;
  audioBitrate?: number;
  audioChannels?: number;
}

interface TranscodeOptions {
  width?: number;
  height?: number;
  videoBitrate?: string;
  audioBitrate?: string;
  codec?: string;
  preset?: string;
  crf?: number;
}

// ==================== PROCESSOR ====================

export class VideoProcessor {
  private tempDir: string;

  constructor() {
    this.tempDir = path.join(os.tmpdir(), 'video-processing');
  }

  // ==================== PROCESS VIDEO ====================

  /**
   * Process a video with optional transcoding and variants
   */
  async processVideo(
    inputPath: string,
    options: VideoProcessingOptions = {}
  ): Promise<VideoProcessingResult> {
    const {
      qualities = ['720p'],
      generateThumbnail = true,
      thumbnailTime = 1,
      maxDuration,
    } = options;

    // Ensure temp directory exists
    await this.ensureTempDir();

    // Get video metadata
    const metadata = await this.getMetadata(inputPath);

    // Check duration limit
    if (maxDuration && metadata.duration > maxDuration) {
      throw new Error(`Video duration ${metadata.duration}s exceeds limit ${maxDuration}s`);
    }

    // Generate variants
    const variants: MediaVariant[] = [];
    let mainUrl = '';

    for (const quality of qualities) {
      const qualityConfig = VIDEO_QUALITIES[quality];
      
      // Skip if video is smaller than target quality
      if (metadata.width < qualityConfig.width && metadata.height < qualityConfig.height) {
        continue;
      }

      const outputFilename = `${randomUUID()}_${quality}.mp4`;
      const outputPath = path.join(this.tempDir, outputFilename);

      await this.transcode(inputPath, outputPath, {
        width: qualityConfig.width,
        height: qualityConfig.height,
        videoBitrate: qualityConfig.bitrate,
      });

      const stats = await stat(outputPath);

      variants.push({
        quality,
        url: outputPath, // Will be replaced with GCS URL after upload
        width: qualityConfig.width,
        height: qualityConfig.height,
        size: stats.size,
      });

      // Use highest quality as main
      if (!mainUrl) {
        mainUrl = outputPath;
      }
    }

    // Generate thumbnail
    let thumbnailUrl = '';
    if (generateThumbnail) {
      const thumbnailFilename = `${randomUUID()}_thumb.jpg`;
      const thumbnailPath = path.join(this.tempDir, thumbnailFilename);
      
      await this.generateThumbnail(inputPath, thumbnailPath, {
        time: Math.min(thumbnailTime, metadata.duration),
      });
      
      thumbnailUrl = thumbnailPath;
    }

    return {
      url: mainUrl,
      thumbnailUrl,
      variants,
      duration: metadata.duration,
      width: metadata.width,
      height: metadata.height,
    };
  }

  // ==================== TRANSCODE ====================

  /**
   * Transcode video to MP4 with H.264
   */
  async transcode(
    inputPath: string,
    outputPath: string,
    options: TranscodeOptions = {}
  ): Promise<void> {
    const {
      width,
      height,
      videoBitrate = '3000k',
      audioBitrate = '128k',
      codec = 'libx264',
      preset = 'medium',
      crf = 23,
    } = options;

    const args: string[] = [
      '-i', inputPath,
      '-c:v', codec,
      '-preset', preset,
      '-crf', String(crf),
      '-c:a', 'aac',
      '-b:a', audioBitrate,
      '-movflags', '+faststart', // Enable streaming
      '-y', // Overwrite output
    ];

    // Add video bitrate
    if (videoBitrate) {
      args.push('-b:v', videoBitrate);
    }

    // Add scale filter for resolution
    if (width && height) {
      // Scale to fit within dimensions while maintaining aspect ratio
      // -2 ensures even dimensions for h264
      args.push('-vf', `scale='min(${width},iw)':min'(${height},ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2`);
    }

    args.push(outputPath);

    await this.runFFmpeg(args);
  }

  // ==================== THUMBNAIL ====================

  /**
   * Generate a thumbnail from video
   */
  async generateThumbnail(
    inputPath: string,
    outputPath: string,
    options: {
      time?: number;
      width?: number;
      height?: number;
    } = {}
  ): Promise<void> {
    const { time = 1, width = 480, height = 270 } = options;

    const args: string[] = [
      '-i', inputPath,
      '-ss', String(time),
      '-vframes', '1',
      '-vf', `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
      '-q:v', '2', // JPEG quality (2-5 is good)
      '-y',
      outputPath,
    ];

    await this.runFFmpeg(args);
  }

  /**
   * Generate multiple thumbnails at intervals
   */
  async generateThumbnailSprite(
    inputPath: string,
    outputDir: string,
    options: {
      interval?: number; // Seconds between thumbnails
      count?: number; // Number of thumbnails
      width?: number;
      height?: number;
    } = {}
  ): Promise<string[]> {
    const { interval = 10, count = 10, width = 160, height = 90 } = options;

    const metadata = await this.getMetadata(inputPath);
    const duration = metadata.duration;
    const actualInterval = count ? duration / count : interval;

    const thumbnails: string[] = [];

    for (let i = 0; i < count; i++) {
      const time = i * actualInterval;
      const filename = `thumb_${String(i).padStart(3, '0')}.jpg`;
      const outputPath = path.join(outputDir, filename);

      await this.generateThumbnail(inputPath, outputPath, {
        time,
        width,
        height,
      });

      thumbnails.push(outputPath);
    }

    return thumbnails;
  }

  // ==================== METADATA ====================

  /**
   * Get video metadata using ffprobe
   */
  async getMetadata(inputPath: string): Promise<VideoMetadata> {
    const args = [
      '-v', 'quiet',
      '-print_format', 'json',
      '-show_format',
      '-show_streams',
      inputPath,
    ];

    const output = await this.runFFprobe(args);
    const data = JSON.parse(output);

    // Find video stream
    const videoStream = data.streams?.find((s: any) => s.codec_type === 'video');
    const audioStream = data.streams?.find((s: any) => s.codec_type === 'audio');
    const format = data.format;

    if (!videoStream) {
      throw new Error('No video stream found');
    }

    // Parse frame rate (e.g., "30/1" or "29.97")
    let frameRate = 30;
    if (videoStream.r_frame_rate) {
      const parts = videoStream.r_frame_rate.split('/');
      frameRate = parts.length === 2 
        ? Number(parts[0]) / Number(parts[1])
        : Number(parts[0]);
    }

    return {
      duration: Number(format?.duration) || 0,
      width: videoStream.width || 0,
      height: videoStream.height || 0,
      bitrate: Number(format?.bit_rate) || 0,
      codec: videoStream.codec_name || 'unknown',
      frameRate,
      audioCodec: audioStream?.codec_name,
      audioBitrate: audioStream?.bit_rate ? Number(audioStream.bit_rate) : undefined,
      audioChannels: audioStream?.channels,
    };
  }

  /**
   * Get video duration in seconds
   */
  async getDuration(inputPath: string): Promise<number> {
    const metadata = await this.getMetadata(inputPath);
    return metadata.duration;
  }

  // ==================== UTILITIES ====================

  /**
   * Extract audio from video
   */
  async extractAudio(
    inputPath: string,
    outputPath: string,
    options: {
      format?: 'mp3' | 'aac' | 'm4a';
      bitrate?: string;
    } = {}
  ): Promise<void> {
    const { format = 'mp3', bitrate = '192k' } = options;

    const codecMap: Record<string, string> = {
      mp3: 'libmp3lame',
      aac: 'aac',
      m4a: 'aac',
    };

    const args = [
      '-i', inputPath,
      '-vn', // No video
      '-c:a', codecMap[format],
      '-b:a', bitrate,
      '-y',
      outputPath,
    ];

    await this.runFFmpeg(args);
  }

  /**
   * Trim video
   */
  async trim(
    inputPath: string,
    outputPath: string,
    options: {
      start: number;
      duration?: number;
      end?: number;
    }
  ): Promise<void> {
    const args = [
      '-i', inputPath,
      '-ss', String(options.start),
    ];

    if (options.duration) {
      args.push('-t', String(options.duration));
    } else if (options.end) {
      args.push('-to', String(options.end));
    }

    args.push(
      '-c', 'copy', // Copy without re-encoding
      '-y',
      outputPath
    );

    await this.runFFmpeg(args);
  }

  /**
   * Validate video file
   */
  async isValidVideo(inputPath: string): Promise<boolean> {
    try {
      const metadata = await this.getMetadata(inputPath);
      return metadata.duration > 0 && metadata.width > 0 && metadata.height > 0;
    } catch {
      return false;
    }
  }

  // ==================== HELPERS ====================

  /**
   * Run FFmpeg command
   */
  private runFFmpeg(args: string[]): Promise<string> {
    return this.runCommand('ffmpeg', args);
  }

  /**
   * Run FFprobe command
   */
  private runFFprobe(args: string[]): Promise<string> {
    return this.runCommand('ffprobe', args);
  }

  /**
   * Run a command and return output
   */
  private runCommand(command: string, args: string[]): Promise<string> {
    return new Promise((resolve, reject) => {
      const process = spawn(command, args);
      let stdout = '';
      let stderr = '';

      process.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      process.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      process.on('close', (code) => {
        if (code === 0) {
          resolve(stdout);
        } else {
          reject(new Error(`${command} exited with code ${code}: ${stderr}`));
        }
      });

      process.on('error', (error) => {
        reject(new Error(`Failed to start ${command}: ${error.message}`));
      });
    });
  }

  /**
   * Ensure temp directory exists
   */
  private async ensureTempDir(): Promise<void> {
    if (!existsSync(this.tempDir)) {
      await mkdir(this.tempDir, { recursive: true });
    }
  }

  /**
   * Cleanup temp files
   */
  async cleanup(paths: string[]): Promise<void> {
    await Promise.all(
      paths.map(async (p) => {
        try {
          await unlink(p);
        } catch {
          // Ignore errors
        }
      })
    );
  }
}

// Singleton pattern removed - use constructor injection
