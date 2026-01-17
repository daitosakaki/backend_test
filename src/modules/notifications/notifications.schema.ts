// backend/src/modules/notifications/notifications.schema.ts

/**
 * Notifications Module Validation Schemas
 * Zod schemas for request validation
 */

import { z } from 'zod';
import { Types } from 'mongoose';

// ==================== HELPERS ====================

const objectIdSchema = z.string().refine(
  (val) => Types.ObjectId.isValid(val),
  { message: 'Invalid ObjectId format' }
);

// ==================== NOTIFICATION TYPE SCHEMAS ====================

export const notificationTypeSchema = z.enum([
  // Social
  'like',
  'comment',
  'reply',
  'mention',
  'repost',
  'quote',
  // Follow
  'follow',
  'follow_request',
  'follow_accepted',
  // Messaging
  'message',
  // System
  'welcome',
  'account',
  'security',
  // Admin
  'admin_warning',
  'admin_action',
]);

export const notificationTargetTypeSchema = z.enum([
  'post',
  'comment',
  'user',
  'conversation',
  'system',
]);

export const notificationChannelSchema = z.enum([
  'push',
  'email',
  'sms',
  'in_app',
]);

// ==================== QUERY SCHEMAS ====================

export const getNotificationsQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(50).default(20),
  type: notificationTypeSchema.optional(),
  unreadOnly: z.coerce.boolean().default(false),
});

// ==================== NOTIFICATION SETTINGS SCHEMAS ====================

export const channelSettingsSchema = z.object({
  push: z.boolean().optional(),
  email: z.boolean().optional(),
  sms: z.boolean().optional(),
});

export const socialNotificationSettingsSchema = z.object({
  likes: z.boolean().optional(),
  comments: z.boolean().optional(),
  mentions: z.boolean().optional(),
  follows: z.boolean().optional(),
  reposts: z.boolean().optional(),
  quotes: z.boolean().optional(),
});

export const messageNotificationSettingsSchema = z.object({
  directMessages: z.boolean().optional(),
  groupMessages: z.boolean().optional(),
  messageRequests: z.boolean().optional(),
});

export const displaySettingsSchema = z.object({
  sound: z.boolean().optional(),
  vibration: z.boolean().optional(),
  showPreview: z.boolean().optional(),
  badgeCount: z.boolean().optional(),
});

export const quietHoursSettingsSchema = z.object({
  enabled: z.boolean().optional(),
  startTime: z
    .string()
    .regex(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Invalid time format (HH:MM)')
    .optional(),
  endTime: z
    .string()
    .regex(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Invalid time format (HH:MM)')
    .optional(),
});

export const updateNotificationSettingsSchema = z.object({
  channels: channelSettingsSchema.optional(),
  social: socialNotificationSettingsSchema.optional(),
  messages: messageNotificationSettingsSchema.optional(),
  display: displaySettingsSchema.optional(),
  quietHours: quietHoursSettingsSchema.optional(),
});

// ==================== DEVICE REGISTRATION SCHEMAS ====================

export const registerDeviceSchema = z.object({
  token: z.string().min(1, 'FCM token is required'),
  deviceId: z.string().min(1, 'Device ID is required'),
  platform: z.enum(['ios', 'android', 'web']),
});

export const unregisterDeviceSchema = z.object({
  deviceId: z.string().min(1, 'Device ID is required'),
});

// ==================== MARK READ SCHEMAS ====================

export const markReadSchema = z.object({
  notificationIds: z.array(objectIdSchema).optional(),
  markAll: z.boolean().optional(),
});

// ==================== CREATE NOTIFICATION SCHEMA (internal) ====================

export const createNotificationSchema = z.object({
  userId: objectIdSchema,
  type: notificationTypeSchema,
  actor: z.object({
    userId: objectIdSchema,
    username: z.string().optional(),
    displayName: z.string().optional(),
    avatar: z.string().optional(),
  }).optional(),
  target: z.object({
    type: notificationTargetTypeSchema,
    id: objectIdSchema,
    preview: z.string().max(200).optional(),
  }).optional(),
  content: z.object({
    title: z.string().max(100),
    body: z.string().max(500),
    imageUrl: z.string().url().optional(),
  }),
  data: z.record(z.union([z.string(), z.number(), z.boolean()])).optional(),
  channels: z.array(notificationChannelSchema).optional(),
});

// ==================== TYPE EXPORTS ====================

export type GetNotificationsQuery = z.infer<typeof getNotificationsQuerySchema>;
export type UpdateNotificationSettingsInput = z.infer<typeof updateNotificationSettingsSchema>;
export type RegisterDeviceInput = z.infer<typeof registerDeviceSchema>;
export type UnregisterDeviceInput = z.infer<typeof unregisterDeviceSchema>;
export type MarkReadInput = z.infer<typeof markReadSchema>;
export type CreateNotificationInput = z.infer<typeof createNotificationSchema>;
