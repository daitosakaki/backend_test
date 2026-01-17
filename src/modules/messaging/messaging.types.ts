// backend/src/modules/messaging/messaging.types.ts

/**
 * Messaging Module Types
 * E2EE messaging type definitions
 */

import { Types } from 'mongoose';

// ==================== CONVERSATION TYPES ====================

export type ConversationType = 'direct' | 'group' | 'listing' | 'dating';

export type ParticipantRole = 'member' | 'admin';

export type ConversationStatus = 'active' | 'deleted';

export interface ConversationParticipant {
  userId: Types.ObjectId | string;
  role: ParticipantRole;
  joinedAt: Date;
  lastReadAt?: Date;
  lastReadMessageId?: Types.ObjectId | string;
  unreadCount: number;
  isArchived: boolean;
  isMuted: boolean;
  mutedUntil?: Date;
  isDeleted: boolean;
}

export interface ConversationGroup {
  name?: string;
  avatar?: string;
  description?: string;
}

export interface ConversationRelatedTo {
  type: 'listing' | 'match';
  id: Types.ObjectId | string;
}

export interface ConversationLastMessage {
  messageId: Types.ObjectId | string;
  senderId: Types.ObjectId | string;
  preview: string;
  type: MessageType;
  sentAt: Date;
}

export interface IConversation {
  _id: Types.ObjectId;
  type: ConversationType;
  participants: ConversationParticipant[];
  group?: ConversationGroup;
  relatedTo?: ConversationRelatedTo;
  lastMessage?: ConversationLastMessage;
  messagesCount: number;
  status: ConversationStatus;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== MESSAGE TYPES ====================

export type MessageType = 'text' | 'image' | 'video' | 'voice' | 'file' | 'system';

export type SystemEventType = 'created' | 'user_joined' | 'user_left' | 'renamed';

export interface EncryptedContent {
  content: string; // Base64 encrypted message
  nonce: string; // Base64 nonce
  algorithm: string; // Default: x25519-aes256gcm
}

export interface MessageMedia {
  url: string;
  thumbnailUrl?: string;
  mimeType: string;
  size: number; // bytes
  width?: number;
  height?: number;
  duration?: number; // audio/video: seconds
  fileName?: string;
}

export interface DeliveryStatus {
  userId: Types.ObjectId | string;
  at: Date;
}

export interface MessageStatus {
  sent: Date;
  delivered: DeliveryStatus[];
  read: DeliveryStatus[];
}

export interface SystemEvent {
  type: SystemEventType;
  data?: Record<string, unknown>;
}

export interface IMessage {
  _id: Types.ObjectId;
  conversationId: Types.ObjectId;
  senderId: Types.ObjectId;
  type: MessageType;
  encrypted: EncryptedContent;
  media?: MessageMedia;
  replyTo?: Types.ObjectId;
  status: MessageStatus;
  deletedFor: Types.ObjectId[];
  systemEvent?: SystemEvent;
  createdAt: Date;
}

// ==================== SETTINGS TYPES ====================

export type MediaAutoDownload = 'always' | 'wifi' | 'never';

export type AutoDeleteMessages = 'off' | '24h' | '7d' | '30d';

export interface QuietHours {
  enabled: boolean;
  startTime?: string; // "23:00"
  endTime?: string; // "07:00"
}

export interface IMessagingSettings {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  showOnlineStatus: boolean;
  showLastSeen: boolean;
  showTypingIndicator: boolean;
  showReadReceipts: boolean;
  mediaAutoDownload: MediaAutoDownload;
  autoDeleteMessages: AutoDeleteMessages;
  quietHours: QuietHours;
  blockedUsers: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

// ==================== DTO TYPES ====================

export interface CreateConversationDto {
  participantIds: string[];
  type?: ConversationType;
  group?: ConversationGroup;
  relatedTo?: ConversationRelatedTo;
}

export interface SendMessageDto {
  type: MessageType;
  encrypted: EncryptedContent;
  media?: MessageMedia;
  replyTo?: string;
  tempId?: string; // Client-side temporary ID
}

export interface UpdateConversationDto {
  isArchived?: boolean;
  isMuted?: boolean;
  mutedUntil?: string;
}

export interface UpdateMessagingSettingsDto {
  showOnlineStatus?: boolean;
  showLastSeen?: boolean;
  showTypingIndicator?: boolean;
  showReadReceipts?: boolean;
  mediaAutoDownload?: MediaAutoDownload;
  autoDeleteMessages?: AutoDeleteMessages;
  quietHours?: QuietHours;
}

// ==================== RESPONSE TYPES ====================

export interface ConversationResponse {
  id: string;
  type: ConversationType;
  participants: ParticipantResponse[];
  group?: ConversationGroup;
  lastMessage?: LastMessageResponse;
  unreadCount: number;
  isArchived: boolean;
  isMuted: boolean;
  mutedUntil?: string;
  messagesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ParticipantResponse {
  id: string;
  username: string;
  displayName: string;
  avatar?: string;
  isOnline: boolean;
  lastSeenAt?: string;
}

export interface LastMessageResponse {
  id: string;
  senderId: string;
  preview: string;
  type: MessageType;
  sentAt: string;
}

export interface MessageResponse {
  id: string;
  conversationId: string;
  senderId: string;
  type: MessageType;
  encrypted: EncryptedContent;
  media?: MessageMedia;
  replyTo?: string;
  status: {
    sent: string;
    delivered: Array<{ userId: string; at: string }>;
    read: Array<{ userId: string; at: string }>;
  };
  createdAt: string;
}

export interface MessagingSettingsResponse {
  showOnlineStatus: boolean;
  showLastSeen: boolean;
  showTypingIndicator: boolean;
  showReadReceipts: boolean;
  mediaAutoDownload: MediaAutoDownload;
  autoDeleteMessages: AutoDeleteMessages;
  quietHours: QuietHours;
}

// ==================== QUERY TYPES ====================

export interface GetConversationsQuery {
  cursor?: string;
  limit?: number;
  archived?: boolean;
}

export interface GetMessagesQuery {
  cursor?: string;
  limit?: number;
  before?: string;
  after?: string;
}
