// backend/src/modules/messaging/conversations/conversations.service.ts

/**
 * Conversations Service
 * Conversation management and participant handling
 */

import { Types } from 'mongoose';
import { Conversation, ConversationDocument } from './conversations.model.js';
import { Message } from '../messages/messages.model.js';
import { MessagingSettings } from '../settings/messaging-settings.model.js';
import { AppError } from '../../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../../shared/errors/error-codes.js';
import { emitter } from '../../../shared/events/emitter.js';
import { CacheService } from '../../../shared/cache/cache.service.js';
import { CACHE_TTL, REDIS_KEYS } from '../../../config/constants.js';
import {
  CreateConversationDto,
  UpdateConversationDto,
  GetConversationsQuery,
  ConversationResponse,
  ParticipantResponse,
  ConversationType,
} from '../messaging.types.js';

// ==================== TYPES ====================

interface PaginatedConversationsResult {
  conversations: ConversationResponse[];
  pagination: {
    hasMore: boolean;
    nextCursor: string | null;
  };
}

interface UserInfo {
  id: string;
  username: string;
  displayName: string;
  avatar?: string;
}

// ==================== SERVICE ====================

export class ConversationsService {
  constructor(private cacheService?: CacheService) {}

  // ==================== CREATE CONVERSATION ====================

  /**
   * Create a new conversation
   */
  async createConversation(
    creatorId: string,
    dto: CreateConversationDto
  ): Promise<ConversationResponse> {
    const creatorObjectId = new Types.ObjectId(creatorId);

    // Validate participants
    const participantIds = dto.participantIds.map((id) => new Types.ObjectId(id));

    // Check if creator is trying to chat with themselves
    if (
      dto.type === 'direct' &&
      participantIds.length === 1 &&
      participantIds[0].equals(creatorObjectId)
    ) {
      throw AppError.badRequest(
        'Cannot create conversation with yourself',
        ERROR_CODES.INVALID_INPUT
      );
    }

    // Check for blocks in both directions
    for (const participantId of participantIds) {
      // Check if creator blocked participant
      const creatorBlocked = await MessagingSettings.isBlocked(creatorId, participantId.toString());
      if (creatorBlocked) {
        throw AppError.forbidden(
          'Cannot create conversation with blocked user',
          ERROR_CODES.USER_BLOCKED
        );
      }

      // Check if participant blocked creator
      const participantBlocked = await MessagingSettings.isBlocked(
        participantId.toString(),
        creatorId
      );
      if (participantBlocked) {
        throw AppError.forbidden(
          'This user has blocked you',
          ERROR_CODES.USER_BLOCKED
        );
      }
    }

    let conversation: ConversationDocument;

    if (dto.type === 'direct') {
      // For direct messages, find or create
      conversation = await Conversation.findOrCreateDirect(
        creatorId,
        participantIds[0].toString()
      );
    } else {
      // For group/other types, always create new
      const allParticipants = [
        { userId: creatorObjectId, role: 'admin' as const },
        ...participantIds.map((id) => ({
          userId: id,
          role: 'member' as const,
        })),
      ];

      conversation = await Conversation.create({
        type: dto.type,
        participants: allParticipants,
        group: dto.group,
        relatedTo: dto.relatedTo,
      });

      // Create system message for group creation
      if (dto.type === 'group') {
        await Message.create({
          conversationId: conversation._id,
          senderId: creatorObjectId,
          type: 'system',
          encrypted: {
            content: '',
            nonce: '',
            algorithm: 'none',
          },
          systemEvent: {
            type: 'created',
            data: {
              createdBy: creatorId,
              groupName: dto.group?.name,
            },
          },
        });
      }
    }

    // Emit event
    emitter.emit('conversation.created', {
      conversation,
      creatorId,
    });

    return this.formatConversationResponse(conversation, creatorId);
  }

  // ==================== GET CONVERSATIONS ====================

