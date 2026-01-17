// backend/src/modules/notifications/notifications.routes.ts

/**
 * Notifications Routes
 * REST API endpoints for notification management
 */

import { FastifyPluginAsync } from 'fastify';
import { validateBody, validateQuery } from '../../shared/middlewares/validate.middleware.js';
import {
  getNotificationsQuerySchema,
  updateNotificationSettingsSchema,
  registerDeviceSchema,
  unregisterDeviceSchema,
  markReadSchema,
} from './notifications.schema.js';

// ==================== ROUTES ====================

export const notificationsRoutes: FastifyPluginAsync = async (fastify) => {
  // Get services from Fastify instance
  const notificationsService = fastify.notificationsService;

  // All routes require authentication
  fastify.addHook('onRequest', fastify.authenticate);

  // ==================== NOTIFICATIONS ====================

  /**
   * GET /notifications
   * Get user's notifications
   */
  fastify.get(
    '/',
    {
      schema: {
        tags: ['Notifications'],
        summary: 'Get notifications',
        querystring: {
          type: 'object',
          properties: {
            cursor: { type: 'string' },
            limit: { type: 'number', minimum: 1, maximum: 50 },
            type: { type: 'string' },
            unreadOnly: { type: 'boolean' },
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
      preHandler: validateQuery(getNotificationsQuerySchema),
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const query = request.query as {
        cursor?: string;
        limit?: number;
        type?: string;
        unreadOnly?: boolean;
      };

      const result = await notificationsService.getNotifications(userId, query as any);

      return reply.send({
        success: true,
        data: result.notifications,
        pagination: result.pagination,
      });
    }
  );

  /**
   * GET /notifications/unread-count
   * Get unread notification count
   */
  fastify.get(
    '/unread-count',
    {
      schema: {
        tags: ['Notifications'],
        summary: 'Get unread count',
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  count: { type: 'number' },
                },
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;

      const result = await notificationsService.getUnreadCount(userId);

      return reply.send({
        success: true,
        data: result,
      });
    }
  );

  /**
   * PATCH /notifications/:id/read
   * Mark single notification as read
   */
  fastify.patch(
    '/:id/read',
    {
      schema: {
        tags: ['Notifications'],
        summary: 'Mark notification as read',
        params: {
          type: 'object',
          properties: {
            id: { type: 'string' },
          },
          required: ['id'],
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
      const { id } = request.params as { id: string };

      await notificationsService.markAsRead(id, userId);

      return reply.send({ success: true });
    }
  );

  /**
   * POST /notifications/read
   * Mark multiple notifications as read
   */
  fastify.post(
    '/read',
    {
      schema: {
        tags: ['Notifications'],
        summary: 'Mark multiple notifications as read',
        body: {
          type: 'object',
          properties: {
            notificationIds: { type: 'array', items: { type: 'string' } },
            markAll: { type: 'boolean' },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  markedCount: { type: 'number' },
                },
              },
            },
          },
        },
      },
      preHandler: validateBody(markReadSchema),
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const { notificationIds, markAll } = request.body as {
        notificationIds?: string[];
        markAll?: boolean;
      };

      let markedCount: number;

      if (markAll) {
        markedCount = await notificationsService.markAllAsRead(userId);
      } else if (notificationIds && notificationIds.length > 0) {
        markedCount = await notificationsService.markManyAsRead(userId, notificationIds);
      } else {
        markedCount = 0;
      }

      return reply.send({
        success: true,
        data: { markedCount },
      });
    }
  );

  /**
   * POST /notifications/read-all
   * Mark all notifications as read
   */
  fastify.post(
    '/read-all',
    {
      schema: {
        tags: ['Notifications'],
        summary: 'Mark all notifications as read',
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  markedCount: { type: 'number' },
                },
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.userId;

      const markedCount = await notificationsService.markAllAsRead(userId);

      return reply.send({
        success: true,
        data: { markedCount },
      });
    }
  );

  // ==================== SETTINGS ====================

  /**
   * GET /notifications/settings
   * Get notification settings
   */
  fastify.get(
    '/settings',
    {
      schema: {
        tags: ['Notifications'],
        summary: 'Get notification settings',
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

      const settings = await notificationsService.getSettings(userId);

      return reply.send({
        success: true,
        data: settings,
      });
    }
  );

  /**
   * PATCH /notifications/settings
   * Update notification settings
   */
  fastify.patch(
    '/settings',
    {
      schema: {
        tags: ['Notifications'],
        summary: 'Update notification settings',
        body: {
          type: 'object',
          properties: {
            channels: {
              type: 'object',
              properties: {
                push: { type: 'boolean' },
                email: { type: 'boolean' },
                sms: { type: 'boolean' },
              },
            },
            social: {
              type: 'object',
              properties: {
                likes: { type: 'boolean' },
                comments: { type: 'boolean' },
                mentions: { type: 'boolean' },
                follows: { type: 'boolean' },
                reposts: { type: 'boolean' },
                quotes: { type: 'boolean' },
              },
            },
            messages: {
              type: 'object',
              properties: {
                directMessages: { type: 'boolean' },
                groupMessages: { type: 'boolean' },
                messageRequests: { type: 'boolean' },
              },
            },
            display: {
              type: 'object',
              properties: {
                sound: { type: 'boolean' },
                vibration: { type: 'boolean' },
                showPreview: { type: 'boolean' },
                badgeCount: { type: 'boolean' },
              },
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
      preHandler: validateBody(updateNotificationSettingsSchema),
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const dto = request.body as any;

      const settings = await notificationsService.updateSettings(userId, dto);

      return reply.send({
        success: true,
        data: settings,
      });
    }
  );

  // ==================== DEVICE REGISTRATION ====================

  /**
   * POST /notifications/devices
   * Register device for push notifications
   */
  fastify.post(
    '/devices',
    {
      schema: {
        tags: ['Notifications'],
        summary: 'Register device for push notifications',
        body: {
          type: 'object',
          properties: {
            token: { type: 'string' },
            deviceId: { type: 'string' },
            platform: { type: 'string', enum: ['ios', 'android', 'web'] },
          },
          required: ['token', 'deviceId', 'platform'],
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
      preHandler: validateBody(registerDeviceSchema),
    },
    async (request, reply) => {
      const userId = request.user.userId;
      const { token, deviceId, platform } = request.body as {
        token: string;
        deviceId: string;
        platform: 'ios' | 'android' | 'web';
      };

      await notificationsService.registerDevice(userId, token, deviceId, platform);

      return reply.send({ success: true });
    }
  );

  /**
   * DELETE /notifications/devices/:deviceId
   * Unregister device
   */
  fastify.delete(
    '/devices/:deviceId',
    {
      schema: {
        tags: ['Notifications'],
        summary: 'Unregister device',
        params: {
          type: 'object',
          properties: {
            deviceId: { type: 'string' },
          },
          required: ['deviceId'],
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
      const { deviceId } = request.params as { deviceId: string };

      await notificationsService.unregisterDevice(userId, deviceId);

      return reply.send({ success: true });
    }
  );
};
