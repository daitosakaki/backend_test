// backend/src/modules/messaging/conversations/conversations.routes.ts

/**
 * Conversations Routes
 * REST API endpoints for conversation management
 */

import { FastifyPluginAsync } from 'fastify';
import { conversationsService } from './conversations.service.js';
import { messagesService } from '../messages/messages.service.js';
import { validateBody, validateQuery, validateParams } from '../../../shared/middlewares/validate.middleware.js';
import {
  createConversationSchema,
  updateConversationSchema,
  getConversationsQuerySchema,
  sendMessageSchema,
  getMessagesQuerySchema,
  markAsReadSchema,
} from '../messaging.schema.js';

// ==================== PARAM SCHEMAS ====================

const conversationIdParamSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
  },
  required: ['id'],
};

const messageIdParamSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    messageId: { type: 'string' },
  },
  required: ['id', 'messageId'],
};

// ==================== ROUTES ====================

export const conversationsRoutes: FastifyPluginAsync = async (fastify) => {
  // All routes require authentication
  fastify.addHook('onRequest', fastify.authenticate);

  // ==================== CONVERSATIONS ====================

  /**
   * GET /conversations
   * Get user's conversations
   */
  fastify.get(
    '/',
    {
      schema: {
        tags: ['Messaging'],
        summary: 'Get conversations',
        querystring: {
          type: 'object',
          properties: {
            cursor: { type: 'string' },
            limit: { type: 'number', minimum: 1, maximum: 50 },
            archived: { type: 'boolean' },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'array' },
              pagination: {
                type: 'object',
                properties: {
                  hasMore: { type: 'boolean' },
                  nextCursor: { type: 'string', nullable: true },
                },
              },
            },
          },
        },
      },
      preHandler: validateQuery(getConversationsQuerySchema),
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const query = request.query as {
        cursor?: string;
        limit?: number;
        archived?: boolean;
      };

      const result = await conversationsService.getConversations(userId, query);

      return reply.send({
        success: true,
        data: result.conversations,
        pagination: result.pagination,
      });
    }
  );

  /**
   * POST /conversations
   * Create a new conversation
   */
  fastify.post(
    '/',
    {
      schema: {
        tags: ['Messaging'],
        summary: 'Create conversation',
        body: {
          type: 'object',
          properties: {
            participantIds: { type: 'array', items: { type: 'string' } },
            type: { type: 'string', enum: ['direct', 'group', 'listing', 'dating'] },
            group: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                avatar: { type: 'string' },
                description: { type: 'string' },
              },
            },
          },
          required: ['participantIds'],
        },
        response: {
          201: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'object' },
            },
          },
        },
      },
      preHandler: validateBody(createConversationSchema),
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const dto = request.body as {
        participantIds: string[];
        type?: 'direct' | 'group' | 'listing' | 'dating';
        group?: { name?: string; avatar?: string; description?: string };
      };

      const conversation = await conversationsService.createConversation(userId, dto);

      return reply.code(201).send({
        success: true,
        data: conversation,
      });
    }
  );

  /**
   * GET /conversations/:id
   * Get single conversation
   */
  fastify.get(
    '/:id',
    {
      schema: {
        tags: ['Messaging'],
        summary: 'Get conversation by ID',
        params: conversationIdParamSchema,
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'object' },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const { id } = request.params as { id: string };

      const conversation = await conversationsService.getConversation(id, userId);

      return reply.send({
        success: true,
        data: conversation,
      });
    }
  );

  /**
   * PATCH /conversations/:id
   * Update conversation settings (archive, mute)
   */
  fastify.patch(
    '/:id',
    {
      schema: {
        tags: ['Messaging'],
        summary: 'Update conversation',
        params: conversationIdParamSchema,
        body: {
          type: 'object',
          properties: {
            isArchived: { type: 'boolean' },
            isMuted: { type: 'boolean' },
            mutedUntil: { type: 'string', format: 'date-time' },
          },
        },
      },
      preHandler: validateBody(updateConversationSchema),
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const { id } = request.params as { id: string };
      const dto = request.body as {
        isArchived?: boolean;
        isMuted?: boolean;
        mutedUntil?: string;
      };

      const conversation = await conversationsService.updateConversation(id, userId, dto);

      return reply.send({
        success: true,
        data: conversation,
      });
    }
  );

  /**
   * DELETE /conversations/:id
   * Delete conversation for user
   */
  fastify.delete(
    '/:id',
    {
      schema: {
        tags: ['Messaging'],
        summary: 'Delete conversation',
        params: conversationIdParamSchema,
        response: {
          204: { type: 'null' },
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const { id } = request.params as { id: string };

      await conversationsService.deleteForUser(id, userId);

      return reply.code(204).send();
    }
  );

  // ==================== MESSAGES ====================

  /**
   * GET /conversations/:id/messages
   * Get messages in a conversation
   */
  fastify.get(
    '/:id/messages',
    {
      schema: {
        tags: ['Messaging'],
        summary: 'Get messages',
        params: conversationIdParamSchema,
        querystring: {
          type: 'object',
          properties: {
            cursor: { type: 'string' },
            limit: { type: 'number', minimum: 1, maximum: 100 },
            before: { type: 'string', format: 'date-time' },
            after: { type: 'string', format: 'date-time' },
          },
        },
      },
      preHandler: validateQuery(getMessagesQuerySchema),
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const { id } = request.params as { id: string };
      const query = request.query as {
        cursor?: string;
        limit?: number;
        before?: string;
        after?: string;
      };

      const result = await messagesService.getMessages(id, userId, query);

      return reply.send({
        success: true,
        data: result.messages,
        pagination: result.pagination,
      });
    }
  );

  /**
   * POST /conversations/:id/messages
   * Send a message (HTTP fallback for WebSocket)
   */
  fastify.post(
    '/:id/messages',
    {
      schema: {
        tags: ['Messaging'],
        summary: 'Send message',
        params: conversationIdParamSchema,
        body: {
          type: 'object',
          properties: {
            type: { type: 'string', enum: ['text', 'image', 'video', 'voice', 'file'] },
            encrypted: {
              type: 'object',
              properties: {
                content: { type: 'string' },
                nonce: { type: 'string' },
                algorithm: { type: 'string' },
              },
              required: ['content', 'nonce'],
            },
            media: { type: 'object' },
            replyTo: { type: 'string' },
          },
          required: ['encrypted'],
        },
        response: {
          201: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  sentAt: { type: 'string' },
                },
              },
            },
          },
        },
      },
      preHandler: validateBody(sendMessageSchema),
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const { id } = request.params as { id: string };
      const dto = request.body as {
        type: 'text' | 'image' | 'video' | 'voice' | 'file';
        encrypted: { content: string; nonce: string; algorithm?: string };
        media?: object;
        replyTo?: string;
      };

      const result = await messagesService.sendMessage(id, userId, {
        type: dto.type || 'text',
        encrypted: {
          content: dto.encrypted.content,
          nonce: dto.encrypted.nonce,
          algorithm: dto.encrypted.algorithm || 'x25519-aes256gcm',
        },
        media: dto.media as any,
        replyTo: dto.replyTo,
      });

      return reply.code(201).send({
        success: true,
        data: {
          id: result.message._id.toString(),
          sentAt: result.message.createdAt.toISOString(),
        },
      });
    }
  );

  /**
   * POST /conversations/:id/read
   * Mark messages as read
   */
  fastify.post(
    '/:id/read',
    {
      schema: {
        tags: ['Messaging'],
        summary: 'Mark messages as read',
        params: conversationIdParamSchema,
        body: {
          type: 'object',
          properties: {
            messageId: { type: 'string' },
          },
          required: ['messageId'],
        },
      },
      preHandler: validateBody(markAsReadSchema),
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const { id } = request.params as { id: string };
      const { messageId } = request.body as { messageId: string };

      await messagesService.markRead(id, messageId, userId);

      return reply.send({ success: true });
    }
  );

  /**
   * DELETE /conversations/:id/messages/:messageId
   * Delete a message
   */
  fastify.delete(
    '/:id/messages/:messageId',
    {
      schema: {
        tags: ['Messaging'],
        summary: 'Delete message',
        params: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            messageId: { type: 'string' },
          },
          required: ['id', 'messageId'],
        },
        querystring: {
          type: 'object',
          properties: {
            forEveryone: { type: 'boolean' },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const { messageId } = request.params as { id: string; messageId: string };
      const { forEveryone } = request.query as { forEveryone?: boolean };

      if (forEveryone) {
        await messagesService.deleteForEveryone(messageId, userId);
      } else {
        await messagesService.deleteForUser(messageId, userId);
      }

      return reply.code(204).send();
    }
  );

  // ==================== GROUP MANAGEMENT ====================

  /**
   * POST /conversations/:id/participants
   * Add participants to group
   */
  fastify.post(
    '/:id/participants',
    {
      schema: {
        tags: ['Messaging'],
        summary: 'Add participants to group',
        params: conversationIdParamSchema,
        body: {
          type: 'object',
          properties: {
            participantIds: { type: 'array', items: { type: 'string' } },
          },
          required: ['participantIds'],
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const { id } = request.params as { id: string };
      const { participantIds } = request.body as { participantIds: string[] };

      const conversation = await conversationsService.addParticipants(
        id,
        userId,
        participantIds
      );

      return reply.send({
        success: true,
        data: conversation,
      });
    }
  );

  /**
   * DELETE /conversations/:id/participants/:participantId
   * Remove participant from group
   */
  fastify.delete(
    '/:id/participants/:participantId',
    {
      schema: {
        tags: ['Messaging'],
        summary: 'Remove participant from group',
        params: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            participantId: { type: 'string' },
          },
          required: ['id', 'participantId'],
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const { id, participantId } = request.params as {
        id: string;
        participantId: string;
      };

      const conversation = await conversationsService.removeParticipant(
        id,
        userId,
        participantId
      );

      return reply.send({
        success: true,
        data: conversation,
      });
    }
  );

  /**
   * POST /conversations/:id/leave
   * Leave a group conversation
   */
  fastify.post(
    '/:id/leave',
    {
      schema: {
        tags: ['Messaging'],
        summary: 'Leave group conversation',
        params: conversationIdParamSchema,
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const { id } = request.params as { id: string };

      await conversationsService.leaveGroup(id, userId);

      return reply.code(204).send();
    }
  );

  /**
   * PATCH /conversations/:id/group
   * Update group info
   */
  fastify.patch(
    '/:id/group',
    {
      schema: {
        tags: ['Messaging'],
        summary: 'Update group info',
        params: conversationIdParamSchema,
        body: {
          type: 'object',
          properties: {
            name: { type: 'string', maxLength: 100 },
            avatar: { type: 'string' },
            description: { type: 'string', maxLength: 500 },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const { id } = request.params as { id: string };
      const updates = request.body as {
        name?: string;
        avatar?: string;
        description?: string;
      };

      const conversation = await conversationsService.updateGroup(id, userId, updates);

      return reply.send({
        success: true,
        data: conversation,
      });
    }
  );
};