  /**
   * Get user's conversations with pagination
   */
  async getConversations(
    userId: string,
    query: GetConversationsQuery
  ): Promise<PaginatedConversationsResult> {
    const limit = query.limit || 20;

    const conversations = await Conversation.findByParticipant(userId, {
      archived: query.archived,
      limit,
      cursor: query.cursor,
    });

    // Check if has more
    const hasMore = conversations.length > limit;
    const resultConversations = hasMore ? conversations.slice(0, limit) : conversations;

    // Generate next cursor
    let nextCursor: string | null = null;
    if (hasMore && resultConversations.length > 0) {
      const lastConversation = resultConversations[resultConversations.length - 1];
      nextCursor = Buffer.from(
        JSON.stringify({ updatedAt: lastConversation.updatedAt.toISOString() })
      ).toString('base64url');
    }

    // Format responses
    const formattedConversations = await Promise.all(
      resultConversations.map((c) => this.formatConversationResponse(c, userId))
    );

    return {
      conversations: formattedConversations,
      pagination: {
        hasMore,
        nextCursor,
      },
    };
  }

  /**
   * Get single conversation by ID
   */
  async getConversation(
    conversationId: string,
    userId: string
  ): Promise<ConversationResponse> {
    const conversation = await Conversation.findOne({
      _id: new Types.ObjectId(conversationId),
      'participants.userId': new Types.ObjectId(userId),
      'participants.isDeleted': false,
      status: 'active',
    });

    if (!conversation) {
      throw AppError.notFound('Conversation', ERROR_CODES.CONVERSATION_NOT_FOUND);
    }

    return this.formatConversationResponse(conversation, userId);
  }

  // ==================== UPDATE CONVERSATION ====================

  /**
   * Update conversation settings for a user
   */
  async updateConversation(
    conversationId: string,
    userId: string,
    dto: UpdateConversationDto
  ): Promise<ConversationResponse> {
    const conversation = await Conversation.findOne({
      _id: new Types.ObjectId(conversationId),
      'participants.userId': new Types.ObjectId(userId),
      status: 'active',
    });

    if (!conversation) {
      throw AppError.notFound('Conversation', ERROR_CODES.CONVERSATION_NOT_FOUND);
    }

    // Build update object
    const updates: Record<string, unknown> = {};

    if (dto.isArchived !== undefined) {
      updates['participants.$.isArchived'] = dto.isArchived;
    }

    if (dto.isMuted !== undefined) {
      updates['participants.$.isMuted'] = dto.isMuted;
      if (dto.isMuted && dto.mutedUntil) {
        updates['participants.$.mutedUntil'] = new Date(dto.mutedUntil);
      } else if (!dto.isMuted) {
        updates['participants.$.mutedUntil'] = null;
      }
    }

    if (Object.keys(updates).length > 0) {
      await Conversation.updateOne(
        {
          _id: new Types.ObjectId(conversationId),
          'participants.userId': new Types.ObjectId(userId),
        },
        { $set: updates }
      );
    }

    // Refetch and return
    const updatedConversation = await Conversation.findById(conversationId);
    return this.formatConversationResponse(updatedConversation!, userId);
  }

  // ==================== DELETE CONVERSATION ====================

  /**
   * Delete conversation for a user (soft delete)
   */
  async deleteForUser(
    conversationId: string,
    userId: string
  ): Promise<void> {
    const conversation = await Conversation.findOne({
      _id: new Types.ObjectId(conversationId),
      'participants.userId': new Types.ObjectId(userId),
      status: 'active',
    });

    if (!conversation) {
      throw AppError.notFound('Conversation', ERROR_CODES.CONVERSATION_NOT_FOUND);
    }

    // Mark as deleted for this user
    await Conversation.updateOne(
      {
        _id: new Types.ObjectId(conversationId),
        'participants.userId': new Types.ObjectId(userId),
      },
      {
        $set: { 'participants.$.isDeleted': true },
      }
    );

    // Check if all participants have deleted
    const updatedConversation = await Conversation.findById(conversationId);
    const allDeleted = updatedConversation?.participants.every((p) => p.isDeleted);

    if (allDeleted) {
      // Permanently delete conversation and messages
      await Conversation.updateOne(
        { _id: new Types.ObjectId(conversationId) },
        { $set: { status: 'deleted' } }
      );
    }

    // Emit event
    emitter.emit('conversation.deleted', {
      conversationId,
      deletedBy: userId,
      permanentlyDeleted: allDeleted,
    });
  }

