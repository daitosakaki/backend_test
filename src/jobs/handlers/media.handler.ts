// backend/src/jobs/handlers/media.handler.ts

/**
 * Media Processing Worker
 * Handles video transcoding, image resizing, thumbnail generation
 */

import { Worker, Job, WorkerOptions } from 'bullmq';
import { emitter } from '../../shared/events/emitter.js';
import {
  QUEUE_NAMES,
  JOB_NAMES,
  TranscodeVideoJob,
  ResizeImageJob,
  GenerateThumbnailJob,
  GenerateBlurhashJob,
} from '../queues.js';

// ==================== TYPES ====================

type MediaJobData =
  | TranscodeVideoJob
  | ResizeImageJob
  | GenerateThumbnailJob
  | GenerateBlurhashJob;

// ==================== VIDEO RESOLUTIONS ====================

const VIDEO_RESOLUTIONS = [
  { width: 1920, height: 1080, suffix: '1080p', bitrate: '4000k' },
  { width: 1280, height: 720, suffix: '720p', bitrate: '2500k' },
  { width: 854, height: 480, suffix: '480p', bitrate: '1000k' },
  { width: 640, height: 360, suffix: '360p', bitrate: '600k' },
];

const IMAGE_SIZES = [
  { width: 1200, height: 1200, suffix: 'large' },
  { width: 600, height: 600, suffix: 'medium' },
  { width: 300, height: 300, suffix: 'small' },
  { width: 150, height: 150, suffix: 'thumb' },
];

// ==================== WORKER CREATION ====================

export function createMediaWorker(
  redisUrl: string,
  options?: Partial<WorkerOptions>
): Worker {
  const worker = new Worker<MediaJobData>(
    QUEUE_NAMES.MEDIA,
    async (job: Job<MediaJobData>) => {
      console.log(`[Media Worker] Processing job: ${job.name} (${job.id})`);

      switch (job.name) {
        case JOB_NAMES.TRANSCODE_VIDEO:
          return handleTranscodeVideo(job as Job<TranscodeVideoJob>);

        case JOB_NAMES.RESIZE_IMAGE:
          return handleResizeImage(job as Job<ResizeImageJob>);

        case JOB_NAMES.GENERATE_THUMBNAIL:
          return handleGenerateThumbnail(job as Job<GenerateThumbnailJob>);

        case JOB_NAMES.GENERATE_BLURHASH:
          return handleGenerateBlurhash(job as Job<GenerateBlurhashJob>);

        default:
          throw new Error(`Unknown job name: ${job.name}`);
      }
    },
    {
      connection: { url: redisUrl },
      ...options,
    }
  );

  return worker;
}

// ==================== JOB HANDLERS ====================

/**
 * Transcode video to multiple resolutions
 */
