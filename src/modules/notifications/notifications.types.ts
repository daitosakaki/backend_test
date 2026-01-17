// backend/src/modules/notifications/notifications.types.ts

/**
 * Notifications Module Types
 * Push and in-app notification type definitions
 */

import { Types } from 'mongoose';

// ==================== NOTIFICATION TYPES ====================

export type NotificationType =
  // Social
  | 'like'
  | 'comment'
  | 'reply'
  | 'mention'
  | 'repost'
  | 'quote'
  // Follow
  | 'follow'
  | 'follow_request'
  | 'follow_accepted'
  // Messaging
  | 'message'
  // System
  | 'welcome'
  | 'account'
  | 'security'
  // Admin
  | 'admin_warning'
  | 'admin_action';

export type NotificationTargetType =
  | 'post'
  | 'comment'
  | 'user'
  | 'conversation'
  | 'system';

export type NotificationChannel = 'push' | 'email' | 'sms' | 'in_app';

// ==================== NOTIFICATION INTERFACES ====================

export interface NotificationActor {
  userId: Types.ObjectId | string;
  username?: string;
  displayName?: string;
  avatar?: string;
}

export interface NotificationTarget {
  type: NotificationTargetType;
  id: Types.ObjectId | string;
  preview?: string; // Preview text (e.g., post excerpt)
}

export interface NotificationContent {
  title: string;
  body: string;
  imageUrl?: string;
}

export interface NotificationData {
  [key: string]: string | number | boolean | undefined;
}

export interface INotification {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  type: NotificationType;
  actor?: NotificationActor;
  target?: NotificationTarget;
  content: NotificationContent;
  data?: NotificationData;
  isRead: boolean;
  readAt?: Date;
  channels: NotificationChannel[];
  expiresAt?: Date;
  createdAt: Date;
}

// ==================== NOTIFICATION SETTINGS TYPES ====================

export interface ChannelSettings {
  push: boolean;
  email: boolean;
  sms: boolean;
}

export interface SocialNotificationSettings {
  likes: boolean;
  comments: boolean;
  mentions: boolean;
  follows: boolean;
  reposts: boolean;
  quotes: boolean;
}

export interface MessageNotificationSettings {
  directMessages: boolean;
  groupMessages: boolean;
  messageRequests: boolean;
}

export interface DisplaySettings {
  sound: boolean;
  vibration: boolean;
  showPreview: boolean;
  badgeCount: boolean;
}

export interface QuietHoursSettings {
  enabled: boolean;
  startTime?: string; // "23:00"
  endTime?: string; // "07:00"
}

export interface INotificationSettings {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  channels: ChannelSettings;
  social: SocialNotificationSettings;
  messages: MessageNotificationSettings;
  display: DisplaySettings;
  quietHours: QuietHoursSettings;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== FCM TYPES ====================

export interface FCMToken {
  token: string;
  deviceId: string;
  platform: 'ios' | 'android' | 'web';
  createdAt: Date;
  lastUsedAt?: Date;
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  imageUrl?: string;
  data?: NotificationData;
  badge?: number;
  sound?: string;
  channelId?: string; // Android notification channel
  priority?: 'high' | 'normal';
  ttl?: number; // Time to live in seconds
}

export interface BatchPushResult {
  successCount: number;
  failureCount: number;
  invalidTokens: string[];
}

// ==================== DTO TYPES ====================

export interface CreateNotificationDto {
  userId: string;
  type: NotificationType;
  actor?: {
    userId: string;
    username?: string;
    displayName?: string;
    avatar?: string;
  };
  target?: {
    type: NotificationTargetType;
    id: string;
    preview?: string;
  };
  content: {
    title: string;
    body: string;
    imageUrl?: string;
  };
  data?: NotificationData;
  channels?: NotificationChannel[];
}

export interface UpdateNotificationSettingsDto {
  channels?: Partial<ChannelSettings>;
  social?: Partial<SocialNotificationSettings>;
  messages?: Partial<MessageNotificationSettings>;
  display?: Partial<DisplaySettings>;
  quietHours?: Partial<QuietHoursSettings>;
}

export interface RegisterDeviceDto {
  token: string;
  deviceId: string;
  platform: 'ios' | 'android' | 'web';
}

// ==================== RESPONSE TYPES ====================

export interface NotificationResponse {
  id: string;
  type: NotificationType;
  actor?: {
    id: string;
    username?: string;
    displayName?: string;
    avatar?: string;
  };
  target?: {
    type: NotificationTargetType;
    id: string;
    preview?: string;
  };
  content: NotificationContent;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationSettingsResponse {
  channels: ChannelSettings;
  social: SocialNotificationSettings;
  messages: MessageNotificationSettings;
  display: DisplaySettings;
  quietHours: QuietHoursSettings;
}

export interface UnreadCountResponse {
  count: number;
}

// ==================== QUERY TYPES ====================

export interface GetNotificationsQuery {
  cursor?: string;
  limit?: number;
  type?: NotificationType;
  unreadOnly?: boolean;
}

// ==================== EVENT TYPES ====================

export interface NotificationCreatedEvent {
  notification: INotification;
  sendPush: boolean;
}

export interface NotificationReadEvent {
  notificationId: string;
  userId: string;
}
