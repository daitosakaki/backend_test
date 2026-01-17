// backend/src/modules/notifications/push.service.ts

/**
 * Push Notification Service
 * Firebase Cloud Messaging (FCM) integration
 */

import admin from 'firebase-admin';
import { Types } from 'mongoose';
import { env } from '../../config/env.js';
import { CacheService } from '../../shared/cache/cache.service.js';
import { REDIS_KEYS, CACHE_TTL } from '../../config/constants.js';
import {
  PushNotificationPayload,
  BatchPushResult,
  FCMToken,
} from './notifications.types.js';

// ==================== FCM INITIALIZATION ====================

let firebaseApp: admin.app.App | null = null;

function getFirebaseApp(): admin.app.App {
  if (!firebaseApp) {
    // Initialize Firebase Admin SDK
    const serviceAccount = env.FIREBASE_SERVICE_ACCOUNT
      ? JSON.parse(env.FIREBASE_SERVICE_ACCOUNT)
      : undefined;

    if (serviceAccount) {
      firebaseApp = admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        projectId: env.FIREBASE_PROJECT_ID,
      });
    } else if (env.FIREBASE_PROJECT_ID) {
      // Use Application Default Credentials (for Cloud Run)
      firebaseApp = admin.initializeApp({
        projectId: env.FIREBASE_PROJECT_ID,
      });
    } else {
      throw new Error('Firebase credentials not configured');
    }
  }

  return firebaseApp;
}

// ==================== SERVICE ====================

export class PushService {
  private messaging: admin.messaging.Messaging | null = null;
  private cacheService?: CacheService;

  constructor(cacheService?: CacheService) {
    this.cacheService = cacheService;

    try {
      const app = getFirebaseApp();
      this.messaging = app.messaging();
    } catch (error) {
      console.warn('Firebase not configured, push notifications disabled');
    }
  }

  // ==================== SEND METHODS ====================

  /**
   * Send push notification to a single device
   */
  async sendToDevice(
    token: string,
    payload: PushNotificationPayload
  ): Promise<boolean> {
    if (!this.messaging) {
      console.warn('Push notifications not available');
      return false;
    }

    try {
      const message: admin.messaging.Message = {
        token,
        notification: {
          title: payload.title,
          body: payload.body,
          imageUrl: payload.imageUrl,
        },
        data: this.sanitizeData(payload.data),
        android: {
          priority: payload.priority === 'high' ? 'high' : 'normal',
          notification: {
            sound: 'default',
            channelId: payload.channelId || 'default',
            clickAction: 'FLUTTER_NOTIFICATION_CLICK',
          },
          ttl: (payload.ttl || 86400) * 1000, // Convert to milliseconds
        },
        apns: {
          payload: {
            aps: {
              alert: {
                title: payload.title,
                body: payload.body,
              },
              badge: payload.badge,
              sound: payload.sound || 'default',
              contentAvailable: true,
            },
          },
          headers: {
            'apns-priority': payload.priority === 'high' ? '10' : '5',
            'apns-expiration': Math.floor(Date.now() / 1000 + (payload.ttl || 86400)).toString(),
          },
        },
        webpush: {
          notification: {
            title: payload.title,
            body: payload.body,
            icon: payload.imageUrl,
          },
          fcmOptions: {
            link: payload.data?.link as string,
          },
        },
      };

      await this.messaging.send(message);
      return true;
    } catch (error: any) {
      // Handle invalid tokens
      if (
        error.code === 'messaging/invalid-registration-token' ||
        error.code === 'messaging/registration-token-not-registered'
      ) {
        return false;
      }

      console.error('Push notification error:', error);
      return false;
    }
  }