async function handleTranscodeVideo(job: Job<TranscodeVideoJob>): Promise<void> {
  const { mediaId, rawUrl, userId } = job.data;

  try {
    await job.updateProgress(10);

    // 1. Download raw video from GCS
    // const tempPath = await downloadFromGCS(rawUrl);
    console.log(`[Media Worker] Downloading video: ${rawUrl}`);
    await job.updateProgress(20);

    // 2. Get video metadata using FFprobe
    // const metadata = await getVideoMetadata(tempPath);
    const metadata = {
      width: 1920,
      height: 1080,
      duration: 120,
      codec: 'h264',
    };
    console.log(`[Media Worker] Video metadata:`, metadata);
    await job.updateProgress(30);

    // 3. Transcode to multiple resolutions
    const processedUrls: Record<string, string> = {};
    const resolutionsToProcess = VIDEO_RESOLUTIONS.filter(
      (res) => res.height <= metadata.height
    );

    for (let i = 0; i < resolutionsToProcess.length; i++) {
      const resolution = resolutionsToProcess[i];
      const progress = 30 + ((i + 1) / resolutionsToProcess.length) * 50;

      console.log(`[Media Worker] Transcoding to ${resolution.suffix}...`);

      // Simulate transcoding (replace with actual FFmpeg call)
      // const outputPath = await transcodeVideo(tempPath, resolution);
      // const url = await uploadToGCS(outputPath, `videos/${mediaId}_${resolution.suffix}.mp4`);

      processedUrls[resolution.suffix] = `https://cdn.example.com/videos/${mediaId}_${resolution.suffix}.mp4`;

      await job.updateProgress(Math.round(progress));
    }

    // 4. Generate thumbnail
    console.log(`[Media Worker] Generating thumbnail...`);
    // const thumbnailPath = await generateVideoThumbnail(tempPath, 1);
    // const thumbnailUrl = await uploadToGCS(thumbnailPath, `thumbnails/${mediaId}.jpg`);
    const _thumbnailUrl = `https://cdn.example.com/thumbnails/${mediaId}.jpg`;
    await job.updateProgress(90);

    // 5. Update media record in database
    // await Media.findByIdAndUpdate(mediaId, {
    //   status: 'ready',
    //   url: processedUrls['720p'] || processedUrls[Object.keys(processedUrls)[0]],
    //   thumbnailUrl,
    //   variants: processedUrls,
    //   metadata: {
    //     width: metadata.width,
    //     height: metadata.height,
    //     duration: metadata.duration,
    //   },
    // });

    // 6. Emit event
    emitter.emit('media.processed', {
      mediaId,
      status: 'ready',
      userId,
    });

    // 7. Cleanup temp files
    // await cleanupTempFiles(tempPath);

    await job.updateProgress(100);
    console.log(`[Media Worker] Video transcoding completed: ${mediaId}`);
  } catch (error) {
    console.error(`[Media Worker] Video transcoding failed:`, error);

    // Update media status to failed
    // await Media.findByIdAndUpdate(mediaId, {
    //   status: 'failed',
    //   error: (error as Error).message,
    // });

    emitter.emit('media.processed', {
      mediaId,
      status: 'failed',
      userId,
      error: (error as Error).message,
    });

    throw error;
  }
}

/**
 * Resize image to multiple sizes
 */
async function handleResizeImage(job: Job<ResizeImageJob>): Promise<void> {
  const { mediaId, rawUrl, userId, sizes = IMAGE_SIZES } = job.data;

  try {
    await job.updateProgress(10);

    // 1. Download raw image from GCS
    // const tempPath = await downloadFromGCS(rawUrl);
    console.log(`[Media Worker] Downloading image: ${rawUrl}`);
    await job.updateProgress(20);

    // 2. Get image metadata
    // const metadata = await sharp(tempPath).metadata();
    const metadata = { width: 2000, height: 1500, format: 'jpeg' };
    console.log(`[Media Worker] Image metadata:`, metadata);

    // 3. Resize to multiple sizes
    const processedUrls: Record<string, string> = {};

    for (let i = 0; i < sizes.length; i++) {
      const size = sizes[i];
      const progress = 20 + ((i + 1) / sizes.length) * 60;

      console.log(`[Media Worker] Resizing to ${size.suffix}...`);

      // Simulate resize (replace with actual Sharp call)
      // const resizedBuffer = await sharp(tempPath)
      //   .resize(size.width, size.height, { fit: 'inside', withoutEnlargement: true })
      //   .jpeg({ quality: 85 })
      //   .toBuffer();
      // const url = await uploadToGCS(resizedBuffer, `images/${mediaId}_${size.suffix}.jpg`);

      processedUrls[size.suffix] = `https://cdn.example.com/images/${mediaId}_${size.suffix}.jpg`;

      await job.updateProgress(Math.round(progress));
    }

    // 4. Generate blurhash
    console.log(`[Media Worker] Generating blurhash...`);
    // const blurhash = await generateBlurhash(tempPath);
    const _blurhash = 'LEHV6nWB2yk8pyo0adR*.7kCMdnj';
    await job.updateProgress(90);

    // 5. Update media record
    // await Media.findByIdAndUpdate(mediaId, {
    //   status: 'ready',
    //   url: processedUrls['large'] || processedUrls[Object.keys(processedUrls)[0]],
    //   thumbnailUrl: processedUrls['thumb'],
    //   variants: processedUrls,
    //   blurhash,
    //   metadata: {
    //     width: metadata.width,
    //     height: metadata.height,
    //   },
    // });

    // 6. Emit event
    emitter.emit('media.processed', {
      mediaId,
      status: 'ready',
      userId,
    });

    await job.updateProgress(100);
    console.log(`[Media Worker] Image resize completed: ${mediaId}`);
  } catch (error) {
    console.error(`[Media Worker] Image resize failed:`, error);

    emitter.emit('media.processed', {
      mediaId,
      status: 'failed',
      userId,
      error: (error as Error).message,
    });

    throw error;
  }
}

