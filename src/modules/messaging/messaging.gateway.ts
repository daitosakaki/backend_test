// backend/src/modules/messaging/messaging.gateway.ts

/**
 * Messaging WebSocket Gateway
 * Real-time message handling with Socket.IO
 */

import { Server as SocketServer, Socket } from 'socket.io';
import { Redis } from 'ioredis';
import { FastifyInstance } from 'fastify';
import { Types } from 'mongoose';
import { messagesService } from './messages/messages.service.js';
import { conversationsService } from './conversations/conversations.service.js';
import { messagingSettingsService } from './settings/messaging-settings.service.js';
import { Conversation } from './conversations/conversations.model.js';
import { Message } from './messages/messages.model.js';
import {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketData,
  MessageSendEvent,
  MessageDeliveredEvent,
  MessageReadEvent,
  TypingEvent,
  ConversationJoinEvent,
  KeysGetEvent,
  PresenceUpdateEvent,
  WS_RATE_LIMITS,
  ROOM_PREFIXES,
  MESSAGING_REDIS_KEYS,
} from './messaging.events.js';
import {
  wsMessageSendSchema,
  wsMessageDeliveredSchema,
  wsMessageReadSchema,
  wsTypingSchema,
  wsConversationJoinSchema,
  wsKeysGetSchema,
} from './messaging.schema.js';

// ==================== TYPES ====================

interface AuthenticatedSocket extends Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
> {
  data: SocketData;
}

interface RateLimitCheck {
  allowed: boolean;
  remaining: number;
  resetIn: number;
}

// ==================== GATEWAY ====================

export class MessagingGateway {
  private io: SocketServer;
  private redis: Redis;
  private fastify: FastifyInstance;

  constructor(fastify: FastifyInstance) {
    this.fastify = fastify;
    this.io = fastify.io;
    this.redis = fastify.redis;

    this.setupEventHandlers();
  }

  // ==================== SETUP ====================

  private setupEventHandlers(): void {
    // Use messaging namespace
    const messagingNamespace = this.io.of('/messaging');

    messagingNamespace.on('connection', async (socket: Socket) => {
      const authSocket = socket as AuthenticatedSocket;

      // Socket should already be authenticated by the plugin
      if (!authSocket.data?.userId) {
        socket.emit('error', {
          code: 'AUTH_REQUIRED',
          message: 'Authentication required',
        });
        socket.disconnect();
        return;
      }

      const { userId } = authSocket.data;

      this.fastify.log.info(
        { userId, socketId: socket.id },
        'Messaging socket connected'
      );

      // Join user's personal room
      socket.join(`${ROOM_PREFIXES.USER}${userId}`);

      // Load user's conversations and join their rooms
      await this.joinUserConversations(authSocket);

      // Setup event handlers
      this.setupMessageEvents(authSocket);
      this.setupTypingEvents(authSocket);
      this.setupConversationEvents(authSocket);
      this.setupPresenceEvents(authSocket);
      this.setupKeyEvents(authSocket);

      // Handle disconnect
      socket.on('disconnect', async (reason) => {
        this.fastify.log.info(
          { userId, socketId: socket.id, reason },
          'Messaging socket disconnected'
        );

        // Update last seen
        await this.updatePresence(userId, 'offline');
      });

      // Send authenticated confirmation
      socket.emit('authenticated', {
        userId,
        sessionId: socket.id,
        connectedAt: new Date().toISOString(),
      });

      // Update presence to online
      await this.updatePresence(userId, 'online');
    });
  }

  // ==================== MESSAGE EVENTS ====================

