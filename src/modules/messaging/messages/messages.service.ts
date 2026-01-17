// backend/src/modules/messaging/messages/messages.service.ts

/**
 * Messages Service
 * E2EE message sending, retrieval, and status management
 */

import { Types } from 'mongoose';
import { Message, MessageDocument } from './messages.model.js';
import { Conversation, ConversationDocument } from '../conversations/conversations.model.js';
import { MessagingSettings } from '../settings/messaging-settings.model.js';
import { AppError } from '../../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../../shared/errors/error-codes.js';
import { emitter } from '../../../shared/events/emitter.js';
import { CacheService } from '../../../shared/cache/cache.service.js';
import {
  SendMessageDto,
  MessageResponse,
  GetMessagesQuery,
  EncryptedContent,
  MessageMedia,
  MessageType,
} from '../messaging.types.js';

// ==================== TYPES ====================

interface SendMessageResult {
  message: MessageDocument;
  conversation: ConversationDocument;
}

interface PaginatedMessagesResult {
  messages: MessageResponse[];
  pagination: {
    hasMore: boolean;
    nextCursor: string | null;
  };
}

// ==================== SERVICE ====================

export class MessagesService {
  constructor(private cacheService?: CacheService) {}

  // ==================== SEND MESSAGE ====================

  /**
   * Send a new message in a conversation
   */
  async sendMessage(
    conversationId: string,
    senderId: string,
    dto: SendMessageDto
  ): Promise<SendMessageResult> {
    const convObjectId = new Types.ObjectId(conversationId);
    const senderObjectId = new Types.ObjectId(senderId);

    // Get conversation and verify membership
    const conversation = await Conversation.findOne({
      _id: convObjectId,
      status: 'active',
    });

    if (!conversation) {
      throw AppError.notFound('Conversation', ERROR_CODES.CONVERSATION_NOT_FOUND);
    }

    if (!conversation.isParticipant(senderId)) {
      throw AppError.forbidden(
        'You are not a participant in this conversation',
        ERROR_CODES.NOT_PARTICIPANT
      );
    }

    // Check if sender is blocked by any recipient
    const recipientIds = conversation
      .getOtherParticipants(senderId)
      .map((p) => p.userId.toString());

    for (const recipientId of recipientIds) {
      const isBlocked = await MessagingSettings.isBlocked(recipientId, senderId);
      if (isBlocked) {
        throw AppError.forbidden(
          'You cannot send messages to this conversation',
          ERROR_CODES.USER_BLOCKED
        );
      }
    }

    // Validate reply reference
    if (dto.replyTo) {
      const replyMessage = await Message.findOne({
        _id: new Types.ObjectId(dto.replyTo),
        conversationId: convObjectId,
      });

      if (!replyMessage) {
        throw AppError.notFound('Reply message', ERROR_CODES.MESSAGE_NOT_FOUND);
      }
    }

    // Create message
    const message = await Message.create({
      conversationId: convObjectId,
      senderId: senderObjectId,
      type: dto.type,
      encrypted: dto.encrypted,
      media: dto.media,
      replyTo: dto.replyTo ? new Types.ObjectId(dto.replyTo) : undefined,
      status: {
        sent: new Date(),
        delivered: [],
        read: [],
      },
    });

    // Update conversation
    const preview = this.generateMessagePreview(dto.type, dto.media);

    await Conversation.updateOne(
      { _id: convObjectId },
      {
        $set: {
          lastMessage: {
            messageId: message._id,
            senderId: senderObjectId,
            preview,
            type: dto.type,
            sentAt: message.createdAt,
          },
          updatedAt: new Date(),
        },
        $inc: { messagesCount: 1 },
      }
    );

    // Increment unread count for other participants
    await conversation.incrementUnreadFor(senderId);

    // Emit event
    emitter.emit('message.sent', {
      message,
      conversationId,
      recipientIds,
      senderId,
    });

    // Return updated conversation
    const updatedConversation = await Conversation.findById(convObjectId);

    return {
      message,
      conversation: updatedConversation!,
    };
  }