/**
 * Generate video thumbnail
 */
async function handleGenerateThumbnail(job: Job<GenerateThumbnailJob>): Promise<void> {
  const { mediaId, videoUrl: _videoUrl } = job.data;

  try {
    console.log(`[Media Worker] Generating thumbnail for: ${mediaId}`);

    // 1. Download video
    // const tempPath = await downloadFromGCS(videoUrl);

    // 2. Extract frame at 1 second using FFmpeg
    // const thumbnailPath = await extractFrame(tempPath, 1);

    // 3. Resize thumbnail
    // const resizedBuffer = await sharp(thumbnailPath)
    //   .resize(640, 360, { fit: 'cover' })
    //   .jpeg({ quality: 80 })
    //   .toBuffer();

    // 4. Upload to GCS
    // const thumbnailUrl = await uploadToGCS(resizedBuffer, `thumbnails/${mediaId}.jpg`);

    const thumbnailUrl = `https://cdn.example.com/thumbnails/${mediaId}.jpg`;

    // 5. Update media record
    // await Media.findByIdAndUpdate(mediaId, { thumbnailUrl });

    console.log(`[Media Worker] Thumbnail generated: ${thumbnailUrl}`);
  } catch (error) {
    console.error(`[Media Worker] Thumbnail generation failed:`, error);
    throw error;
  }
}

/**
 * Generate blurhash for image
 */
async function handleGenerateBlurhash(job: Job<GenerateBlurhashJob>): Promise<void> {
  const { mediaId, imageUrl: _imageUrl } = job.data;

  try {
    console.log(`[Media Worker] Generating blurhash for: ${mediaId}`);

    // 1. Download image
    // const tempPath = await downloadFromGCS(imageUrl);

    // 2. Resize to small for blurhash calculation
    // const smallBuffer = await sharp(tempPath)
    //   .resize(32, 32, { fit: 'inside' })
    //   .ensureAlpha()
    //   .raw()
    //   .toBuffer({ resolveWithObject: true });

    // 3. Generate blurhash
    // const blurhash = encode(
    //   new Uint8ClampedArray(smallBuffer.data),
    //   smallBuffer.info.width,
    //   smallBuffer.info.height,
    //   4,
    //   3
    // );

    const blurhash = 'LEHV6nWB2yk8pyo0adR*.7kCMdnj';

    // 4. Update media record
    // await Media.findByIdAndUpdate(mediaId, { blurhash });

    console.log(`[Media Worker] Blurhash generated: ${blurhash}`);
  } catch (error) {
    console.error(`[Media Worker] Blurhash generation failed:`, error);
    throw error;
  }
}

// ==================== HELPER FUNCTIONS ====================

// Note: These are placeholder implementations
// In production, implement with actual libraries:
// - @google-cloud/storage for GCS
// - sharp for image processing
// - fluent-ffmpeg for video processing
// - blurhash for blurhash encoding

/*
async function downloadFromGCS(url: string): Promise<string> {
  const storage = new Storage();
  const tempPath = `/tmp/${Date.now()}_${path.basename(url)}`;
  await storage.bucket(GCS_BUCKET).file(url).download({ destination: tempPath });
  return tempPath;
}

async function uploadToGCS(data: Buffer | string, destination: string): Promise<string> {
  const storage = new Storage();
  const file = storage.bucket(GCS_BUCKET).file(destination);
  
  if (typeof data === 'string') {
    await file.upload(data);
  } else {
    await file.save(data);
  }
  
  return `https://storage.googleapis.com/${GCS_BUCKET}/${destination}`;
}

async function getVideoMetadata(filePath: string): Promise<VideoMetadata> {
  return new Promise((resolve, reject) => {
    ffprobe(filePath, (err, metadata) => {
      if (err) return reject(err);
      const video = metadata.streams.find(s => s.codec_type === 'video');
      resolve({
        width: video.width,
        height: video.height,
        duration: parseFloat(metadata.format.duration),
        codec: video.codec_name,
      });
    });
  });
}
*/