  private setupMessageEvents(socket: AuthenticatedSocket): void {
    const { userId } = socket.data;

    // Send message
    socket.on('message:send', async (data: MessageSendEvent, callback) => {
      try {
        // Rate limit check
        const rateLimitResult = await this.checkRateLimit(userId, 'message:send');
        if (!rateLimitResult.allowed) {
          socket.emit('error', {
            code: 'RATE_LIMITED',
            message: 'Too many messages. Please wait.',
          });
          callback?.({ success: false, error: 'Rate limited' });
          return;
        }

        // Validate input
        const parseResult = wsMessageSendSchema.safeParse(data);
        if (!parseResult.success) {
          socket.emit('error', {
            code: 'INVALID_DATA',
            message: 'Invalid message data',
            details: parseResult.error.errors,
          });
          callback?.({ success: false, error: 'Invalid data' });
          return;
        }

        // Send message
        const result = await messagesService.sendMessage(
          data.conversationId,
          userId,
          {
            type: data.type,
            encrypted: data.encrypted,
            media: data.media,
            replyTo: data.replyTo,
            tempId: data.tempId,
          }
        );

        // Send ACK to sender
        callback?.({
          success: true,
          messageId: result.message._id.toString(),
          sentAt: result.message.createdAt.toISOString(),
        });

        socket.emit('message:sent', {
          tempId: data.tempId,
          messageId: result.message._id.toString(),
          conversationId: data.conversationId,
          sentAt: result.message.createdAt.toISOString(),
        });

        // Broadcast to other participants
        socket.to(`${ROOM_PREFIXES.CONVERSATION}${data.conversationId}`).emit('message:new', {
          id: result.message._id.toString(),
          conversationId: data.conversationId,
          senderId: userId,
          type: data.type,
          encrypted: data.encrypted,
          media: data.media,
          replyTo: data.replyTo,
          createdAt: result.message.createdAt.toISOString(),
        });

        // Update conversation for all participants
        this.io.to(`${ROOM_PREFIXES.CONVERSATION}${data.conversationId}`).emit('conversation:updated', {
          conversationId: data.conversationId,
          lastMessage: {
            id: result.message._id.toString(),
            senderId: userId,
            preview: '🔒 Encrypted message',
            type: data.type,
            sentAt: result.message.createdAt.toISOString(),
          },
          unreadCount: 1,
          updatedAt: new Date().toISOString(),
        });

      } catch (error) {
        this.fastify.log.error({ error, userId }, 'Failed to send message');
        socket.emit('error', {
          code: 'INTERNAL_ERROR',
          message: 'Failed to send message',
        });
        callback?.({ success: false, error: 'Failed to send' });
      }
    });

    // Message delivered
    socket.on('message:delivered', async (data: MessageDeliveredEvent) => {
      try {
        const parseResult = wsMessageDeliveredSchema.safeParse(data);
        if (!parseResult.success) return;

        const result = await messagesService.markDelivered(data.messageId, userId);

        if (result.success && result.senderId) {
          // Notify sender
          this.io.to(`${ROOM_PREFIXES.USER}${result.senderId}`).emit('message:delivered', {
            messageId: data.messageId,
            conversationId: '', // Would need to get from message
            deliveredTo: userId,
            deliveredAt: new Date().toISOString(),
          });
        }
      } catch (error) {
        this.fastify.log.error({ error, userId }, 'Failed to mark delivered');
      }
    });

    // Message read
    socket.on('message:read', async (data: MessageReadEvent) => {
      try {
        const parseResult = wsMessageReadSchema.safeParse(data);
        if (!parseResult.success) return;

        // Check if user shows read receipts
        const showReceipts = await messagingSettingsService.showsReadReceipts(userId);
        if (!showReceipts) return;

        const result = await messagesService.markRead(
          data.conversationId,
          data.messageId,
          userId
        );

        if (result.success) {
          // Notify affected senders
          for (const senderId of result.affectedSenderIds) {
            this.io.to(`${ROOM_PREFIXES.USER}${senderId}`).emit('message:read', {
              conversationId: data.conversationId,
              messageId: data.messageId,
              readBy: userId,
              readAt: new Date().toISOString(),
            });
          }
        }
      } catch (error) {
        this.fastify.log.error({ error, userId }, 'Failed to mark read');
      }
    });
  }

  // ==================== TYPING EVENTS ====================

