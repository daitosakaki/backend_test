// backend/src/shared/events/handlers/cache.handler.ts

/**
 * Cache Event Handlers
 * Handles cache invalidation based on events
 */

import { FastifyInstance } from 'fastify';
import { emitter } from '../emitter.js';
import type {
  UserUpdatedEvent,
  UserDeletedEvent,
  UserSettingsUpdatedEvent,
  UserFollowedEvent,
  UserUnfollowedEvent,
  UserBlockedEvent,
  UserUnblockedEvent,
  PostCreatedEvent,
  PostUpdatedEvent,
  PostDeletedEvent,
} from '../types.js';

// ==================== CACHE KEY PATTERNS ====================

const CACHE_KEYS = {
  user: (userId: string) => `user:${userId}`,
  userSettings: (userId: string) => `settings:${userId}`,
  userFollowing: (userId: string) => `following:${userId}`,
  userFollowers: (userId: string) => `followers:${userId}`,
  userBlocked: (userId: string) => `blocked:${userId}`,
  post: (postId: string) => `post:${postId}`,
  feed: (userId: string) => `feed:${userId}:*`,
  trending: () => 'trending:*',
};

export function initCacheHandlers(fastify: FastifyInstance): void {
  const { redis } = fastify;

  // ==================== USER CACHE INVALIDATION ====================

  emitter.on('user.updated', async (data: UserUpdatedEvent) => {
    try {
      await redis.del(CACHE_KEYS.user(data.userId));
      fastify.log.debug({ userId: data.userId }, 'User cache invalidated');
    } catch (error) {
      fastify.log.error({ error, event: 'user.updated' }, 'Failed to invalidate user cache');
    }
  });

  emitter.on('user.deleted', async (data: UserDeletedEvent) => {
    try {
      const keys = [
        CACHE_KEYS.user(data.userId),
        CACHE_KEYS.userSettings(data.userId),
        CACHE_KEYS.userFollowing(data.userId),
        CACHE_KEYS.userFollowers(data.userId),
        CACHE_KEYS.userBlocked(data.userId),
      ];
      await redis.del(...keys);

      // Also delete feed patterns
      const feedKeys = await redis.keys(CACHE_KEYS.feed(data.userId));
      if (feedKeys.length > 0) {
        await redis.del(...feedKeys);
      }

      fastify.log.debug({ userId: data.userId }, 'User and related caches invalidated');
    } catch (error) {
      fastify.log.error({ error, event: 'user.deleted' }, 'Failed to invalidate user cache');
    }
  });

  emitter.on('user.settingsUpdated', async (data: UserSettingsUpdatedEvent) => {
    try {
      await redis.del(CACHE_KEYS.userSettings(data.userId));
      fastify.log.debug({ userId: data.userId }, 'User settings cache invalidated');
    } catch (error) {
      fastify.log.error({ error, event: 'user.settingsUpdated' }, 'Failed to invalidate settings cache');
    }
  });

  // ==================== FOLLOW CACHE INVALIDATION ====================

  emitter.on('user.followed', async (data: UserFollowedEvent) => {
    try {
      await Promise.all([
        redis.del(CACHE_KEYS.userFollowing(data.followerId)),
        redis.del(CACHE_KEYS.userFollowers(data.followingId)),
      ]);

      // Invalidate home feed cache for follower
      const feedKeys = await redis.keys(CACHE_KEYS.feed(data.followerId));
      if (feedKeys.length > 0) {
        await redis.del(...feedKeys);
      }

      fastify.log.debug({ data }, 'Follow caches invalidated');
    } catch (error) {
      fastify.log.error({ error, event: 'user.followed' }, 'Failed to invalidate follow cache');
    }
  });

  emitter.on('user.unfollowed', async (data: UserUnfollowedEvent) => {
    try {
      await Promise.all([
        redis.del(CACHE_KEYS.userFollowing(data.followerId)),
        redis.del(CACHE_KEYS.userFollowers(data.followingId)),
      ]);

      // Invalidate home feed cache for follower
      const feedKeys = await redis.keys(CACHE_KEYS.feed(data.followerId));
      if (feedKeys.length > 0) {
        await redis.del(...feedKeys);
      }

      fastify.log.debug({ data }, 'Unfollow caches invalidated');
    } catch (error) {
      fastify.log.error({ error, event: 'user.unfollowed' }, 'Failed to invalidate unfollow cache');
    }
  });

  // ==================== BLOCK CACHE INVALIDATION ====================

  emitter.on('user.blocked', async (data: UserBlockedEvent) => {
    try {
      await Promise.all([
        redis.del(CACHE_KEYS.userBlocked(data.blockerId)),
        redis.del(CACHE_KEYS.userFollowing(data.blockerId)),
        redis.del(CACHE_KEYS.userFollowing(data.blockedId)),
        redis.del(CACHE_KEYS.userFollowers(data.blockerId)),
        redis.del(CACHE_KEYS.userFollowers(data.blockedId)),
      ]);

      fastify.log.debug({ data }, 'Block caches invalidated');
    } catch (error) {
      fastify.log.error({ error, event: 'user.blocked' }, 'Failed to invalidate block cache');
    }
  });

  emitter.on('user.unblocked', async (data: UserUnblockedEvent) => {
    try {
      await redis.del(CACHE_KEYS.userBlocked(data.blockerId));
      fastify.log.debug({ data }, 'Unblock cache invalidated');
    } catch (error) {
      fastify.log.error({ error, event: 'user.unblocked' }, 'Failed to invalidate unblock cache');
    }
  });

  // ==================== POST CACHE INVALIDATION ====================

  emitter.on('post.created', async (data: PostCreatedEvent) => {
    try {
      // Invalidate trending if has hashtags
      if (data.post.hashtags.length > 0) {
        const trendingKeys = await redis.keys(CACHE_KEYS.trending());
        if (trendingKeys.length > 0) {
          await redis.del(...trendingKeys);
        }
      }

      fastify.log.debug({ postId: data.post.id }, 'Post created cache handled');
    } catch (error) {
      fastify.log.error({ error, event: 'post.created' }, 'Failed to handle post.created cache');
    }
  });

  emitter.on('post.updated', async (data: PostUpdatedEvent) => {
    try {
      await redis.del(CACHE_KEYS.post(data.postId));
      fastify.log.debug({ postId: data.postId }, 'Post cache invalidated');
    } catch (error) {
      fastify.log.error({ error, event: 'post.updated' }, 'Failed to invalidate post cache');
    }
  });

  emitter.on('post.deleted', async (data: PostDeletedEvent) => {
    try {
      await redis.del(CACHE_KEYS.post(data.postId));
      fastify.log.debug({ postId: data.postId }, 'Deleted post cache invalidated');
    } catch (error) {
      fastify.log.error({ error, event: 'post.deleted' }, 'Failed to invalidate deleted post cache');
    }
  });

  fastify.log.info('Cache event handlers initialized');
}
