// backend/test/helpers/factories/message.factory.ts

/**
 * Message Factory
 * Factory for generating test message and conversation data
 */

import { Types } from 'mongoose';

// ==================== TYPES ====================

export type MessageType = 'text' | 'image' | 'video' | 'audio' | 'file' | 'system';
export type MessageStatus = 'sent' | 'delivered' | 'read';
export type ConversationType = 'direct' | 'group';

export interface MessageData {
  _id?: Types.ObjectId;
  conversationId: Types.ObjectId;
  senderId: Types.ObjectId;
  type: MessageType;
  content?: {
    text?: string;
    encryptedText?: string;
    mediaUrl?: string;
    mediaType?: string;
    fileName?: string;
    fileSize?: number;
    duration?: number;
    thumbnail?: string;
    blurhash?: string;
  };
  replyToId?: Types.ObjectId;
  forwardedFromId?: Types.ObjectId;
  status: MessageStatus;
  readBy: Array<{
    userId: Types.ObjectId;
    readAt: Date;
  }>;
  deliveredTo: Array<{
    userId: Types.ObjectId;
    deliveredAt: Date;
  }>;
  isEdited: boolean;
  isDeleted: boolean;
  deletedForUserIds: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

export interface ConversationData {
  _id?: Types.ObjectId;
  type: ConversationType;
  participants: Array<{
    userId: Types.ObjectId;
    joinedAt: Date;
    isAdmin?: boolean;
    isMuted?: boolean;
    mutedUntil?: Date;
  }>;
  lastMessage?: {
    messageId: Types.ObjectId;
    content: string;
    senderId: Types.ObjectId;
    sentAt: Date;
  };
  groupInfo?: {
    name: string;
    description?: string;
    avatar?: string;
    createdBy: Types.ObjectId;
  };
  unreadCounts: Record<string, number>;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateMessageOptions {
  withId?: boolean;
  conversationId?: Types.ObjectId | string;
  senderId?: Types.ObjectId | string;
  type?: MessageType;
  content?: string;
  withMedia?: boolean;
  isReply?: boolean;
  replyToId?: Types.ObjectId;
  status?: MessageStatus;
  isDeleted?: boolean;
}

export interface CreateConversationOptions {
  withId?: boolean;
  type?: ConversationType;
  participantIds?: (Types.ObjectId | string)[];
  groupName?: string;
  withLastMessage?: boolean;
}

// ==================== COUNTERS ====================

let messageCounter = 0;
let conversationCounter = 0;

function getNextMessageCounter(): number {
  return ++messageCounter;
}

function getNextConversationCounter(): number {
  return ++conversationCounter;
}

export function resetMessageCounter(): void {
  messageCounter = 0;
}

export function resetConversationCounter(): void {
  conversationCounter = 0;
}

// ==================== MESSAGE FACTORY ====================

/**
 * Create message data
 */
export function createMessageData(options: CreateMessageOptions = {}): MessageData {
  const counter = getNextMessageCounter();

  const message: MessageData = {
    conversationId: options.conversationId
      ? new Types.ObjectId(options.conversationId.toString())
      : new Types.ObjectId(),
    senderId: options.senderId
      ? new Types.ObjectId(options.senderId.toString())
      : new Types.ObjectId(),
    type: options.type || 'text',
    content: {
      text: options.content || `Test message #${counter}`,
    },
    status: options.status || 'sent',
    readBy: [],
    deliveredTo: [],
    isEdited: false,
    isDeleted: options.isDeleted || false,
    deletedForUserIds: [],
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  if (options.withId) {
    message._id = new Types.ObjectId();
  }

  // Add media content
  if (options.withMedia) {
    const mediaType = options.type === 'video' ? 'video' : 'image';
    message.content = {
      ...message.content,
      mediaUrl: `https://storage.example.com/messages/${mediaType}-${counter}.${mediaType === 'video' ? 'mp4' : 'jpg'}`,
      mediaType: mediaType === 'video' ? 'video/mp4' : 'image/jpeg',
      ...(mediaType === 'video' && {
        duration: 30,
        thumbnail: `https://storage.example.com/messages/thumb-${counter}.jpg`,
      }),
      blurhash: 'LEHV6nWB2yk8pyo0adR*.7kCMdnj',
    };
  }

  // Reply to another message
  if (options.isReply && options.replyToId) {
    message.replyToId = options.replyToId;
  }

  return message;
}

/**
 * Create multiple messages
 */
export function createMessagesData(
  count: number,
  options: CreateMessageOptions = {}
): MessageData[] {
  const messages: MessageData[] = [];

  for (let i = 0; i < count; i++) {
    messages.push(createMessageData(options));
  }

  return messages;
}

// ==================== CONVERSATION FACTORY ====================

/**
 * Create conversation data
 */
export function createConversationData(
  options: CreateConversationOptions = {}
): ConversationData {
  const counter = getNextConversationCounter();
  const type = options.type || 'direct';

  // Default participants
  const defaultParticipants = options.participantIds?.length
    ? options.participantIds.map((id) => ({
        userId: new Types.ObjectId(id.toString()),
        joinedAt: new Date(),
        isAdmin: false,
        isMuted: false,
      }))
    : [
        {
          userId: new Types.ObjectId(),
          joinedAt: new Date(),
          isAdmin: type === 'group',
          isMuted: false,
        },
        {
          userId: new Types.ObjectId(),
          joinedAt: new Date(),
          isAdmin: false,
          isMuted: false,
        },
      ];

  const conversation: ConversationData = {
    type,
    participants: defaultParticipants,
    unreadCounts: {},
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  if (options.withId) {
    conversation._id = new Types.ObjectId();
  }

  // Add group info for group conversations
  if (type === 'group') {
    conversation.groupInfo = {
      name: options.groupName || `Test Group ${counter}`,
      description: `Test group description ${counter}`,
      createdBy: defaultParticipants[0].userId,
    };
    // First participant is admin in groups
    conversation.participants[0].isAdmin = true;
  }

  // Add last message
  if (options.withLastMessage) {
    const messageId = new Types.ObjectId();
    const senderId = defaultParticipants[0].userId;

    conversation.lastMessage = {
      messageId,
      content: `Last message in conversation ${counter}`,
      senderId,
      sentAt: new Date(),
    };

    // Initialize unread counts
    for (const participant of defaultParticipants) {
      if (!participant.userId.equals(senderId)) {
        conversation.unreadCounts[participant.userId.toString()] = 1;
      }
    }
  }

  return conversation;
}

/**
 * Create multiple conversations
 */
export function createConversationsData(
  count: number,
  options: CreateConversationOptions = {}
): ConversationData[] {
  const conversations: ConversationData[] = [];

  for (let i = 0; i < count; i++) {
    conversations.push(createConversationData(options));
  }

  return conversations;
}

// ==================== PRESET FACTORIES ====================

/**
 * Create direct conversation between two users
 */
export function createDirectConversation(
  user1Id: Types.ObjectId | string,
  user2Id: Types.ObjectId | string
): ConversationData {
  return createConversationData({
    withId: true,
    type: 'direct',
    participantIds: [user1Id, user2Id],
    withLastMessage: false,
  });
}

/**
 * Create group conversation
 */
export function createGroupConversation(
  participantIds: (Types.ObjectId | string)[],
  groupName?: string
): ConversationData {
  return createConversationData({
    withId: true,
    type: 'group',
    participantIds,
    groupName,
    withLastMessage: false,
  });
}

/**
 * Create text message
 */
export function createTextMessage(
  conversationId: Types.ObjectId | string,
  senderId: Types.ObjectId | string,
  content?: string
): MessageData {
  return createMessageData({
    withId: true,
    conversationId,
    senderId,
    type: 'text',
    content,
  });
}

/**
 * Create image message
 */
export function createImageMessage(
  conversationId: Types.ObjectId | string,
  senderId: Types.ObjectId | string
): MessageData {
  return createMessageData({
    withId: true,
    conversationId,
    senderId,
    type: 'image',
    withMedia: true,
  });
}

/**
 * Create system message
 */
export function createSystemMessage(
  conversationId: Types.ObjectId | string,
  content: string
): MessageData {
  const message = createMessageData({
    withId: true,
    conversationId,
    type: 'system',
    content,
  });
  message.senderId = new Types.ObjectId(); // System user
  return message;
}

// ==================== INPUT DATA ====================

/**
 * Create message input for API
 */
export function createMessageInput(overrides?: Partial<{
  type: MessageType;
  content: string;
  mediaUrl: string;
  replyToId: string;
}>): Record<string, unknown> {
  return {
    type: overrides?.type || 'text',
    content: overrides?.content || 'Test message',
    ...(overrides?.mediaUrl && { mediaUrl: overrides.mediaUrl }),
    ...(overrides?.replyToId && { replyToId: overrides.replyToId }),
  };
}

/**
 * Create group creation input
 */
export function createGroupInput(overrides?: Partial<{
  name: string;
  participantIds: string[];
  description: string;
}>): Record<string, unknown> {
  return {
    name: overrides?.name || 'New Test Group',
    participantIds: overrides?.participantIds || [],
    description: overrides?.description,
  };
}
