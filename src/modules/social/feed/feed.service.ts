// backend/src/modules/social/feed/feed.service.ts

/**
 * Feed Service
 * Business logic for various feed types
 */

import { FastifyInstance } from 'fastify';
import { Post } from '../posts/posts.model.js';
import { PostsService } from '../posts/posts.service.js';
import { Follow } from '../../users/follows.model.js';
import { Block } from '../../users/blocks.model.js';
import { PostWithAuthor, PaginatedResult } from '../posts/posts.types.js';

// ==================== CONSTANTS ====================

const CACHE_TTL = {
  HOME_FEED: 60, // 1 minute
  EXPLORE_FEED: 60,
};

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

// ==================== SERVICE CLASS ====================

export class FeedService {
  private postsService: PostsService;

  constructor(private fastify: FastifyInstance) {
    this.postsService = new PostsService(fastify);
  }

  // ==================== HOME FEED ====================

  /**
   * Get home feed (posts from followed users)
   */
  async getHomeFeed(
    userId: string,
    options: { limit?: number; cursor?: string } = {}
  ): Promise<PaginatedResult<PostWithAuthor>> {
    const { limit = DEFAULT_PAGE_SIZE, cursor } = options;
    const actualLimit = Math.min(limit, MAX_PAGE_SIZE);

    // Get following IDs
    const followingIds = await (Follow as any).getFollowingIds(userId);
    
    // Include user's own posts
    followingIds.push(userId);

    // Get blocked IDs
    const blockedIds = await (Block as any).getAllBlockedIds(userId);

    const query: Record<string, any> = {
      authorId: { $in: followingIds, $nin: blockedIds },
      status: 'active',
      visibility: { $in: ['public', 'followers'] },
    };

    if (cursor) {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
      query.createdAt = { $lt: new Date(decoded.createdAt) };
    }

    const posts = await Post.find(query)
      .sort({ createdAt: -1 })
      .limit(actualLimit + 1);

    const hasMore = posts.length > actualLimit;
    const data = hasMore ? posts.slice(0, actualLimit) : posts;

    const formattedData = await Promise.all(
      data.map((p) => this.postsService.formatPostWithAuthor(p, userId))
    );

    const lastItem = data[data.length - 1];
    const nextCursor =
      hasMore && lastItem
        ? Buffer.from(JSON.stringify({ createdAt: lastItem.createdAt })).toString('base64url')
        : null;

    return {
      data: formattedData,
      pagination: { hasMore, nextCursor },
    };
  }

  // ==================== EXPLORE FEED ====================

  /**
   * Get explore feed (algorithmic/trending posts)
   */
  async getExploreFeed(
    userId: string,
    options: { limit?: number; cursor?: string } = {}
  ): Promise<PaginatedResult<PostWithAuthor>> {
    const { limit = DEFAULT_PAGE_SIZE, cursor } = options;
    const actualLimit = Math.min(limit, MAX_PAGE_SIZE);

    // Get blocked IDs
    const blockedIds = await (Block as any).getAllBlockedIds(userId);

    const query: Record<string, any> = {
      authorId: { $nin: blockedIds },
      status: 'active',
      visibility: 'public',
    };

    if (cursor) {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
      query._id = { $lt: decoded.id };
    }

    // For explore, we use a mix of recent and popular posts
    // Simple algorithm: sort by engagement score + recency
    const posts = await Post.aggregate([
      { $match: query },
      {
        $addFields: {
          engagementScore: {
            $add: [
              { $multiply: ['$stats.likesCount', 2] },
              { $multiply: ['$stats.commentsCount', 3] },
              { $multiply: ['$stats.repostsCount', 4] },
            ],
          },
        },
      },
      {
        $sort: {
          engagementScore: -1,
          createdAt: -1,
        },
      },
      { $limit: actualLimit + 1 },
    ]);

    const hasMore = posts.length > actualLimit;
    const data = hasMore ? posts.slice(0, actualLimit) : posts;

    // Convert aggregation results to documents
    const postDocs = await Post.find({ _id: { $in: data.map((p) => p._id) } });
    const postMap = new Map(postDocs.map((p) => [p.id, p]));

    const formattedData = await Promise.all(
      data.map((p) => {
        const doc = postMap.get(p._id.toString());
        return doc ? this.postsService.formatPostWithAuthor(doc, userId) : null;
      })
    );

    const validData = formattedData.filter((p): p is PostWithAuthor => p !== null);

    const lastItem = data[data.length - 1];
    const nextCursor =
      hasMore && lastItem
        ? Buffer.from(JSON.stringify({ id: lastItem._id.toString() })).toString('base64url')
        : null;

    return {
      data: validData,
      pagination: { hasMore, nextCursor },
    };
  }

