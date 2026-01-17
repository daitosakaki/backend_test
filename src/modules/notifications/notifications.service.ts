// backend/src/modules/notifications/notifications.service.ts

/**
 * Notifications Service
 * In-app and push notification management
 */

import { Types } from 'mongoose';
import { Notification, NotificationDocument } from './notifications.model.js';
import { NotificationSettings, NotificationSettingsDocument } from './notification-settings.model.js';
import { PushService } from './push.service.js';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import { emitter } from '../../shared/events/emitter.js';
import { CacheService } from '../../shared/cache/cache.service.js';
import { CACHE_TTL, REDIS_KEYS } from '../../config/constants.js';
import {
  CreateNotificationDto,
  UpdateNotificationSettingsDto,
  GetNotificationsQuery,
  NotificationResponse,
  NotificationSettingsResponse,
  UnreadCountResponse,
  NotificationType,
  FCMToken,
  PushNotificationPayload,
} from './notifications.types.js';

// ==================== TYPES ====================

interface PaginatedNotificationsResult {
  notifications: NotificationResponse[];
  pagination: {
    hasMore: boolean;
    nextCursor: string | null;
  };
}

// ==================== SERVICE ====================

export class NotificationsService {
  constructor(
    private pushService: PushService,
    private cacheService?: CacheService
  ) {

    // Setup event listeners
    this.setupEventListeners();
  }

  // ==================== EVENT LISTENERS ====================

  private setupEventListeners(): void {
    // Social events
    emitter.on('post.liked', async (data) => {
      await this.handlePostLiked(data);
    });

    emitter.on('post.commented', async (data) => {
      await this.handlePostCommented(data);
    });

    emitter.on('user.followed', async (data) => {
      await this.handleUserFollowed(data);
    });

    emitter.on('user.mentioned', async (data) => {
      await this.handleUserMentioned(data);
    });

    emitter.on('message.sent', async (data) => {
      await this.handleMessageSent(data);
    });
  }

  // ==================== EVENT HANDLERS ====================

  private async handlePostLiked(data: {
    postId: string;
    postAuthorId: string;
    likerId: string;
    likerUsername: string;
    likerDisplayName: string;
    likerAvatar?: string;
  }): Promise<void> {
    // Don't notify if user liked their own post
    if (data.postAuthorId === data.likerId) return;

    await this.create({
      userId: data.postAuthorId,
      type: 'like',
      actor: {
        userId: data.likerId,
        username: data.likerUsername,
        displayName: data.likerDisplayName,
        avatar: data.likerAvatar,
      },
      target: {
        type: 'post',
        id: data.postId,
      },
      content: {
        title: 'New Like',
        body: `${data.likerDisplayName} liked your post`,
      },
    });
  }

  private async handlePostCommented(data: {
    postId: string;
    postAuthorId: string;
    commenterId: string;
    commenterUsername: string;
    commenterDisplayName: string;
    commenterAvatar?: string;
    commentPreview: string;
    isReply?: boolean;
    parentCommentAuthorId?: string;
  }): Promise<void> {
    // Don't notify if user commented on their own post
    if (data.postAuthorId === data.commenterId) return;

    const type: NotificationType = data.isReply ? 'reply' : 'comment';
    const recipientId = data.isReply && data.parentCommentAuthorId
      ? data.parentCommentAuthorId
      : data.postAuthorId;

    await this.create({
      userId: recipientId,
      type,
      actor: {
        userId: data.commenterId,
        username: data.commenterUsername,
        displayName: data.commenterDisplayName,
        avatar: data.commenterAvatar,
      },
      target: {
        type: 'post',
        id: data.postId,
        preview: data.commentPreview,
      },
      content: {
        title: data.isReply ? 'New Reply' : 'New Comment',
        body: `${data.commenterDisplayName} ${data.isReply ? 'replied to your comment' : 'commented on your post'}`,
      },
    });
  }

  private async handleUserFollowed(data: {
    followerId: string;
    followerUsername: string;
    followerDisplayName: string;
    followerAvatar?: string;
    followingId: string;
  }): Promise<void> {
    await this.create({
      userId: data.followingId,
      type: 'follow',
      actor: {
        userId: data.followerId,
        username: data.followerUsername,
        displayName: data.followerDisplayName,
        avatar: data.followerAvatar,
      },
      target: {
        type: 'user',
        id: data.followerId,
      },
      content: {
        title: 'New Follower',
        body: `${data.followerDisplayName} started following you`,
      },
    });
  }

