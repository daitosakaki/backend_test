// backend/src/jobs/handlers/notification.handler.ts

/**
 * Push Notification Worker
 * Handles sending push notifications via FCM
 */

import { Worker, Job, WorkerOptions } from 'bullmq';
import {
  QUEUE_NAMES,
  JOB_NAMES,
  SendPushNotificationJob,
  SendBatchPushNotificationJob,
} from '../queues.js';

// ==================== TYPES ====================

type NotificationJobData = SendPushNotificationJob | SendBatchPushNotificationJob;

interface FCMMessage {
  token: string;
  notification: {
    title: string;
    body: string;
    imageUrl?: string;
  };
  data?: Record<string, string>;
  android?: {
    priority: 'high' | 'normal';
    notification?: {
      channelId?: string;
      sound?: string;
    };
  };
  apns?: {
    payload: {
      aps: {
        sound?: string;
        badge?: number;
      };
    };
  };
}

interface PushResult {
  success: boolean;
  userId: string;
  error?: string;
}

// ==================== NOTIFICATION CHANNELS ====================

const NOTIFICATION_CHANNELS = {
  messages: {
    id: 'messages',
    name: 'Messages',
    sound: 'message.wav',
  },
  social: {
    id: 'social',
    name: 'Social',
    sound: 'notification.wav',
  },
  system: {
    id: 'system',
    name: 'System',
    sound: 'default',
  },
};

// ==================== WORKER CREATION ====================