  // ==================== GROUP MANAGEMENT ====================

  /**
   * Add participants to a group conversation
   */
  async addParticipants(
    conversationId: string,
    userId: string,
    participantIds: string[]
  ): Promise<ConversationResponse> {
    const conversation = await this.getGroupConversation(conversationId, userId, true);

    // Check max participants
    const currentCount = conversation.participants.filter((p) => !p.isDeleted).length;
    if (currentCount + participantIds.length > 50) {
      throw AppError.badRequest(
        'Maximum 50 participants allowed',
        ERROR_CODES.LIMIT_EXCEEDED
      );
    }

    // Add new participants
    const newParticipants = participantIds.map((id) => ({
      userId: new Types.ObjectId(id),
      role: 'member' as const,
      joinedAt: new Date(),
      unreadCount: 0,
      isArchived: false,
      isMuted: false,
      isDeleted: false,
    }));

    await Conversation.updateOne(
      { _id: new Types.ObjectId(conversationId) },
      { $push: { participants: { $each: newParticipants } } }
    );

    // Create system message
    await Message.create({
      conversationId: new Types.ObjectId(conversationId),
      senderId: new Types.ObjectId(userId),
      type: 'system',
      encrypted: { content: '', nonce: '', algorithm: 'none' },
      systemEvent: {
        type: 'user_joined',
        data: { userIds: participantIds, addedBy: userId },
      },
    });

    const updatedConversation = await Conversation.findById(conversationId);
    return this.formatConversationResponse(updatedConversation!, userId);
  }

  /**
   * Remove participant from a group conversation
   */
  async removeParticipant(
    conversationId: string,
    userId: string,
    participantId: string
  ): Promise<ConversationResponse> {
    const conversation = await this.getGroupConversation(conversationId, userId, true);

    // Mark participant as deleted
    await Conversation.updateOne(
      {
        _id: new Types.ObjectId(conversationId),
        'participants.userId': new Types.ObjectId(participantId),
      },
      { $set: { 'participants.$.isDeleted': true } }
    );

    // Create system message
    await Message.create({
      conversationId: new Types.ObjectId(conversationId),
      senderId: new Types.ObjectId(userId),
      type: 'system',
      encrypted: { content: '', nonce: '', algorithm: 'none' },
      systemEvent: {
        type: 'user_left',
        data: { userId: participantId, removedBy: userId },
      },
    });

    const updatedConversation = await Conversation.findById(conversationId);
    return this.formatConversationResponse(updatedConversation!, userId);
  }

  /**
   * Leave a group conversation
   */
  async leaveGroup(
    conversationId: string,
    userId: string
  ): Promise<void> {
    const conversation = await this.getGroupConversation(conversationId, userId, false);

    // Mark as deleted for this user
    await Conversation.updateOne(
      {
        _id: new Types.ObjectId(conversationId),
        'participants.userId': new Types.ObjectId(userId),
      },
      { $set: { 'participants.$.isDeleted': true } }
    );

    // Create system message
    await Message.create({
      conversationId: new Types.ObjectId(conversationId),
      senderId: new Types.ObjectId(userId),
      type: 'system',
      encrypted: { content: '', nonce: '', algorithm: 'none' },
      systemEvent: {
        type: 'user_left',
        data: { userId },
      },
    });
  }