  private async handleUserMentioned(data: {
    mentionedUserId: string;
    mentionerId: string;
    mentionerUsername: string;
    mentionerDisplayName: string;
    mentionerAvatar?: string;
    postId: string;
    postPreview: string;
  }): Promise<void> {
    // Don't notify if user mentioned themselves
    if (data.mentionedUserId === data.mentionerId) return;

    await this.create({
      userId: data.mentionedUserId,
      type: 'mention',
      actor: {
        userId: data.mentionerId,
        username: data.mentionerUsername,
        displayName: data.mentionerDisplayName,
        avatar: data.mentionerAvatar,
      },
      target: {
        type: 'post',
        id: data.postId,
        preview: data.postPreview,
      },
      content: {
        title: 'New Mention',
        body: `${data.mentionerDisplayName} mentioned you in a post`,
      },
    });
  }

  private async handleMessageSent(data: {
    conversationId: string;
    senderId: string;
    senderUsername: string;
    senderDisplayName: string;
    senderAvatar?: string;
    recipientIds: string[];
  }): Promise<void> {
    // Create notifications for offline users
    for (const recipientId of data.recipientIds) {
      // Check if recipient is online (skip push if online)
      const isOnline = await this.checkUserOnline(recipientId);
      if (isOnline) continue;

      await this.create({
        userId: recipientId,
        type: 'message',
        actor: {
          userId: data.senderId,
          username: data.senderUsername,
          displayName: data.senderDisplayName,
          avatar: data.senderAvatar,
        },
        target: {
          type: 'conversation',
          id: data.conversationId,
        },
        content: {
          title: 'New Message',
          body: `${data.senderDisplayName} sent you a message`,
        },
        channels: ['push'], // Only push for messages
      });
    }
  }

  // ==================== CREATE NOTIFICATION ====================

  /**
   * Create a new notification
   */
  async create(dto: CreateNotificationDto): Promise<NotificationDocument> {
    const userId = new Types.ObjectId(dto.userId);

    // Check user settings
    const shouldNotify = await NotificationSettings.shouldSendNotification(
      userId,
      dto.type,
      'push'
    );

    // Create in-app notification
    const notification = await Notification.create({
      userId,
      type: dto.type,
      actor: dto.actor
        ? {
            userId: new Types.ObjectId(dto.actor.userId),
            username: dto.actor.username,
            displayName: dto.actor.displayName,
            avatar: dto.actor.avatar,
          }
        : undefined,
      target: dto.target
        ? {
            type: dto.target.type,
            id: new Types.ObjectId(dto.target.id),
            preview: dto.target.preview,
          }
        : undefined,
      content: dto.content,
      data: dto.data,
      channels: dto.channels || ['in_app', 'push'],
    });

    // Send push notification if enabled
    if (shouldNotify && this.pushService.isAvailable()) {
      await this.sendPushForNotification(notification, dto.userId);
    }

    // Invalidate unread count cache
    if (this.cacheService) {
      await this.cacheService.del(`${REDIS_KEYS.USER}:${dto.userId}:unread_notifications`);
    }

    // Emit event
    emitter.emit('notification.created', {
      notification,
      sendPush: shouldNotify,
    });

    return notification;
  }

  // ==================== GET NOTIFICATIONS ====================

  /**
   * Get user's notifications with pagination
   */
  async getNotifications(
    userId: string,
    query: GetNotificationsQuery
  ): Promise<PaginatedNotificationsResult> {
    const limit = query.limit || 20;

    const notifications = await Notification.findByUser(userId, {
      limit,
      cursor: query.cursor,
      type: query.type,
      unreadOnly: query.unreadOnly,
    });

    // Check if has more
    const hasMore = notifications.length > limit;
    const resultNotifications = hasMore ? notifications.slice(0, limit) : notifications;

    // Generate next cursor
    let nextCursor: string | null = null;
    if (hasMore && resultNotifications.length > 0) {
      const lastNotification = resultNotifications[resultNotifications.length - 1];
      nextCursor = Buffer.from(
        JSON.stringify({ createdAt: lastNotification.createdAt.toISOString() })
      ).toString('base64url');
    }

    return {
      notifications: resultNotifications.map((n) => this.formatNotificationResponse(n)),
      pagination: {
        hasMore,
        nextCursor,
      },
    };
  }

  /**
   * Get unread notification count
   */
  async getUnreadCount(userId: string): Promise<UnreadCountResponse> {
    // Check cache first
    if (this.cacheService) {
      const cached = await this.cacheService.get<number>(
        `${REDIS_KEYS.USER}:${userId}:unread_notifications`
      );
      if (cached !== null) {
        return { count: cached };
      }
    }

    const count = await Notification.getUnreadCount(userId);

    // Cache result
    if (this.cacheService) {
      await this.cacheService.set(
        `${REDIS_KEYS.USER}:${userId}:unread_notifications`,
        count,
        CACHE_TTL.UNREAD_COUNT
      );
    }

    return { count };
  }

  // ==================== MARK AS READ ====================