export function createNotificationWorker(
  redisUrl: string,
  options?: Partial<WorkerOptions>
): Worker {
  const worker = new Worker<NotificationJobData>(
    QUEUE_NAMES.NOTIFICATION,
    async (job: Job<NotificationJobData>) => {
      console.log(`[Notification Worker] Processing job: ${job.name} (${job.id})`);

      switch (job.name) {
        case JOB_NAMES.SEND_PUSH_NOTIFICATION:
          return handleSendPushNotification(job as Job<SendPushNotificationJob>);

        case JOB_NAMES.SEND_BATCH_PUSH_NOTIFICATION:
          return handleSendBatchPushNotification(
            job as Job<SendBatchPushNotificationJob>
          );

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
 * Send push notification to a single user
 */
async function handleSendPushNotification(
  job: Job<SendPushNotificationJob>
): Promise<PushResult> {
  const { userId, title, body, data, imageUrl } = job.data;

  try {
    console.log(`[Notification Worker] Sending push to user: ${userId}`);

    // 1. Get user's FCM tokens from database
    const tokens = await getUserFCMTokens(userId);

    if (tokens.length === 0) {
      console.log(`[Notification Worker] No FCM tokens for user: ${userId}`);
      return { success: false, userId, error: 'No FCM tokens' };
    }

    // 2. Check user's notification preferences
    const preferences = await getUserNotificationPreferences(userId);
    if (!preferences.pushEnabled) {
      console.log(`[Notification Worker] Push disabled for user: ${userId}`);
      return { success: false, userId, error: 'Push notifications disabled' };
    }

    // 3. Build FCM message
    const message: Omit<FCMMessage, 'token'> = {
      notification: {
        title,
        body,
        imageUrl,
      },
      data: {
        ...data,
        userId,
        timestamp: Date.now().toString(),
      },
      android: {
        priority: 'high',
        notification: {
          channelId: NOTIFICATION_CHANNELS.social.id,
          sound: NOTIFICATION_CHANNELS.social.sound,
        },
      },
      apns: {
        payload: {
          aps: {
            sound: 'default',
          },
        },
      },
    };

    // 4. Send to all user's devices
    const results = await Promise.allSettled(
      tokens.map((token) => sendToFCM({ ...message, token }))
    );

    // 5. Handle invalid tokens
    const invalidTokens: string[] = [];
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        const error = result.reason;
        if (isInvalidTokenError(error)) {
          invalidTokens.push(tokens[index]);
        }
      }
    });

    // 6. Remove invalid tokens from database
    if (invalidTokens.length > 0) {
      await removeInvalidTokens(userId, invalidTokens);
      console.log(
        `[Notification Worker] Removed ${invalidTokens.length} invalid tokens for user: ${userId}`
      );
    }

    // 7. Check if at least one succeeded
    const successCount = results.filter((r) => r.status === 'fulfilled').length;

    console.log(
      `[Notification Worker] Push sent to user ${userId}: ${successCount}/${tokens.length} devices`
    );

    return {
      success: successCount > 0,
      userId,
      error: successCount === 0 ? 'All sends failed' : undefined,
    };
  } catch (error) {
    console.error(`[Notification Worker] Failed to send push:`, error);
    return {
      success: false,
      userId,
      error: (error as Error).message,
    };
  }
}

/**
 * Send push notification to multiple users
 */
async function handleSendBatchPushNotification(
  job: Job<SendBatchPushNotificationJob>
): Promise<PushResult[]> {
  const { userIds, title, body, data } = job.data;

  console.log(`[Notification Worker] Sending batch push to ${userIds.length} users`);

  const results: PushResult[] = [];

  // Process in batches of 500 (FCM limit)
  const batchSize = 500;
  for (let i = 0; i < userIds.length; i += batchSize) {
    const batch = userIds.slice(i, i + batchSize);
    const progress = Math.round(((i + batch.length) / userIds.length) * 100);

    await job.updateProgress(progress);

    // Get all tokens for this batch
    const userTokensMap = await getBatchUserFCMTokens(batch);

    // Build messages for all tokens
    const messages: FCMMessage[] = [];
    for (const [userId, tokens] of Object.entries(userTokensMap)) {
      for (const token of tokens) {
        messages.push({
          token,
          notification: { title, body },
          data: {
            ...data,
            userId,
            timestamp: Date.now().toString(),
          },
          android: {
            priority: 'high',
            notification: {
              channelId: NOTIFICATION_CHANNELS.social.id,
            },
          },
          apns: {
            payload: {
              aps: { sound: 'default' },
            },
          },
        });
      }
    }

    // Send batch via FCM
    if (messages.length > 0) {
      const _batchResults = await sendBatchToFCM(messages);

      // Track results per user
      batch.forEach((userId) => {
        const userTokens = userTokensMap[userId] || [];
        const success = userTokens.length > 0;
        results.push({ success, userId });
      });
    } else {
      batch.forEach((userId) => {
        results.push({ success: false, userId, error: 'No FCM tokens' });
      });
    }
  }

  const successCount = results.filter((r) => r.success).length;
  console.log(
    `[Notification Worker] Batch push completed: ${successCount}/${userIds.length} users`
  );

  return results;
}

// ==================== FCM INTEGRATION ====================

/**
 * Send message via Firebase Cloud Messaging
 * Replace with actual FCM implementation
 */
async function sendToFCM(message: FCMMessage): Promise<string> {
  // Example: Firebase Admin SDK implementation
  /*
  const admin = require('firebase-admin');

  // Initialize if not already done
  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.applicationDefault(),
      projectId: process.env.FIREBASE_PROJECT_ID,
    });
  }

  const response = await admin.messaging().send({
    token: message.token,
    notification: message.notification,
    data: message.data,
    android: message.android,
    apns: message.apns,
  });

  return response; // Message ID
  */

  // Placeholder - log in development
  console.log(`[FCM] Would send to token: ${message.token.substring(0, 20)}...`, {
    title: message.notification.title,
    body: message.notification.body,
  });

  // Simulate network delay
  await new Promise((resolve) => setTimeout(resolve, 50));

  return `mock_message_id_${Date.now()}`;
}

/**
 * Send batch messages via FCM
 */
async function sendBatchToFCM(
  messages: FCMMessage[]
): Promise<{ successCount: number; failureCount: number }> {
  // Example: Firebase Admin SDK batch send
  /*
  const admin = require('firebase-admin');

  const response = await admin.messaging().sendEach(
    messages.map((msg) => ({
      token: msg.token,
      notification: msg.notification,
      data: msg.data,
      android: msg.android,
      apns: msg.apns,
    }))
  );

  return {
    successCount: response.successCount,
    failureCount: response.failureCount,
  };
  */

  // Placeholder
  console.log(`[FCM] Would send batch of ${messages.length} messages`);
  await new Promise((resolve) => setTimeout(resolve, 100));

  return {
    successCount: messages.length,
    failureCount: 0,
  };
}

// ==================== DATABASE HELPERS ====================

/**
 * Get user's FCM tokens from database
 */
async function getUserFCMTokens(userId: string): Promise<string[]> {
  // Placeholder - implement with actual database query
  /*
  const user = await User.findById(userId).select('fcmTokens');
  return user?.fcmTokens || [];
  */

  // Or from separate collection:
  /*
  const sessions = await Session.find({ userId, fcmToken: { $exists: true } });
  return sessions.map(s => s.fcmToken);
  */

  return [`mock_token_${userId}_1`, `mock_token_${userId}_2`];
}

/**
 * Get FCM tokens for multiple users
 */
async function getBatchUserFCMTokens(
  userIds: string[]
): Promise<Record<string, string[]>> {
  // Placeholder - implement with actual database query
  /*
  const sessions = await Session.find({
    userId: { $in: userIds },
    fcmToken: { $exists: true },
  });

  const result: Record<string, string[]> = {};
  for (const session of sessions) {
    if (!result[session.userId]) {
      result[session.userId] = [];
    }
    result[session.userId].push(session.fcmToken);
  }
  return result;
  */

  const result: Record<string, string[]> = {};
  userIds.forEach((userId) => {
    result[userId] = [`mock_token_${userId}`];
  });
  return result;
}

/**
 * Get user's notification preferences
 */
async function getUserNotificationPreferences(
  _userId: string
): Promise<{ pushEnabled: boolean }> {
  // Placeholder - implement with actual database query
  /*
  const settings = await NotificationSettings.findOne({ userId: _userId });
  return {
    pushEnabled: settings?.pushEnabled ?? true,
  };
  */

  return { pushEnabled: true };
}

/**
 * Remove invalid FCM tokens
 */
async function removeInvalidTokens(
  userId: string,
  tokens: string[]
): Promise<void> {
  // Placeholder - implement with actual database update
  /*
  await Session.updateMany(
    { userId, fcmToken: { $in: tokens } },
    { $unset: { fcmToken: 1 } }
  );
  */

  console.log(`[DB] Would remove tokens for user ${userId}:`, tokens);
}

// ==================== ERROR HANDLING ====================

/**
 * Check if error indicates invalid/expired FCM token
 */
function isInvalidTokenError(error: unknown): boolean {
  const errorMessage = (error as Error).message || '';
  const invalidTokenErrors = [
    'messaging/invalid-registration-token',
    'messaging/registration-token-not-registered',
    'NotRegistered',
    'InvalidRegistration',
  ];

  return invalidTokenErrors.some((e) => errorMessage.includes(e));
}