  /**
   * Update group info (name, avatar, description)
   */
  async updateGroup(
    conversationId: string,
    userId: string,
    updates: { name?: string; avatar?: string; description?: string }
  ): Promise<ConversationResponse> {
    const conversation = await this.getGroupConversation(conversationId, userId, true);

    const groupUpdates: Record<string, unknown> = {};
    if (updates.name !== undefined) groupUpdates['group.name'] = updates.name;
    if (updates.avatar !== undefined) groupUpdates['group.avatar'] = updates.avatar;
    if (updates.description !== undefined) groupUpdates['group.description'] = updates.description;

    if (Object.keys(groupUpdates).length > 0) {
      await Conversation.updateOne(
        { _id: new Types.ObjectId(conversationId) },
        { $set: groupUpdates }
      );

      // Create system message for rename
      if (updates.name) {
        await Message.create({
          conversationId: new Types.ObjectId(conversationId),
          senderId: new Types.ObjectId(userId),
          type: 'system',
          encrypted: { content: '', nonce: '', algorithm: 'none' },
          systemEvent: {
            type: 'renamed',
            data: { newName: updates.name, changedBy: userId },
          },
        });
      }
    }

    const updatedConversation = await Conversation.findById(conversationId);
    return this.formatConversationResponse(updatedConversation!, userId);
  }

  // ==================== HELPERS ====================

  /**
   * Get group conversation with admin check
   */
  private async getGroupConversation(
    conversationId: string,
    userId: string,
    requireAdmin: boolean
  ): Promise<ConversationDocument> {
    const conversation = await Conversation.findOne({
      _id: new Types.ObjectId(conversationId),
      type: 'group',
      'participants.userId': new Types.ObjectId(userId),
      'participants.isDeleted': false,
      status: 'active',
    });

    if (!conversation) {
      throw AppError.notFound('Group conversation', ERROR_CODES.CONVERSATION_NOT_FOUND);
    }

    if (requireAdmin) {
      const participant = conversation.getParticipant(userId);
      if (participant?.role !== 'admin') {
        throw AppError.forbidden('Admin access required', ERROR_CODES.FORBIDDEN);
      }
    }

    return conversation;
  }

  /**
   * Format conversation for API response
   */
  private async formatConversationResponse(
    conversation: ConversationDocument,
    userId: string
  ): Promise<ConversationResponse> {
    const userParticipant = conversation.getParticipant(userId);
    const otherParticipants = conversation.getOtherParticipants(userId);

    // Get participant user info (would be populated from User model)
    const participantResponses: ParticipantResponse[] = await Promise.all(
      otherParticipants.map(async (p) => {
        // In real implementation, fetch from User model or cache
        return {
          id: p.userId.toString(),
          username: `user_${p.userId.toString().slice(-4)}`,
          displayName: `User ${p.userId.toString().slice(-4)}`,
          avatar: undefined,
          isOnline: false, // Would check Redis
          lastSeenAt: undefined,
        };
      })
    );

    return {
      id: conversation._id.toString(),
      type: conversation.type,
      participants: participantResponses,
      group: conversation.group,
      lastMessage: conversation.lastMessage
        ? {
            id: conversation.lastMessage.messageId.toString(),
            senderId: conversation.lastMessage.senderId.toString(),
            preview: conversation.lastMessage.preview,
            type: conversation.lastMessage.type,
            sentAt: conversation.lastMessage.sentAt.toISOString(),
          }
        : undefined,
      unreadCount: userParticipant?.unreadCount || 0,
      isArchived: userParticipant?.isArchived || false,
      isMuted: userParticipant?.isMuted || false,
      mutedUntil: userParticipant?.mutedUntil?.toISOString(),
      messagesCount: conversation.messagesCount,
      createdAt: conversation.createdAt.toISOString(),
      updatedAt: conversation.updatedAt.toISOString(),
    };
  }
}

// ==================== SINGLETON ====================

export const conversationsService = new ConversationsService();
