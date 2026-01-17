// backend/src/jobs/index.ts

/**
 * Jobs Module
 * Background job processing with BullMQ
 *
 * This module provides:
 * - Queue definitions for different job types
 * - Worker management for processing jobs
 * - Job handlers for specific tasks
 *
 * Usage:
 * 1. Initialize queues with Redis URL
 * 2. Start workers during application startup
 * 3. Add jobs to queues from services
 *
 * Example:
 * ```typescript
 * import { initQueues, startWorkers, getMediaQueue, JOB_NAMES } from './jobs';
 *
 * // Initialize
 * initQueues(redisUrl);
 * await startWorkers({ fastify, redisUrl });
 *
 * // Add job
 * await getMediaQueue().add(JOB_NAMES.TRANSCODE_VIDEO, {
 *   mediaId: '123',
 *   rawUrl: 'https://...',
 *   userId: 'user_123',
 * });
 * ```
 */

// Queue exports
export {
  initQueues,
  closeQueues,
  getAllQueues,
  getMediaQueue,
  getEmailQueue,
  getNotificationQueue,
  getTrendingQueue,
  getCleanupQueue,
  getExportQueue,
  QUEUE_NAMES,
  JOB_NAMES,
} from './queues.js';

// Queue type exports
export type {
  QueueName,
  JobName,
  TranscodeVideoJob,
  ResizeImageJob,
  GenerateThumbnailJob,
  GenerateBlurhashJob,
  SendEmailJob,
  SendVerificationEmailJob,
  SendPasswordResetEmailJob,
  SendWelcomeEmailJob,
  SendPushNotificationJob,
  SendBatchPushNotificationJob,
  CalculateTrendingJob,
  UpdateHashtagCountsJob,
  CleanupExpiredTokensJob,
  CleanupOldNotificationsJob,
  CleanupDeletedUsersJob,
  ExportUserDataJob,
} from './queues.js';

// Worker exports
export {
  startWorkers,
  stopWorkers,
  getWorkersStatus,
  pauseWorker,
  resumeWorker,
  areWorkersHealthy,
} from './workers.js';

export type { WorkerContext } from './workers.js';

// Handler exports
export {
  createMediaWorker,
  createEmailWorker,
  createNotificationWorker,
  createTrendingWorker,
  createCleanupWorker,
  scheduleTrendingJobs,
  scheduleCleanupJobs,
} from './handlers/index.js';

// ==================== CONVENIENCE FUNCTIONS ====================

import {
  getMediaQueue,
  getEmailQueue,
  getNotificationQueue,
  getTrendingQueue,
  getCleanupQueue,
  JOB_NAMES,
  TranscodeVideoJob,
  ResizeImageJob,
  SendEmailJob,
  SendVerificationEmailJob,
  SendPasswordResetEmailJob,
  SendWelcomeEmailJob,
  SendPushNotificationJob,
  SendBatchPushNotificationJob,
  CalculateTrendingJob,
  UpdateHashtagCountsJob,
} from './queues.js';

/**
 * Add video transcoding job
 */
export async function addTranscodeVideoJob(data: TranscodeVideoJob): Promise<void> {
  await getMediaQueue().add(JOB_NAMES.TRANSCODE_VIDEO, data, {
    priority: 2,
  });
}

/**
 * Add image resize job
 */
export async function addResizeImageJob(data: ResizeImageJob): Promise<void> {
  await getMediaQueue().add(JOB_NAMES.RESIZE_IMAGE, data, {
    priority: 1,
  });
}

/**
 * Add generic email job
 */
export async function addSendEmailJob(data: SendEmailJob): Promise<void> {
  await getEmailQueue().add(JOB_NAMES.SEND_EMAIL, data);
}

/**
 * Add verification email job
 */
export async function addVerificationEmailJob(
  data: SendVerificationEmailJob
): Promise<void> {
  await getEmailQueue().add(JOB_NAMES.SEND_VERIFICATION_EMAIL, data, {
    priority: 1, // High priority
  });
}

/**
 * Add password reset email job
 */
export async function addPasswordResetEmailJob(
  data: SendPasswordResetEmailJob
): Promise<void> {
  await getEmailQueue().add(JOB_NAMES.SEND_PASSWORD_RESET_EMAIL, data, {
    priority: 1,
  });
}

/**
 * Add welcome email job
 */
export async function addWelcomeEmailJob(data: SendWelcomeEmailJob): Promise<void> {
  await getEmailQueue().add(JOB_NAMES.SEND_WELCOME_EMAIL, data);
}

/**
 * Add push notification job
 */
export async function addPushNotificationJob(
  data: SendPushNotificationJob
): Promise<void> {
  await getNotificationQueue().add(JOB_NAMES.SEND_PUSH_NOTIFICATION, data);
}

/**
 * Add batch push notification job
 */
export async function addBatchPushNotificationJob(
  data: SendBatchPushNotificationJob
): Promise<void> {
  await getNotificationQueue().add(JOB_NAMES.SEND_BATCH_PUSH_NOTIFICATION, data);
}

/**
 * Add trending calculation job
 */
export async function addCalculateTrendingJob(
  data: CalculateTrendingJob
): Promise<void> {
  await getTrendingQueue().add(JOB_NAMES.CALCULATE_TRENDING, data);
}

/**
 * Add hashtag count update job
 */
export async function addUpdateHashtagCountsJob(
  data: UpdateHashtagCountsJob
): Promise<void> {
  await getTrendingQueue().add(JOB_NAMES.UPDATE_HASHTAG_COUNTS, data);
}