  /**
   * Mark single notification as read
   */
  async markAsRead(notificationId: string, userId: string): Promise<void> {
    const notification = await Notification.findOne({
      _id: new Types.ObjectId(notificationId),
      userId: new Types.ObjectId(userId),
    });

    if (!notification) {
      throw AppError.notFound('Notification', ERROR_CODES.NOT_FOUND);
    }

    await notification.markAsRead();

    // Invalidate cache
    if (this.cacheService) {
      await this.cacheService.del(`${REDIS_KEYS.USER}:${userId}:unread_notifications`);
    }
  }

  /**
   * Mark multiple notifications as read
   */
  async markManyAsRead(userId: string, notificationIds: string[]): Promise<number> {
    const count = await Notification.markManyAsRead(userId, notificationIds);

    // Invalidate cache
    if (this.cacheService) {
      await this.cacheService.del(`${REDIS_KEYS.USER}:${userId}:unread_notifications`);
    }

    return count;
  }

  /**
   * Mark all notifications as read
   */
  async markAllAsRead(userId: string): Promise<number> {
    const count = await Notification.markAllAsRead(userId);

    // Invalidate cache
    if (this.cacheService) {
      await this.cacheService.del(`${REDIS_KEYS.USER}:${userId}:unread_notifications`);
    }

    return count;
  }

  // ==================== SETTINGS ====================

  /**
   * Get user's notification settings
   */
  async getSettings(userId: string): Promise<NotificationSettingsResponse> {
    const settings = await NotificationSettings.findOrCreate(userId);
    return this.formatSettingsResponse(settings);
  }

  /**
   * Update user's notification settings
   */
  async updateSettings(
    userId: string,
    dto: UpdateNotificationSettingsDto
  ): Promise<NotificationSettingsResponse> {
    const settings = await NotificationSettings.findOrCreate(userId);

    // Apply updates
    if (dto.channels) {
      Object.assign(settings.channels, dto.channels);
    }
    if (dto.social) {
      Object.assign(settings.social, dto.social);
    }
    if (dto.messages) {
      Object.assign(settings.messages, dto.messages);
    }
    if (dto.display) {
      Object.assign(settings.display, dto.display);
    }
    if (dto.quietHours) {
      Object.assign(settings.quietHours, dto.quietHours);
    }

    await settings.save();

    return this.formatSettingsResponse(settings);
  }

  // ==================== DEVICE REGISTRATION ====================

  /**
   * Register a device for push notifications
   * Note: FCM tokens are stored in User model
   */
  async registerDevice(
    userId: string,
    token: string,
    deviceId: string,
    platform: 'ios' | 'android' | 'web'
  ): Promise<void> {
    // This would typically update the User model's fcmTokens array
    // Implementation depends on User model structure
    emitter.emit('device.registered', {
      userId,
      token,
      deviceId,
      platform,
    });
  }

  /**
   * Unregister a device
   */
  async unregisterDevice(userId: string, deviceId: string): Promise<void> {
    emitter.emit('device.unregistered', {
      userId,
      deviceId,
    });
  }

  // ==================== HELPERS ====================

  /**
   * Send push notification for a notification document
   */
  private async sendPushForNotification(
    notification: NotificationDocument,
    userId: string
  ): Promise<void> {
    // Get user's FCM tokens (would be fetched from User model)
    // For now, emit an event that can be handled by user module
    emitter.emit('push.send', {
      userId,
      payload: {
        title: notification.content.title,
        body: notification.content.body,
        imageUrl: notification.content.imageUrl,
        data: {
          notificationId: notification._id.toString(),
          type: notification.type,
          targetType: notification.target?.type,
          targetId: notification.target?.id.toString(),
          actorId: notification.actor?.userId.toString(),
        },
      } as PushNotificationPayload,
    });
  }

  /**
   * Check if user is online
   */
  private async checkUserOnline(userId: string): Promise<boolean> {
    if (!this.cacheService) return false;

    const exists = await this.cacheService.exists(`online:${userId}`);
    return exists;
  }

  /**
   * Format notification for API response
   */
  private formatNotificationResponse(
    notification: NotificationDocument
  ): NotificationResponse {
    return {
      id: notification._id.toString(),
      type: notification.type,
      actor: notification.actor
        ? {
            id: notification.actor.userId.toString(),
            username: notification.actor.username,
            displayName: notification.actor.displayName,
            avatar: notification.actor.avatar,
          }
        : undefined,
      target: notification.target
        ? {
            type: notification.target.type,
            id: notification.target.id.toString(),
            preview: notification.target.preview,
          }
        : undefined,
      content: notification.content,
      isRead: notification.isRead,
      createdAt: notification.createdAt.toISOString(),
    };
  }

  /**
   * Format settings for API response
   */
  private formatSettingsResponse(
    settings: NotificationSettingsDocument
  ): NotificationSettingsResponse {
    return {
      channels: settings.channels,
      social: settings.social,
      messages: settings.messages,
      display: settings.display,
      quietHours: settings.quietHours,
    };
  }
}

// Singleton pattern removed - use constructor injection
