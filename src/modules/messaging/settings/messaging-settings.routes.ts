// backend/src/modules/messaging/settings/messaging-settings.routes.ts

/**
 * Messaging Settings Routes
 * REST API endpoints for messaging preferences
 */

import { FastifyPluginAsync } from 'fastify';
import { messagingSettingsService } from './messaging-settings.service.js';
import { validateBody } from '../../../shared/middlewares/validate.middleware.js';
import { updateMessagingSettingsSchema } from '../messaging.schema.js';

// ==================== ROUTES ====================

export const messagingSettingsRoutes: FastifyPluginAsync = async (fastify) => {
  // All routes require authentication
  fastify.addHook('onRequest', fastify.authenticate);

  /**
   * GET /messages/settings
   * Get messaging settings
   */
  fastify.get(
    '/settings',
    {
      schema: {
        tags: ['Messaging'],
        summary: 'Get messaging settings',
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  showOnlineStatus: { type: 'boolean' },
                  showLastSeen: { type: 'boolean' },
                  showTypingIndicator: { type: 'boolean' },
                  showReadReceipts: { type: 'boolean' },
                  mediaAutoDownload: {
                    type: 'string',
                    enum: ['always', 'wifi', 'never'],
                  },
                  autoDeleteMessages: {
                    type: 'string',
                    enum: ['off', '24h', '7d', '30d'],
                  },
                  quietHours: {
                    type: 'object',
                    properties: {
                      enabled: { type: 'boolean' },
                      startTime: { type: 'string' },
                      endTime: { type: 'string' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;

      const settings = await messagingSettingsService.getSettings(userId);

      return reply.send({
        success: true,
        data: settings,
      });
    }
  );

  /**
   * PATCH /messages/settings
   * Update messaging settings
   */
  fastify.patch(
    '/settings',
    {
      schema: {
        tags: ['Messaging'],
        summary: 'Update messaging settings',
        body: {
          type: 'object',
          properties: {
            showOnlineStatus: { type: 'boolean' },
            showLastSeen: { type: 'boolean' },
            showTypingIndicator: { type: 'boolean' },
            showReadReceipts: { type: 'boolean' },
            mediaAutoDownload: {
              type: 'string',
              enum: ['always', 'wifi', 'never'],
            },
            autoDeleteMessages: {
              type: 'string',
              enum: ['off', '24h', '7d', '30d'],
            },
            quietHours: {
              type: 'object',
              properties: {
                enabled: { type: 'boolean' },
                startTime: { type: 'string' },
                endTime: { type: 'string' },
              },
            },
          },
        },
      },
      preHandler: validateBody(updateMessagingSettingsSchema),
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const dto = request.body as {
        showOnlineStatus?: boolean;
        showLastSeen?: boolean;
        showTypingIndicator?: boolean;
        showReadReceipts?: boolean;
        mediaAutoDownload?: 'always' | 'wifi' | 'never';
        autoDeleteMessages?: 'off' | '24h' | '7d' | '30d';
        quietHours?: {
          enabled: boolean;
          startTime?: string;
          endTime?: string;
        };
      };

      const settings = await messagingSettingsService.updateSettings(userId, dto);

      return reply.send({
        success: true,
        data: settings,
      });
    }
  );

  /**
   * GET /messages/blocked
   * Get blocked users list
   */
  fastify.get(
    '/blocked',
    {
      schema: {
        tags: ['Messaging'],
        summary: 'Get blocked users',
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'array',
                items: { type: 'string' },
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;

      const blockedUsers = await messagingSettingsService.getBlockedUsers(userId);

      return reply.send({
        success: true,
        data: blockedUsers,
      });
    }
  );

  /**
   * POST /messages/block/:userId
   * Block a user
   */
  fastify.post(
    '/block/:userId',
    {
      schema: {
        tags: ['Messaging'],
        summary: 'Block a user',
        params: {
          type: 'object',
          properties: {
            userId: { type: 'string' },
          },
          required: ['userId'],
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const { userId: targetUserId } = request.params as { userId: string };

      await messagingSettingsService.blockUser(userId, targetUserId);

      return reply.send({ success: true });
    }
  );

  /**
   * DELETE /messages/block/:userId
   * Unblock a user
   */
  fastify.delete(
    '/block/:userId',
    {
      schema: {
        tags: ['Messaging'],
        summary: 'Unblock a user',
        params: {
          type: 'object',
          properties: {
            userId: { type: 'string' },
          },
          required: ['userId'],
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const { userId: targetUserId } = request.params as { userId: string };

      await messagingSettingsService.unblockUser(userId, targetUserId);

      return reply.send({ success: true });
    }
  );
};
