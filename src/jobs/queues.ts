// backend/src/jobs/queues.ts

/**
 * BullMQ Queue Definitions
 * All background job queues are defined here
 */

import { Queue, QueueOptions } from 'bullmq';

// ==================== TYPES ====================

export interface QueueConfig {
  name: string;
  options?: Partial<QueueOptions>;
}

// ==================== QUEUE NAMES ====================

export const QUEUE_NAMES = {
  MEDIA: 'media',
  EMAIL: 'email',
  NOTIFICATION: 'notification',
  TRENDING: 'trending',
  CLEANUP: 'cleanup',
  EXPORT: 'export',
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

// ==================== DEFAULT OPTIONS ====================

const defaultQueueOptions: Partial<QueueOptions> = {
  defaultJobOptions: {
    removeOnComplete: {
      age: 24 * 3600, // 24 hours
      count: 1000,
    },
    removeOnFail: {
      age: 7 * 24 * 3600, // 7 days
    },
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 5000,
    },
  },
};

// ==================== QUEUE INSTANCES ====================

let mediaQueue: Queue;
let emailQueue: Queue;
let notificationQueue: Queue;
let trendingQueue: Queue;
let cleanupQueue: Queue;
let exportQueue: Queue;

// ==================== INITIALIZATION ====================

/**
 * Initialize all queues with Redis URL
 */
export function initQueues(redisUrl: string): void {
  const connection = { url: redisUrl };

  // Media processing queue (video transcoding, image resize)
  mediaQueue = new Queue(QUEUE_NAMES.MEDIA, {
    connection,
    ...defaultQueueOptions,
    defaultJobOptions: {
      ...defaultQueueOptions.defaultJobOptions,
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 10000,
      },
    },
  });

  // Email sending queue
  emailQueue = new Queue(QUEUE_NAMES.EMAIL, {
    connection,
    ...defaultQueueOptions,
    defaultJobOptions: {
      ...defaultQueueOptions.defaultJobOptions,
      attempts: 5,
      backoff: {
        type: 'exponential',
        delay: 3000,
      },
    },
  });

  // Push notification queue
  notificationQueue = new Queue(QUEUE_NAMES.NOTIFICATION, {
    connection,
    ...defaultQueueOptions,
    defaultJobOptions: {
      ...defaultQueueOptions.defaultJobOptions,
      attempts: 3,
      backoff: {
        type: 'fixed',
        delay: 2000,
      },
    },
  });

  // Trending calculation queue
  trendingQueue = new Queue(QUEUE_NAMES.TRENDING, {
    connection,
    ...defaultQueueOptions,
    defaultJobOptions: {
      ...defaultQueueOptions.defaultJobOptions,
      attempts: 2,
      removeOnComplete: true,
    },
  });

  // Cleanup queue (old data cleanup, expired tokens, etc.)
  cleanupQueue = new Queue(QUEUE_NAMES.CLEANUP, {
    connection,
    ...defaultQueueOptions,
    defaultJobOptions: {
      ...defaultQueueOptions.defaultJobOptions,
      attempts: 1,
    },
  });

  // Data export queue
  exportQueue = new Queue(QUEUE_NAMES.EXPORT, {
    connection,
    ...defaultQueueOptions,
    defaultJobOptions: {
      ...defaultQueueOptions.defaultJobOptions,
      attempts: 2,
      backoff: {
        type: 'exponential',
        delay: 30000,
      },
    },
  });
}

// ==================== QUEUE GETTERS ====================

export function getMediaQueue(): Queue {
  if (!mediaQueue) throw new Error('Media queue not initialized');
  return mediaQueue;
}

export function getEmailQueue(): Queue {
  if (!emailQueue) throw new Error('Email queue not initialized');
  return emailQueue;
}

export function getNotificationQueue(): Queue {
  if (!notificationQueue) throw new Error('Notification queue not initialized');
  return notificationQueue;
}

export function getTrendingQueue(): Queue {
  if (!trendingQueue) throw new Error('Trending queue not initialized');
  return trendingQueue;
}