  // ==================== GET MESSAGES ====================

  /**
   * Get messages for a conversation with pagination
   */
  async getMessages(
    conversationId: string,
    userId: string,
    query: GetMessagesQuery
  ): Promise<PaginatedMessagesResult> {
    const convObjectId = new Types.ObjectId(conversationId);

    // Verify conversation membership
    const conversation = await Conversation.findOne({
      _id: convObjectId,
      'participants.userId': new Types.ObjectId(userId),
      'participants.isDeleted': false,
      status: 'active',
    });

    if (!conversation) {
      throw AppError.notFound('Conversation', ERROR_CODES.CONVERSATION_NOT_FOUND);
    }

    const limit = query.limit || 50;

    // Get messages
    const messages = await Message.findByConversation(conversationId, {
      userId,
      limit,
      cursor: query.cursor,
      before: query.before ? new Date(query.before) : undefined,
      after: query.after ? new Date(query.after) : undefined,
    });

    // Check if has more
    const hasMore = messages.length > limit;
    const resultMessages = hasMore ? messages.slice(0, limit) : messages;

    // Generate next cursor
    let nextCursor: string | null = null;
    if (hasMore && resultMessages.length > 0) {
      const lastMessage = resultMessages[resultMessages.length - 1];
      nextCursor = Buffer.from(
        JSON.stringify({ id: lastMessage._id.toString() })
      ).toString('base64url');
    }

    return {
      messages: resultMessages.map((m) => this.formatMessageResponse(m)),
      pagination: {
        hasMore,
        nextCursor,
      },
    };
  }

  // ==================== MESSAGE STATUS ====================

  /**
   * Mark message as delivered to a user
   */
  async markDelivered(
    messageId: string,
    userId: string
  ): Promise<{ success: boolean; senderId?: string }> {
    const message = await Message.findById(messageId);

    if (!message) {
      return { success: false };
    }

    // Don't mark own messages as delivered
    if (message.senderId.toString() === userId) {
      return { success: false };
    }

    const marked = await message.markDeliveredTo(userId);

    if (marked) {
      // Emit event to notify sender
      emitter.emit('message.delivered', {
        messageId,
        conversationId: message.conversationId.toString(),
        deliveredTo: userId,
        senderId: message.senderId.toString(),
      });
    }

    return { success: marked, senderId: message.senderId.toString() };
  }

  /**
   * Mark messages as read up to a specific message
   */
  async markRead(
    conversationId: string,
    messageId: string,
    userId: string
  ): Promise<{ success: boolean; affectedSenderIds: string[] }> {
    const convObjectId = new Types.ObjectId(conversationId);
    const userObjectId = new Types.ObjectId(userId);

    // Verify membership
    const conversation = await Conversation.findOne({
      _id: convObjectId,
      'participants.userId': userObjectId,
      status: 'active',
    });

    if (!conversation) {
      return { success: false, affectedSenderIds: [] };
    }

    // Get messages to mark as read
    const messagesToMark = await Message.find({
      conversationId: convObjectId,
      _id: { $lte: new Types.ObjectId(messageId) },
      senderId: { $ne: userObjectId },
      'status.read.userId': { $ne: userObjectId },
    }).select('senderId');

    if (messagesToMark.length === 0) {
      return { success: true, affectedSenderIds: [] };
    }

    // Mark messages as read
    await Message.markManyRead(conversationId, userId, messageId);

    // Update conversation unread count
    await conversation.markReadFor(userId, new Types.ObjectId(messageId));

    // Get unique sender IDs
    const affectedSenderIds = [
      ...new Set(messagesToMark.map((m) => m.senderId.toString())),
    ];

    // Emit event
    emitter.emit('message.read', {
      conversationId,
      messageId,
      readBy: userId,
      affectedSenderIds,
    });

    return { success: true, affectedSenderIds };
  }