  // ==================== USER TIMELINE ====================

  /**
   * Get user timeline (posts by a specific user)
   */
  async getUserTimeline(
    targetUserId: string,
    viewerId: string,
    options: { limit?: number; cursor?: string } = {}
  ): Promise<PaginatedResult<PostWithAuthor>> {
    return this.postsService.getPostsByAuthor(targetUserId, viewerId, options);
  }

  // ==================== HASHTAG FEED ====================

  /**
   * Get posts by hashtag
   */
  async getHashtagFeed(
    tag: string,
    userId: string,
    options: { limit?: number; cursor?: string } = {}
  ): Promise<PaginatedResult<PostWithAuthor>> {
    const { limit = DEFAULT_PAGE_SIZE, cursor } = options;
    const actualLimit = Math.min(limit, MAX_PAGE_SIZE);

    // Get blocked IDs
    const blockedIds = await (Block as any).getAllBlockedIds(userId);

    const normalizedTag = tag.toLowerCase().replace(/^#/, '');

    const query: Record<string, any> = {
      hashtags: normalizedTag,
      authorId: { $nin: blockedIds },
      status: 'active',
      visibility: 'public',
    };

    if (cursor) {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
      query.createdAt = { $lt: new Date(decoded.createdAt) };
    }

    const posts = await Post.find(query)
      .sort({ createdAt: -1 })
      .limit(actualLimit + 1);

    const hasMore = posts.length > actualLimit;
    const data = hasMore ? posts.slice(0, actualLimit) : posts;

    const formattedData = await Promise.all(
      data.map((p) => this.postsService.formatPostWithAuthor(p, userId))
    );

    const lastItem = data[data.length - 1];
    const nextCursor =
      hasMore && lastItem
        ? Buffer.from(JSON.stringify({ createdAt: lastItem.createdAt })).toString('base64url')
        : null;

    return {
      data: formattedData,
      pagination: { hasMore, nextCursor },
    };
  }

  // ==================== NEARBY FEED ====================

  /**
   * Get posts near a location
   */
  async getNearbyFeed(
    userId: string,
    coordinates: [number, number],
    options: { limit?: number; cursor?: string; maxDistance?: number } = {}
  ): Promise<PaginatedResult<PostWithAuthor>> {
    const { limit = DEFAULT_PAGE_SIZE, cursor, maxDistance = 10000 } = options; // 10km default
    const actualLimit = Math.min(limit, MAX_PAGE_SIZE);

    // Get blocked IDs
    const blockedIds = await (Block as any).getAllBlockedIds(userId);

    const query: Record<string, any> = {
      location: {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates,
          },
          $maxDistance: maxDistance,
        },
      },
      authorId: { $nin: blockedIds },
      status: 'active',
      visibility: 'public',
    };

    if (cursor) {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
      query.createdAt = { $lt: new Date(decoded.createdAt) };
    }

    const posts = await Post.find(query).limit(actualLimit + 1);

    const hasMore = posts.length > actualLimit;
    const data = hasMore ? posts.slice(0, actualLimit) : posts;

    const formattedData = await Promise.all(
      data.map((p) => this.postsService.formatPostWithAuthor(p, userId))
    );

    const lastItem = data[data.length - 1];
    const nextCursor =
      hasMore && lastItem
        ? Buffer.from(JSON.stringify({ createdAt: lastItem.createdAt })).toString('base64url')
        : null;

    return {
      data: formattedData,
      pagination: { hasMore, nextCursor },
    };
  }
}