export function getCleanupQueue(): Queue {
  if (!cleanupQueue) throw new Error('Cleanup queue not initialized');
  return cleanupQueue;
}

export function getExportQueue(): Queue {
  if (!exportQueue) throw new Error('Export queue not initialized');
  return exportQueue;
}

// ==================== ALL QUEUES ====================

export function getAllQueues(): Queue[] {
  return [
    mediaQueue,
    emailQueue,
    notificationQueue,
    trendingQueue,
    cleanupQueue,
    exportQueue,
  ].filter(Boolean);
}

// ==================== CLEANUP ====================

/**
 * Close all queue connections
 */
export async function closeQueues(): Promise<void> {
  const queues = getAllQueues();
  await Promise.all(queues.map((queue) => queue.close()));
}

// ==================== JOB TYPES ====================

// Media Jobs
export interface TranscodeVideoJob {
  mediaId: string;
  rawUrl: string;
  userId: string;
}

export interface ResizeImageJob {
  mediaId: string;
  rawUrl: string;
  userId: string;
  sizes: Array<{ width: number; height: number; suffix: string }>;
}

export interface GenerateThumbnailJob {
  mediaId: string;
  videoUrl: string;
}

export interface GenerateBlurhashJob {
  mediaId: string;
  imageUrl: string;
}

// Email Jobs
export interface SendEmailJob {
  to: string;
  subject: string;
  template: string;
  data: Record<string, unknown>;
}

export interface SendVerificationEmailJob {
  userId: string;
  email: string;
  token: string;
}

export interface SendPasswordResetEmailJob {
  userId: string;
  email: string;
  token: string;
}

export interface SendWelcomeEmailJob {
  userId: string;
  email: string;
  displayName: string;
}

// Notification Jobs
export interface SendPushNotificationJob {
  userId: string;
  title: string;
  body: string;
  data?: Record<string, string>;
  imageUrl?: string;
}

export interface SendBatchPushNotificationJob {
  userIds: string[];
  title: string;
  body: string;
  data?: Record<string, string>;
}

// Trending Jobs
export interface CalculateTrendingJob {
  period: 'hourly' | 'daily' | 'weekly';
  region?: string;
}

export interface UpdateHashtagCountsJob {
  hashtags: string[];
  action: 'increment' | 'decrement';
}

// Cleanup Jobs
export interface CleanupExpiredTokensJob {
  type: 'refresh' | 'verification' | 'reset';
}

export interface CleanupOldNotificationsJob {
  olderThanDays: number;
}

export interface CleanupDeletedUsersJob {
  dryRun?: boolean;
}

// Export Jobs
export interface ExportUserDataJob {
  userId: string;
  requestId: string;
}

// ==================== JOB NAMES ====================

export const JOB_NAMES = {
  // Media
  TRANSCODE_VIDEO: 'transcode-video',
  RESIZE_IMAGE: 'resize-image',
  GENERATE_THUMBNAIL: 'generate-thumbnail',
  GENERATE_BLURHASH: 'generate-blurhash',

  // Email
  SEND_EMAIL: 'send-email',
  SEND_VERIFICATION_EMAIL: 'send-verification-email',
  SEND_PASSWORD_RESET_EMAIL: 'send-password-reset-email',
  SEND_WELCOME_EMAIL: 'send-welcome-email',

  // Notification
  SEND_PUSH_NOTIFICATION: 'send-push-notification',
  SEND_BATCH_PUSH_NOTIFICATION: 'send-batch-push-notification',

  // Trending
  CALCULATE_TRENDING: 'calculate-trending',
  UPDATE_HASHTAG_COUNTS: 'update-hashtag-counts',

  // Cleanup
  CLEANUP_EXPIRED_TOKENS: 'cleanup-expired-tokens',
  CLEANUP_OLD_NOTIFICATIONS: 'cleanup-old-notifications',
  CLEANUP_DELETED_USERS: 'cleanup-deleted-users',

  // Export
  EXPORT_USER_DATA: 'export-user-data',
} as const;

export type JobName = (typeof JOB_NAMES)[keyof typeof JOB_NAMES];