  // ==================== DELETE MESSAGE ====================

  /**
   * Delete message for a user (soft delete)
   */
  async deleteForUser(
    messageId: string,
    userId: string
  ): Promise<void> {
    const message = await Message.findById(messageId);

    if (!message) {
      throw AppError.notFound('Message', ERROR_CODES.MESSAGE_NOT_FOUND);
    }

    // Verify user is participant
    const conversation = await Conversation.findOne({
      _id: message.conversationId,
      'participants.userId': new Types.ObjectId(userId),
      status: 'active',
    });

    if (!conversation) {
      throw AppError.forbidden(
        'You cannot delete this message',
        ERROR_CODES.FORBIDDEN
      );
    }

    await message.deleteFor(userId);
  }

  /**
   * Delete message for everyone (only sender within time limit)
   */
  async deleteForEveryone(
    messageId: string,
    userId: string,
    timeLimitMinutes: number = 60
  ): Promise<void> {
    const message = await Message.findById(messageId);

    if (!message) {
      throw AppError.notFound('Message', ERROR_CODES.MESSAGE_NOT_FOUND);
    }

    // Only sender can delete for everyone
    if (message.senderId.toString() !== userId) {
      throw AppError.forbidden(
        'Only the sender can delete this message for everyone',
        ERROR_CODES.FORBIDDEN
      );
    }

    // Check time limit
    const timeSinceSent = Date.now() - message.createdAt.getTime();
    const timeLimitMs = timeLimitMinutes * 60 * 1000;

    if (timeSinceSent > timeLimitMs) {
      throw AppError.forbidden(
        `Cannot delete messages older than ${timeLimitMinutes} minutes`,
        ERROR_CODES.FORBIDDEN
      );
    }

    // Get all participant IDs
    const conversation = await Conversation.findById(message.conversationId);
    if (!conversation) {
      throw AppError.notFound('Conversation', ERROR_CODES.CONVERSATION_NOT_FOUND);
    }

    const participantIds = conversation.participants.map((p) => p.userId);

    // Mark deleted for all
    await Message.updateOne(
      { _id: message._id },
      { $set: { deletedFor: participantIds } }
    );

    // Emit event
    emitter.emit('message.deleted', {
      messageId,
      conversationId: message.conversationId.toString(),
      deletedBy: userId,
      deletedForEveryone: true,
    });
  }

  // ==================== HELPERS ====================

  /**
   * Generate message preview for conversation list
   */
  private generateMessagePreview(
    type: MessageType,
    media?: MessageMedia
  ): string {
    switch (type) {
      case 'text':
        return '🔒 Encrypted message';
      case 'image':
        return '📷 Photo';
      case 'video':
        return '🎥 Video';
      case 'voice':
        return '🎤 Voice message';
      case 'file':
        return `📎 ${media?.fileName || 'File'}`;
      case 'system':
        return 'System message';
      default:
        return 'Message';
    }
  }

  /**
   * Format message for API response
   */
  private formatMessageResponse(message: MessageDocument): MessageResponse {
    return {
      id: message._id.toString(),
      conversationId: message.conversationId.toString(),
      senderId: message.senderId.toString(),
      type: message.type,
      encrypted: message.encrypted,
      media: message.media,
      replyTo: message.replyTo?.toString(),
      status: {
        sent: message.status.sent.toISOString(),
        delivered: message.status.delivered.map((d) => ({
          userId: d.userId.toString(),
          at: d.at.toISOString(),
        })),
        read: message.status.read.map((r) => ({
          userId: r.userId.toString(),
          at: r.at.toISOString(),
        })),
      },
      createdAt: message.createdAt.toISOString(),
    };
  }
}

// ==================== SINGLETON ====================

export const messagesService = new MessagesService();
