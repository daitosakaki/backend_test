// backend/src/modules/notifications/index.ts

/**
 * Notifications Module
 * Push and in-app notification management
 *
 * Features:
 * - In-app notifications
 * - Push notifications via FCM
 * - Notification preferences
 * - Channel settings (push, email, sms)
 * - Social notification settings (likes, comments, mentions, follows)
 * - Message notification settings
 * - Display settings (sound, vibration, preview, badge)
 * - Quiet hours support
 * - Device registration for push
 * - Batch read operations
 * - Event-driven notification creation
 * - TTL-based auto-cleanup (90 days)
 */

import { FastifyPluginAsync } from 'fastify';
import { notificationsRoutes } from './notifications.routes.js';
import { CacheService } from '../../shared/cache/cache.service.js';
import { PushService } from './push.service.js';
import { NotificationsService } from './notifications.service.js';

// ==================== MODULE PLUGIN ====================

export const notificationsModule: FastifyPluginAsync = async (fastify) => {
  // Initialize services with dependency injection
  const cacheService = new CacheService(fastify.redis);
  const pushService = new PushService(cacheService);
  const notificationsService = new NotificationsService(pushService, cacheService);

  // Decorate fastify instance with services
  fastify.decorate('notificationsService', notificationsService);
  fastify.decorate('pushService', pushService);

  // Register notification routes
  await fastify.register(notificationsRoutes);

  fastify.log.info('Notifications module registered');
};

// ==================== TYPE AUGMENTATION ====================

declare module 'fastify' {
  interface FastifyInstance {
    notificationsService: NotificationsService;
    pushService: PushService;
  }
}

// ==================== EXPORTS ====================

// Types
export type {
  NotificationType,
  NotificationTargetType,
  NotificationChannel,
  NotificationActor,
  NotificationTarget,
  NotificationContent,
  NotificationData,
  INotification,
  ChannelSettings,
  SocialNotificationSettings,
  MessageNotificationSettings,
  DisplaySettings,
  QuietHoursSettings,
  INotificationSettings,
  FCMToken,
  PushNotificationPayload,
  BatchPushResult,
  CreateNotificationDto,
  UpdateNotificationSettingsDto,
  RegisterDeviceDto,
  NotificationResponse,
  NotificationSettingsResponse,
  UnreadCountResponse,
  GetNotificationsQuery,
  NotificationCreatedEvent,
  NotificationReadEvent,
} from './notifications.types.js';

// Schemas
export * from './notifications.schema.js';

// Models
export {
  Notification,
  NotificationDocument,
  NotificationModel,
} from './notifications.model.js';

export {
  NotificationSettings,
  NotificationSettingsDocument,
  NotificationSettingsModel,
} from './notification-settings.model.js';

// Services
export { NotificationsService } from './notifications.service.js';
export { PushService } from './push.service.js';