  /**
   * Send push notification to multiple devices
   */
  async sendToDevices(
    tokens: string[],
    payload: PushNotificationPayload
  ): Promise<BatchPushResult> {
    if (!this.messaging || tokens.length === 0) {
      return {
        successCount: 0,
        failureCount: tokens.length,
        invalidTokens: [],
      };
    }

    try {
      const message: admin.messaging.MulticastMessage = {
        tokens,
        notification: {
          title: payload.title,
          body: payload.body,
          imageUrl: payload.imageUrl,
        },
        data: this.sanitizeData(payload.data),
        android: {
          priority: payload.priority === 'high' ? 'high' : 'normal',
          notification: {
            sound: 'default',
            channelId: payload.channelId || 'default',
            clickAction: 'FLUTTER_NOTIFICATION_CLICK',
          },
        },
        apns: {
          payload: {
            aps: {
              alert: {
                title: payload.title,
                body: payload.body,
              },
              badge: payload.badge,
              sound: payload.sound || 'default',
            },
          },
        },
      };

      const response = await this.messaging.sendEachForMulticast(message);

      // Collect invalid tokens
      const invalidTokens: string[] = [];
      response.responses.forEach((res, idx) => {
        if (!res.success) {
          const error = res.error;
          if (
            error?.code === 'messaging/invalid-registration-token' ||
            error?.code === 'messaging/registration-token-not-registered'
          ) {
            invalidTokens.push(tokens[idx]);
          }
        }
      });

      return {
        successCount: response.successCount,
        failureCount: response.failureCount,
        invalidTokens,
      };
    } catch (error) {
      console.error('Batch push notification error:', error);
      return {
        successCount: 0,
        failureCount: tokens.length,
        invalidTokens: [],
      };
    }
  }

  /**
   * Send push notification to a user (all their devices)
   */
  async sendToUser(
    userId: string,
    payload: PushNotificationPayload,
    fcmTokens: FCMToken[]
  ): Promise<BatchPushResult> {
    if (fcmTokens.length === 0) {
      return {
        successCount: 0,
        failureCount: 0,
        invalidTokens: [],
      };
    }

    const tokens = fcmTokens.map((t) => t.token);
    return this.sendToDevices(tokens, payload);
  }

  /**
   * Send push notification to a topic
   */
  async sendToTopic(
    topic: string,
    payload: PushNotificationPayload
  ): Promise<boolean> {
    if (!this.messaging) {
      return false;
    }

    try {
      const message: admin.messaging.Message = {
        topic,
        notification: {
          title: payload.title,
          body: payload.body,
          imageUrl: payload.imageUrl,
        },
        data: this.sanitizeData(payload.data),
      };

      await this.messaging.send(message);
      return true;
    } catch (error) {
      console.error('Topic push notification error:', error);
      return false;
    }
  }

  // ==================== TOPIC MANAGEMENT ====================

  /**
   * Subscribe tokens to a topic
   */
  async subscribeToTopic(tokens: string[], topic: string): Promise<boolean> {
    if (!this.messaging || tokens.length === 0) {
      return false;
    }

    try {
      await this.messaging.subscribeToTopic(tokens, topic);
      return true;
    } catch (error) {
      console.error('Subscribe to topic error:', error);
      return false;
    }
  }

  /**
   * Unsubscribe tokens from a topic
   */
  async unsubscribeFromTopic(tokens: string[], topic: string): Promise<boolean> {
    if (!this.messaging || tokens.length === 0) {
      return false;
    }

    try {
      await this.messaging.unsubscribeFromTopic(tokens, topic);
      return true;
    } catch (error) {
      console.error('Unsubscribe from topic error:', error);
      return false;
    }
  }

  // ==================== BADGE MANAGEMENT ====================

  /**
   * Update badge count for iOS devices
   */
  async updateBadge(token: string, count: number): Promise<boolean> {
    if (!this.messaging) {
      return false;
    }

    try {
      const message: admin.messaging.Message = {
        token,
        apns: {
          payload: {
            aps: {
              badge: count,
              contentAvailable: true,
            },
          },
        },
      };

      await this.messaging.send(message);
      return true;
    } catch (error) {
      console.error('Update badge error:', error);
      return false;
    }
  }

  /**
   * Clear badge for iOS devices
   */
  async clearBadge(token: string): Promise<boolean> {
    return this.updateBadge(token, 0);
  }

  // ==================== HELPERS ====================

  /**
   * Sanitize data payload for FCM (all values must be strings)
   */
  private sanitizeData(
    data?: Record<string, string | number | boolean | undefined>
  ): Record<string, string> {
    if (!data) return {};

    const sanitized: Record<string, string> = {};
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) {
        sanitized[key] = String(value);
      }
    }
    return sanitized;
  }

  /**
   * Check if push service is available
   */
  isAvailable(): boolean {
    return this.messaging !== null;
  }
}

// Singleton pattern removed - use constructor injection