  private setupTypingEvents(socket: AuthenticatedSocket): void {
    const { userId } = socket.data;

    socket.on('typing:start', async (data: TypingEvent) => {
      try {
        // Rate limit
        const rateLimitResult = await this.checkRateLimit(userId, 'typing:start');
        if (!rateLimitResult.allowed) return;

        const parseResult = wsTypingSchema.safeParse(data);
        if (!parseResult.success) return;

        // Check if user shows typing
        const showsTyping = await messagingSettingsService.showsTypingIndicator(userId);
        if (!showsTyping) return;

        // Set typing indicator in Redis (expires in 3 seconds)
        await this.redis.setex(
          `${MESSAGING_REDIS_KEYS.TYPING}:${data.conversationId}:${userId}`,
          3,
          '1'
        );

        // Broadcast to conversation
        socket.to(`${ROOM_PREFIXES.CONVERSATION}${data.conversationId}`).emit('typing:update', {
          conversationId: data.conversationId,
          userId,
          isTyping: true,
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        this.fastify.log.error({ error, userId }, 'Failed to handle typing start');
      }
    });

    socket.on('typing:stop', async (data: TypingEvent) => {
      try {
        const parseResult = wsTypingSchema.safeParse(data);
        if (!parseResult.success) return;

        // Remove typing indicator
        await this.redis.del(
          `${MESSAGING_REDIS_KEYS.TYPING}:${data.conversationId}:${userId}`
        );

        // Broadcast to conversation
        socket.to(`${ROOM_PREFIXES.CONVERSATION}${data.conversationId}`).emit('typing:update', {
          conversationId: data.conversationId,
          userId,
          isTyping: false,
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        this.fastify.log.error({ error, userId }, 'Failed to handle typing stop');
      }
    });
  }

  // ==================== CONVERSATION EVENTS ====================

  private setupConversationEvents(socket: AuthenticatedSocket): void {
    const { userId } = socket.data;

    socket.on('conversation:join', async (data: ConversationJoinEvent) => {
      try {
        const parseResult = wsConversationJoinSchema.safeParse(data);
        if (!parseResult.success) return;

        // Verify membership
        const conversation = await Conversation.findOne({
          _id: new Types.ObjectId(data.conversationId),
          'participants.userId': new Types.ObjectId(userId),
          'participants.isDeleted': false,
          status: 'active',
        });

        if (!conversation) {
          socket.emit('error', {
            code: 'NOT_PARTICIPANT',
            message: 'Not a participant in this conversation',
          });
          return;
        }

        socket.join(`${ROOM_PREFIXES.CONVERSATION}${data.conversationId}`);

        this.fastify.log.debug(
          { userId, conversationId: data.conversationId },
          'Joined conversation room'
        );

        // Get undelivered messages and mark as delivered
        const undelivered = await Message.getUndeliveredMessages(
          data.conversationId,
          userId
        );

        if (undelivered.length > 0) {
          const messageIds = undelivered.map((m) => m._id);
          await Message.markManyDelivered(messageIds, userId);

          // Notify senders
          const senderIds = [...new Set(undelivered.map((m) => m.senderId.toString()))];
          for (const senderId of senderIds) {
            this.io.to(`${ROOM_PREFIXES.USER}${senderId}`).emit('message:delivered', {
              messageId: undelivered[undelivered.length - 1]._id.toString(),
              conversationId: data.conversationId,
              deliveredTo: userId,
              deliveredAt: new Date().toISOString(),
            });
          }
        }
      } catch (error) {
        this.fastify.log.error({ error, userId }, 'Failed to join conversation');
      }
    });

    socket.on('conversation:leave', (data: ConversationJoinEvent) => {
      socket.leave(`${ROOM_PREFIXES.CONVERSATION}${data.conversationId}`);
    });
  }

  // ==================== PRESENCE EVENTS ====================

  private setupPresenceEvents(socket: AuthenticatedSocket): void {
    const { userId } = socket.data;

    socket.on('presence:update', async (data: PresenceUpdateEvent) => {
      try {
        // Rate limit
        const rateLimitResult = await this.checkRateLimit(userId, 'presence:update');
        if (!rateLimitResult.allowed) return;

        await this.updatePresence(userId, data.status);
      } catch (error) {
        this.fastify.log.error({ error, userId }, 'Failed to update presence');
      }
    });

    // Heartbeat
    socket.on('ping', () => {
      socket.emit('pong', { timestamp: new Date().toISOString() });

      // Refresh online status
      this.redis.expire(`${MESSAGING_REDIS_KEYS.ONLINE}:${userId}`, 60);
    });
  }

  // ==================== KEY EVENTS ====================

  private setupKeyEvents(socket: AuthenticatedSocket): void {
    const { userId } = socket.data;

    socket.on('keys:get', async (data: KeysGetEvent) => {
      try {
        // Rate limit
        const rateLimitResult = await this.checkRateLimit(userId, 'keys:get');
        if (!rateLimitResult.allowed) {
          socket.emit('error', {
            code: 'RATE_LIMITED',
            message: 'Too many key requests',
          });
          return;
        }

        const parseResult = wsKeysGetSchema.safeParse(data);
        if (!parseResult.success) return;

        // Get public keys from UserKeys model
        // This would be implemented in the users module
        // const userKeys = await UserKeys.find({ userId: data.userId, isActive: true });

        // Placeholder response
        socket.emit('keys:response', {
          userId: data.userId,
          keys: [],
        });
      } catch (error) {
        this.fastify.log.error({ error, userId }, 'Failed to get keys');
      }
    });
  }

  // ==================== HELPERS ====================

  /**
   * Join all user's conversation rooms
   */
  private async joinUserConversations(socket: AuthenticatedSocket): Promise<void> {
    const { userId } = socket.data;

    try {
      const conversations = await Conversation.find({
        'participants.userId': new Types.ObjectId(userId),
        'participants.isDeleted': false,
        status: 'active',
      }).select('_id');

      for (const conv of conversations) {
        socket.join(`${ROOM_PREFIXES.CONVERSATION}${conv._id.toString()}`);
      }

      this.fastify.log.debug(
        { userId, count: conversations.length },
        'Joined conversation rooms'
      );
    } catch (error) {
      this.fastify.log.error({ error, userId }, 'Failed to join conversation rooms');
    }
  }

  /**
   * Update user presence
   */
  private async updatePresence(
    userId: string,
    status: 'online' | 'away' | 'offline'
  ): Promise<void> {
    try {
      // Check if user shows online status
      const settings = await messagingSettingsService.getSettings(userId);
      if (!settings.showOnlineStatus && status !== 'offline') {
        return;
      }

      if (status === 'offline') {
        // Store last seen and remove online status
        await this.redis.hset(`user:${userId}:presence`, {
          lastSeenAt: new Date().toISOString(),
        });
        await this.redis.del(`${MESSAGING_REDIS_KEYS.ONLINE}:${userId}`);
      } else {
        // Set online status with TTL
        await this.redis.hset(`${MESSAGING_REDIS_KEYS.ONLINE}:${userId}`, {
          status,
          updatedAt: new Date().toISOString(),
        });
        await this.redis.expire(`${MESSAGING_REDIS_KEYS.ONLINE}:${userId}`, 60);
      }

      // Broadcast to followers/contacts (simplified)
      this.io.emit('presence:update', {
        userId,
        status,
        lastSeenAt: status === 'offline' ? new Date().toISOString() : undefined,
      });
    } catch (error) {
      this.fastify.log.error({ error, userId }, 'Failed to update presence');
    }
  }

  /**
   * Check rate limit for an action
   */
  private async checkRateLimit(
    userId: string,
    action: keyof typeof WS_RATE_LIMITS
  ): Promise<RateLimitCheck> {
    const limit = WS_RATE_LIMITS[action];
    const key = `rate:ws:${action}:${userId}`;

    const count = await this.redis.incr(key);

    if (count === 1) {
      await this.redis.pexpire(key, limit.window);
    }

    const ttl = await this.redis.pttl(key);

    return {
      allowed: count <= limit.max,
      remaining: Math.max(0, limit.max - count),
      resetIn: Math.max(0, ttl),
    };
  }

  // ==================== PUBLIC METHODS ====================

  /**
   * Send message to a user
   */
  emitToUser(userId: string, event: string, data: unknown): void {
    this.io.to(`${ROOM_PREFIXES.USER}${userId}`).emit(event as any, data);
  }

  /**
   * Send message to a conversation
   */
  emitToConversation(conversationId: string, event: string, data: unknown): void {
    this.io.to(`${ROOM_PREFIXES.CONVERSATION}${conversationId}`).emit(event as any, data);
  }

  /**
   * Check if user is online
   */
  async isUserOnline(userId: string): Promise<boolean> {
    const exists = await this.redis.exists(`${MESSAGING_REDIS_KEYS.ONLINE}:${userId}`);
    return exists === 1;
  }
}

// ==================== FACTORY ====================

let messagingGateway: MessagingGateway | null = null;

export function initMessagingGateway(fastify: FastifyInstance): MessagingGateway {
  if (!messagingGateway) {
    messagingGateway = new MessagingGateway(fastify);
  }
  return messagingGateway;
}

export function getMessagingGateway(): MessagingGateway {
  if (!messagingGateway) {
    throw new Error('MessagingGateway not initialized');
  }
  return messagingGateway;
}
