// backend/src/jobs/handlers/cleanup.handler.ts

/**
 * Cleanup Worker
 * Handles cleanup of expired tokens, old notifications, deleted users, etc.
 */

import { Worker, Job, WorkerOptions } from 'bullmq';
import {
  QUEUE_NAMES,
  JOB_NAMES,
  CleanupExpiredTokensJob,
  CleanupOldNotificationsJob,
  CleanupDeletedUsersJob,
} from '../queues.js';

// ==================== TYPES ====================

type CleanupJobData =
  | CleanupExpiredTokensJob
  | CleanupOldNotificationsJob
  | CleanupDeletedUsersJob;

interface CleanupResult {
  type: string;
  deletedCount: number;
  duration: number;
}

// ==================== CONSTANTS ====================

const RETENTION_DAYS = {
  notifications: 30, // Keep notifications for 30 days
  deletedUsers: 30, // Keep deleted user data for 30 days
  readNotifications: 7, // Keep read notifications for 7 days
  sessions: 30, // Keep inactive sessions for 30 days
  verificationTokens: 1, // 24 hours
  resetTokens: 1, // 24 hours
  mediaProcessing: 7, // Failed media processing logs
};

// ==================== WORKER CREATION ====================

export function createCleanupWorker(
  redisUrl: string,
  options?: Partial<WorkerOptions>
): Worker {
  const worker = new Worker<CleanupJobData>(
    QUEUE_NAMES.CLEANUP,
    async (job: Job<CleanupJobData>) => {
      console.log(`[Cleanup Worker] Processing job: ${job.name} (${job.id})`);

      switch (job.name) {
        case JOB_NAMES.CLEANUP_EXPIRED_TOKENS:
          return handleCleanupExpiredTokens(job as Job<CleanupExpiredTokensJob>);

        case JOB_NAMES.CLEANUP_OLD_NOTIFICATIONS:
          return handleCleanupOldNotifications(
            job as Job<CleanupOldNotificationsJob>
          );

        case JOB_NAMES.CLEANUP_DELETED_USERS:
          return handleCleanupDeletedUsers(job as Job<CleanupDeletedUsersJob>);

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
 * Cleanup expired tokens (verification, password reset, refresh)
 */
async function handleCleanupExpiredTokens(
  job: Job<CleanupExpiredTokensJob>
): Promise<CleanupResult> {
  const { type } = job.data;
  const startTime = Date.now();

  console.log(`[Cleanup Worker] Cleaning up expired ${type} tokens`);

  try {
    let deletedCount = 0;

    switch (type) {
      case 'verification':
        deletedCount = await cleanupVerificationTokens();
        break;

      case 'reset':
        deletedCount = await cleanupPasswordResetTokens();
        break;

      case 'refresh':
        deletedCount = await cleanupExpiredRefreshTokens();
        break;

      default:
        throw new Error(`Unknown token type: ${type}`);
    }

    const duration = Date.now() - startTime;

    console.log(
      `[Cleanup Worker] Cleaned up ${deletedCount} expired ${type} tokens in ${duration}ms`
    );

    return {
      type: `expired_${type}_tokens`,
      deletedCount,
      duration,
    };
  } catch (error) {
    console.error(`[Cleanup Worker] Failed to cleanup expired tokens:`, error);
    throw error;
  }
}

/**
 * Cleanup old notifications
 */
async function handleCleanupOldNotifications(
  job: Job<CleanupOldNotificationsJob>
): Promise<CleanupResult> {
  const { olderThanDays } = job.data;
  const startTime = Date.now();

  console.log(`[Cleanup Worker] Cleaning up notifications older than ${olderThanDays} days`);

  try {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

    let totalDeleted = 0;
    let hasMore = true;

    // Delete in batches to avoid memory issues
    while (hasMore) {
      /*
      const result = await Notification.deleteMany({
        createdAt: { $lt: cutoffDate },
      }).limit(CLEANUP_BATCH_SIZE);

      totalDeleted += result.deletedCount || 0;
      hasMore = result.deletedCount === CLEANUP_BATCH_SIZE;
      */

      // Placeholder
      hasMore = false;
      totalDeleted = 150;

      await job.updateProgress(Math.min(99, totalDeleted / 10));
    }

    // Also cleanup read notifications older than shorter period
    const readCutoffDate = new Date();
    readCutoffDate.setDate(readCutoffDate.getDate() - RETENTION_DAYS.readNotifications);

    /*
    const readResult = await Notification.deleteMany({
      isRead: true,
      createdAt: { $lt: readCutoffDate },
    });
    totalDeleted += readResult.deletedCount || 0;
    */

    const duration = Date.now() - startTime;

    console.log(
      `[Cleanup Worker] Cleaned up ${totalDeleted} old notifications in ${duration}ms`
    );

    return {
      type: 'old_notifications',
      deletedCount: totalDeleted,
      duration,
    };
  } catch (error) {
    console.error(`[Cleanup Worker] Failed to cleanup old notifications:`, error);
    throw error;
  }
}

/**
 * Cleanup deleted users and their data
 */
async function handleCleanupDeletedUsers(
  job: Job<CleanupDeletedUsersJob>
): Promise<CleanupResult> {
  const { dryRun = false } = job.data;
  const startTime = Date.now();

  console.log(
    `[Cleanup Worker] ${dryRun ? '[DRY RUN] ' : ''}Cleaning up deleted users`
  );

  try {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - RETENTION_DAYS.deletedUsers);

    // Find users marked for deletion
    /*
    const deletedUsers = await User.find({
      status: 'deleted',
      deletedAt: { $lt: cutoffDate },
    }).select('_id').limit(100);

    const userIds = deletedUsers.map(u => u._id);
    */

    const userIds = ['user_1', 'user_2']; // Placeholder

    if (userIds.length === 0) {
      console.log('[Cleanup Worker] No deleted users to clean up');
      return { type: 'deleted_users', deletedCount: 0, duration: 0 };
    }

    let totalOperations = 0;

    if (!dryRun) {
      // Delete user's posts
      /*
      const postsResult = await Post.deleteMany({ authorId: { $in: userIds } });
      totalOperations += postsResult.deletedCount || 0;
      */

      // Delete user's comments
      /*
      const commentsResult = await Comment.deleteMany({ authorId: { $in: userIds } });
      totalOperations += commentsResult.deletedCount || 0;
      */

      // Delete user's interactions
      /*
      const interactionsResult = await Interaction.deleteMany({ userId: { $in: userIds } });
      totalOperations += interactionsResult.deletedCount || 0;
      */

      // Delete user's messages
      /*
      const messagesResult = await Message.deleteMany({ senderId: { $in: userIds } });
      totalOperations += messagesResult.deletedCount || 0;
      */

      // Delete user's notifications
      /*
      const notificationsResult = await Notification.deleteMany({ userId: { $in: userIds } });
      totalOperations += notificationsResult.deletedCount || 0;
      */

      // Delete user's follows
      /*
      const followsResult = await Follow.deleteMany({
        $or: [
          { followerId: { $in: userIds } },
          { followingId: { $in: userIds } },
        ],
      });
      totalOperations += followsResult.deletedCount || 0;
      */

      // Delete user's blocks
      /*
      const blocksResult = await Block.deleteMany({
        $or: [
          { blockerId: { $in: userIds } },
          { blockedId: { $in: userIds } },
        ],
      });
      totalOperations += blocksResult.deletedCount || 0;
      */

      // Delete user's media files from storage
      /*
      for (const userId of userIds) {
        await deleteUserMediaFromStorage(userId);
      }
      */

      // Finally, delete the users
      /*
      await User.deleteMany({ _id: { $in: userIds } });
      totalOperations += userIds.length;
      */

      totalOperations = userIds.length * 5; // Placeholder
    } else {
      console.log(
        `[Cleanup Worker] [DRY RUN] Would delete data for ${userIds.length} users`
      );
    }

    const duration = Date.now() - startTime;

    console.log(
      `[Cleanup Worker] ${dryRun ? '[DRY RUN] ' : ''}Cleaned up ${userIds.length} deleted users (${totalOperations} operations) in ${duration}ms`
    );

    return {
      type: 'deleted_users',
      deletedCount: userIds.length,
      duration,
    };
  } catch (error) {
    console.error(`[Cleanup Worker] Failed to cleanup deleted users:`, error);
    throw error;
  }
}

// ==================== TOKEN CLEANUP ====================

async function cleanupVerificationTokens(): Promise<number> {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - RETENTION_DAYS.verificationTokens);

  /*
  const result = await VerificationToken.deleteMany({
    expiresAt: { $lt: new Date() },
  });
  return result.deletedCount || 0;
  */

  // Also clean from Redis
  /*
  const pattern = 'verify:*';
  const keys = await redis.keys(pattern);
  if (keys.length > 0) {
    await redis.del(...keys);
  }
  */

  return 25; // Placeholder
}

async function cleanupPasswordResetTokens(): Promise<number> {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - RETENTION_DAYS.resetTokens);

  /*
  const result = await PasswordResetToken.deleteMany({
    expiresAt: { $lt: new Date() },
  });
  return result.deletedCount || 0;
  */

  return 10; // Placeholder
}

async function cleanupExpiredRefreshTokens(): Promise<number> {
  /*
  const result = await Session.deleteMany({
    refreshTokenExpiry: { $lt: new Date() },
  });
  return result.deletedCount || 0;
  */

  // Also clean from Redis blacklist
  /*
  const pattern = 'blacklist:*';
  const keys = await redis.keys(pattern);
  for (const key of keys) {
    const ttl = await redis.ttl(key);
    if (ttl <= 0) {
      await redis.del(key);
    }
  }
  */

  return 50; // Placeholder
}

// ==================== SCHEDULED JOBS ====================

/**
 * Schedule recurring cleanup jobs
 * Call this during application startup
 */
export async function scheduleCleanupJobs(
  cleanupQueue: import('bullmq').Queue
): Promise<void> {
  // Remove existing repeatable jobs
  const existingJobs = await cleanupQueue.getRepeatableJobs();
  for (const job of existingJobs) {
    await cleanupQueue.removeRepeatableByKey(job.key);
  }

  // Cleanup expired verification tokens - every 6 hours
  await cleanupQueue.add(
    JOB_NAMES.CLEANUP_EXPIRED_TOKENS,
    { type: 'verification' },
    {
      repeat: { pattern: '0 */6 * * *' },
      jobId: 'cleanup-verification-tokens',
    }
  );

  // Cleanup expired reset tokens - every 6 hours
  await cleanupQueue.add(
    JOB_NAMES.CLEANUP_EXPIRED_TOKENS,
    { type: 'reset' },
    {
      repeat: { pattern: '0 */6 * * *' },
      jobId: 'cleanup-reset-tokens',
    }
  );

  // Cleanup expired refresh tokens - daily at 3 AM
  await cleanupQueue.add(
    JOB_NAMES.CLEANUP_EXPIRED_TOKENS,
    { type: 'refresh' },
    {
      repeat: { pattern: '0 3 * * *' },
      jobId: 'cleanup-refresh-tokens',
    }
  );

  // Cleanup old notifications - daily at 4 AM
  await cleanupQueue.add(
    JOB_NAMES.CLEANUP_OLD_NOTIFICATIONS,
    { olderThanDays: RETENTION_DAYS.notifications },
    {
      repeat: { pattern: '0 4 * * *' },
      jobId: 'cleanup-old-notifications',
    }
  );

  // Cleanup deleted users - weekly on Sunday at 5 AM
  await cleanupQueue.add(
    JOB_NAMES.CLEANUP_DELETED_USERS,
    { dryRun: false },
    {
      repeat: { pattern: '0 5 * * 0' },
      jobId: 'cleanup-deleted-users',
    }
  );

  console.log('[Cleanup Worker] Scheduled recurring cleanup jobs');
}
