// backend/src/modules/messaging/index.ts

/**
 * Messaging Module
 * Real-time E2EE messaging with WebSocket support
 *
 * Features:
 * - Direct messaging
 * - Group conversations
 * - E2EE encryption (X25519 + AES-256-GCM)
 * - Real-time delivery via WebSocket
 * - Typing indicators
 * - Read/delivered receipts
 * - Online status
 * - Message media (images, videos, voice, files)
 * - Conversation archiving and muting
 * - User blocking
 * - Privacy settings
 */

import { FastifyPluginAsync } from 'fastify';
import { conversationsRoutes } from './conversations/conversations.routes.js';
import { messagingSettingsRoutes } from './settings/messaging-settings.routes.js';
import { initMessagingGateway } from './messaging.gateway.js';

// ==================== MODULE PLUGIN ====================

export const messagingModule: FastifyPluginAsync = async (fastify) => {
  // Initialize WebSocket gateway
  if (fastify.io) {
    initMessagingGateway(fastify);
    fastify.log.info('Messaging WebSocket gateway initialized');
  }

  // Register conversation routes
  await fastify.register(conversationsRoutes);

  // Register settings routes under /messages prefix
  await fastify.register(messagingSettingsRoutes, { prefix: '/messages' });

  fastify.log.info('Messaging module registered');
};

// ==================== EXPORTS ====================

// Types (exclude duplicates from schema)
export type {
  ConversationType,
  ParticipantRole,
  ConversationStatus,
  ConversationParticipant,
  ConversationGroup,
  ConversationRelatedTo,
  ConversationLastMessage,
  IConversation,
  MessageType,
  SystemEventType,
  EncryptedContent,
  MessageMedia,
  DeliveryStatus,
  MessageStatus,
  SystemEvent,
  IMessage,
  MediaAutoDownload,
  AutoDeleteMessages,
  QuietHours,
  IMessagingSettings,
} from './messaging.types.js';

// Events
export * from './messaging.events.js';

// Schemas (includes GetConversationsQuery, GetMessagesQuery)
export * from './messaging.schema.js';

// Models
export { Conversation, ConversationDocument, ConversationModel } from './conversations/conversations.model.js';
export { Message, MessageDocument, MessageModel } from './messages/messages.model.js';
export { MessagingSettings, MessagingSettingsDocument, MessagingSettingsModel } from './settings/messaging-settings.model.js';

// Services
export { conversationsService, ConversationsService } from './conversations/conversations.service.js';
export { messagesService, MessagesService } from './messages/messages.service.js';
export { messagingSettingsService, MessagingSettingsService } from './settings/messaging-settings.service.js';

// Gateway
export { initMessagingGateway, getMessagingGateway, MessagingGateway } from './messaging.gateway.js';
