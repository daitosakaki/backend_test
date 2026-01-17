// backend/src/shared/events/handlers/notification.handler.ts

/**
 * Notification Event Handlers
 * Handles events that trigger notifications
 */

import { FastifyInstance } from 'fastify';
import { emitter } from '../emitter.js';
import type {
  PostLikedEvent,
  CommentCreatedEvent,
  CommentLikedEvent,
  UserFollowedEvent,
  UserFollowAcceptedEvent,
  PostRepostedEvent,
  PostQuotedEvent,
  MessageSentEvent,
} from '../types.js';

export function initNotificationHandlers(fastify: FastifyInstance): void {
  // ==================== POST EVENTS ====================

  emitter.on('post.liked', async (data: PostLikedEvent) => {
    try {
      // Don't notify if user liked their own post
      if (data.userId === data.authorId) return;

      fastify.log.debug({ event: 'post.liked', data }, 'Creating notification');

      // Create notification via notification service
      // await notificationService.create({
      //   userId: data.authorId,
      //   type: 'like',
      //   actorId: data.userId,
      //   targetType: 'post',
      //   targetId: data.postId,
      // });
    } catch (error) {
      fastify.log.error({ error, event: 'post.liked' }, 'Failed to handle post.liked event');
    }
  });

  emitter.on('post.reposted', async (data: PostRepostedEvent) => {
    try {
      if (data.userId === data.authorId) return;

      fastify.log.debug({ event: 'post.reposted', data }, 'Creating notification');

      // await notificationService.create({
      //   userId: data.authorId,
      //   type: 'repost',
      //   actorId: data.userId,
      //   targetType: 'post',
      //   targetId: data.postId,
      // });
    } catch (error) {
      fastify.log.error({ error, event: 'post.reposted' }, 'Failed to handle post.reposted event');
    }
  });

  emitter.on('post.quoted', async (data: PostQuotedEvent) => {
    try {
      if (data.userId === data.authorId) return;

      fastify.log.debug({ event: 'post.quoted', data }, 'Creating notification');

      // await notificationService.create({
      //   userId: data.authorId,
      //   type: 'quote',
      //   actorId: data.userId,
      //   targetType: 'post',
      //   targetId: data.postId,
      // });
    } catch (error) {
      fastify.log.error({ error, event: 'post.quoted' }, 'Failed to handle post.quoted event');
    }
  });

  // ==================== COMMENT EVENTS ====================

  emitter.on('comment.created', async (data: CommentCreatedEvent) => {
    try {
      // Don't notify if user commented on their own post
      if (data.userId === data.authorId) return;

      fastify.log.debug({ event: 'comment.created', data }, 'Creating notification');

      // Notify post author
      // await notificationService.create({
      //   userId: data.authorId,
      //   type: 'comment',
      //   actorId: data.userId,
      //   targetType: 'post',
      //   targetId: data.postId,
      // });

      // If reply, notify parent comment author
      // if (data.parentId) {
      //   await notificationService.create({
      //     userId: parentCommentAuthorId,
      //     type: 'reply',
      //     actorId: data.userId,
      //     targetType: 'comment',
      //     targetId: data.comment.id,
      //   });
      // }
    } catch (error) {
      fastify.log.error({ error, event: 'comment.created' }, 'Failed to handle comment.created event');
    }
  });

  emitter.on('comment.liked', async (data: CommentLikedEvent) => {
    try {
      if (data.userId === data.authorId) return;

      fastify.log.debug({ event: 'comment.liked', data }, 'Creating notification');

      // await notificationService.create({
      //   userId: data.authorId,
      //   type: 'comment_like',
      //   actorId: data.userId,
      //   targetType: 'comment',
      //   targetId: data.commentId,
      // });
    } catch (error) {
      fastify.log.error({ error, event: 'comment.liked' }, 'Failed to handle comment.liked event');
    }
  });

  // ==================== FOLLOW EVENTS ====================

  emitter.on('user.followed', async (data: UserFollowedEvent) => {
    try {
      fastify.log.debug({ event: 'user.followed', data }, 'Creating notification');

      const notificationType = data.status === 'pending' ? 'follow_request' : 'follow';

      // await notificationService.create({
      //   userId: data.followingId,
      //   type: notificationType,
      //   actorId: data.followerId,
      //   targetType: 'user',
      //   targetId: data.followerId,
      // });
    } catch (error) {
      fastify.log.error({ error, event: 'user.followed' }, 'Failed to handle user.followed event');
    }
  });

  emitter.on('user.followAccepted', async (data: UserFollowAcceptedEvent) => {
    try {
      fastify.log.debug({ event: 'user.followAccepted', data }, 'Creating notification');

      // await notificationService.create({
      //   userId: data.followerId,
      //   type: 'follow_accepted',
      //   actorId: data.followingId,
      //   targetType: 'user',
      //   targetId: data.followingId,
      // });
    } catch (error) {
      fastify.log.error({ error, event: 'user.followAccepted' }, 'Failed to handle user.followAccepted event');
    }
  });

  // ==================== MESSAGE EVENTS ====================

  emitter.on('message.sent', async (data: MessageSentEvent) => {
    try {
      fastify.log.debug({ event: 'message.sent', data }, 'Processing message notification');

      // Push notification for offline users
      // for (const recipientId of data.recipientIds) {
      //   if (recipientId !== data.message.senderId) {
      //     await pushService.sendMessageNotification(recipientId, data.message);
      //   }
      // }
    } catch (error) {
      fastify.log.error({ error, event: 'message.sent' }, 'Failed to handle message.sent event');
    }
  });

  fastify.log.info('Notification event handlers initialized');
}
