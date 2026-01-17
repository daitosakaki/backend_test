// backend/src/modules/messaging/messaging.schema.ts

/**
 * Messaging Module Validation Schemas
 * Zod schemas for request validation
 */

import { z } from 'zod';
import { Types } from 'mongoose';

// ==================== HELPERS ====================

const objectIdSchema = z.string().refine(
  (val) => Types.ObjectId.isValid(val),
  { message: 'Invalid ObjectId format' }
);

// ==================== ENCRYPTED CONTENT ====================

export const encryptedContentSchema = z.object({
  content: z.string().min(1, 'Encrypted content is required'),
  nonce: z.string().min(1, 'Nonce is required'),
  algorithm: z.string().default('x25519-aes256gcm'),
});

// ==================== MEDIA ====================

export const messageMediaSchema = z.object({
  url: z.string().url('Invalid media URL'),
  thumbnailUrl: z.string().url().optional(),
  mimeType: z.string().min(1, 'MIME type is required'),
  size: z.number().positive('Size must be positive'),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
  duration: z.number().positive().optional(),
  fileName: z.string().max(255).optional(),
});

// ==================== CONVERSATION SCHEMAS ====================

export const conversationTypeSchema = z.enum(['direct', 'group', 'listing', 'dating']);

export const conversationGroupSchema = z.object({
  name: z.string().max(100, 'Group name too long').optional(),
  avatar: z.string().url().optional(),
  description: z.string().max(500, 'Description too long').optional(),
});

export const conversationRelatedToSchema = z.object({
  type: z.enum(['listing', 'match']),
  id: objectIdSchema,
});

export const createConversationSchema = z.object({
  participantIds: z
    .array(objectIdSchema)
    .min(1, 'At least one participant required')
    .max(50, 'Maximum 50 participants allowed'),
  type: conversationTypeSchema.default('direct'),
  group: conversationGroupSchema.optional(),
  relatedTo: conversationRelatedToSchema.optional(),
}).refine(
  (data) => {
    // Direct conversations must have exactly 1 other participant
    if (data.type === 'direct' && data.participantIds.length !== 1) {
      return false;
    }
    // Group conversations need name
    if (data.type === 'group' && (!data.group || !data.group.name)) {
      return false;
    }
    return true;
  },
  {
    message: 'Invalid conversation configuration',
  }
);

export const updateConversationSchema = z.object({
  isArchived: z.boolean().optional(),
  isMuted: z.boolean().optional(),
  mutedUntil: z.string().datetime().optional(),
});

export const getConversationsQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(50).default(20),
  archived: z.coerce.boolean().default(false),
});

// ==================== MESSAGE SCHEMAS ====================

export const messageTypeSchema = z.enum(['text', 'image', 'video', 'voice', 'file', 'system']);

export const sendMessageSchema = z.object({
  type: messageTypeSchema.default('text'),
  encrypted: encryptedContentSchema,
  media: messageMediaSchema.optional(),
  replyTo: objectIdSchema.optional(),
  tempId: z.string().uuid().optional(),
}).refine(
  (data) => {
    // Media messages must have media field
    if (['image', 'video', 'voice', 'file'].includes(data.type) && !data.media) {
      return false;
    }
    return true;
  },
  {
    message: 'Media field required for media messages',
  }
);

export const getMessagesQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(100).default(50),
  before: z.string().datetime().optional(),
  after: z.string().datetime().optional(),
});

export const markAsReadSchema = z.object({
  messageId: objectIdSchema,
});

// ==================== SETTINGS SCHEMAS ====================

export const mediaAutoDownloadSchema = z.enum(['always', 'wifi', 'never']);

export const autoDeleteMessagesSchema = z.enum(['off', '24h', '7d', '30d']);

export const quietHoursSchema = z.object({
  enabled: z.boolean().default(false),
  startTime: z
    .string()
    .regex(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Invalid time format (HH:MM)')
    .optional(),
  endTime: z
    .string()
    .regex(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Invalid time format (HH:MM)')
    .optional(),
});

export const updateMessagingSettingsSchema = z.object({
  showOnlineStatus: z.boolean().optional(),
  showLastSeen: z.boolean().optional(),
  showTypingIndicator: z.boolean().optional(),
  showReadReceipts: z.boolean().optional(),
  mediaAutoDownload: mediaAutoDownloadSchema.optional(),
  autoDeleteMessages: autoDeleteMessagesSchema.optional(),
  quietHours: quietHoursSchema.optional(),
});

// ==================== WEBSOCKET EVENT SCHEMAS ====================

export const wsAuthenticateSchema = z.object({
  token: z.string().min(1, 'Token required'),
});

export const wsMessageSendSchema = z.object({
  conversationId: objectIdSchema,
  type: messageTypeSchema.default('text'),
  encrypted: encryptedContentSchema,
  media: messageMediaSchema.optional(),
  replyTo: objectIdSchema.optional(),
  tempId: z.string().uuid().optional(),
});

export const wsMessageDeliveredSchema = z.object({
  messageId: objectIdSchema,
});

export const wsMessageReadSchema = z.object({
  conversationId: objectIdSchema,
  messageId: objectIdSchema,
});

export const wsTypingSchema = z.object({
  conversationId: objectIdSchema,
});

export const wsConversationJoinSchema = z.object({
  conversationId: objectIdSchema,
});

export const wsKeysGetSchema = z.object({
  userId: objectIdSchema,
});

export const wsPresenceUpdateSchema = z.object({
  status: z.enum(['online', 'away', 'offline']),
});

// ==================== TYPE EXPORTS ====================

export type CreateConversationInput = z.infer<typeof createConversationSchema>;
export type UpdateConversationInput = z.infer<typeof updateConversationSchema>;
export type GetConversationsQuery = z.infer<typeof getConversationsQuerySchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type GetMessagesQuery = z.infer<typeof getMessagesQuerySchema>;
export type MarkAsReadInput = z.infer<typeof markAsReadSchema>;
export type UpdateMessagingSettingsInput = z.infer<typeof updateMessagingSettingsSchema>;
export type WsMessageSendInput = z.infer<typeof wsMessageSendSchema>;
