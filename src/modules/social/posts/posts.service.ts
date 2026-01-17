// backend/src/modules/social/posts/posts.service.ts

/**
 * Posts Service
 * Business logic for post management
 */

import { FastifyInstance } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import { Types } from 'mongoose';
import { Post, PostDocument } from './posts.model.js';
import { Interaction } from '../interactions/interactions.model.js';
import { Bookmark } from '../bookmarks/bookmarks.model.js';
import { Hashtag } from '../hashtags/hashtags.model.js';
import { User } from '../../users/users.model.js';
import { Follow } from '../../users/follows.model.js';
import { Block } from '../../users/blocks.model.js';
import { AppError } from '../../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../../shared/errors/error-codes.js';
import { emitter } from '../../../shared/events/emitter.js';
import {
  CreatePostBody,
  UpdatePostBody,
  CreateQuoteBody,
  VotePollBody,
  PostWithAuthor,
  PostAuthor,
  PaginatedResult,
} from './posts.types.js';

// ==================== CONSTANTS ====================

const CACHE_TTL = {
  POST: 300, // 5 minutes
};

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

// ==================== SERVICE CLASS ====================

export class PostsService {
  constructor(private fastify: FastifyInstance) {}

  // ==================== CREATE OPERATIONS ====================

  /**
   * Create a new post
   */
  async createPost(body: CreatePostBody, userId: string): Promise<PostWithAuthor> {
    // Extract mentions from text
    const mentions = this.extractMentions(body.text || '');
    const mentionUserIds = await this.resolveMentions(mentions);

    // Build poll with IDs
    let poll = undefined;
    if (body.type === 'poll' && body.poll) {
      poll = {
        question: body.poll.question,
        options: body.poll.options.map((text) => ({
          id: uuidv4(),
          text,
          votesCount: 0,
        })),
        totalVotes: 0,
        endsAt: body.poll.endsAt ? new Date(body.poll.endsAt) : undefined,
        allowMultiple: body.poll.allowMultiple || false,
      };
    }

    // Build location
    let location = undefined;
    if (body.location) {
      location = {
        type: 'Point' as const,
        coordinates: [body.location.longitude, body.location.latitude] as [number, number],
        name: body.location.name,
      };
    }

    const post = await Post.create({
      authorId: userId,
      type: body.type,
      content: {
        text: body.text,
        media: body.media,
        poll,
      },
      visibility: body.visibility || 'public',
      location,
      commentsDisabled: body.commentsDisabled || false,
      mentions: mentionUserIds,
    });

    // Update user stats
    await User.updateOne({ _id: userId }, { $inc: { 'stats.postsCount': 1 } });

    // Update hashtag counts
    if (post.hashtags.length > 0) {
      await this.updateHashtagCounts(post.hashtags, 1);
    }

    // Emit event
    const postJson = post.toJSON() as any;
    emitter.emit('post.created', {
      post: {
        id: postJson.id,
        authorId: postJson.authorId || userId,
        type: postJson.type,
        hashtags: postJson.hashtags || [],
        mentions: postJson.mentions || [],
      },
      authorId: userId,
    });

    return this.formatPostWithAuthor(post, userId);
  }

  /**
   * Create a repost (without comment)
   */
  async createRepost(postId: string, userId: string): Promise<{ repostId: string; repostsCount: number }> {
    const originalPost = await Post.findById(postId);
    if (!originalPost || originalPost.status !== 'active') {
      throw AppError.notFound('Post not found', ERROR_CODES.POST_NOT_FOUND);
    }

    // Check if already reposted
    const existingRepost = await Post.findOne({
      authorId: userId,
      'repost.isRepost': true,
      'repost.originalPostId': postId,
      'repost.isQuote': false,
      status: 'active',
    });

    if (existingRepost) {
      throw AppError.conflict('Already reposted', ERROR_CODES.ALREADY_REPOSTED);
    }

    // Create repost
    const repost = await Post.create({
      authorId: userId,
      type: originalPost.type,
      content: originalPost.content,
      visibility: 'public',
      repost: {
        isRepost: true,
        originalPostId: originalPost._id,
        originalAuthorId: originalPost.authorId,
        isQuote: false,
      },
    });

    // Update original post stats
    await Post.incrementStat(postId, 'repostsCount', 1);

    // Emit event
    emitter.emit('post.reposted', {
      postId,
      repostId: repost.id,
      userId,
      authorId: originalPost.authorId.toString(),
    });

    const updated = await Post.findById(postId);
    return {
      repostId: repost.id,
      repostsCount: updated?.stats.repostsCount || 0,
    };
  }

  /**
   * Create a quote post
   */
  async createQuote(postId: string, body: CreateQuoteBody, userId: string): Promise<PostWithAuthor> {
    const originalPost = await Post.findById(postId);
    if (!originalPost || originalPost.status !== 'active') {
      throw AppError.notFound('Post not found', ERROR_CODES.POST_NOT_FOUND);
    }

    const mentions = this.extractMentions(body.text || '');
    const mentionUserIds = await this.resolveMentions(mentions);

    const quote = await Post.create({
      authorId: userId,
      type: 'text',
      content: { text: body.text },
      visibility: body.visibility || 'public',
      repost: {
        isRepost: true,
        originalPostId: originalPost._id,
        originalAuthorId: originalPost.authorId,
        isQuote: true,
      },
      mentions: mentionUserIds,
    });

    // Update original post stats
    await Post.incrementStat(postId, 'quotesCount', 1);

    // Emit event
    emitter.emit('post.quoted', {
      postId,
      quoteId: quote.id,
      userId,
      authorId: originalPost.authorId.toString(),
    });

    return this.formatPostWithAuthor(quote, userId);
  }

  // ==================== READ OPERATIONS ====================

  /**
   * Get a single post by ID
   */
  async getPost(postId: string, viewerId?: string): Promise<PostWithAuthor> {
    const post = await Post.findById(postId);
    if (!post || post.status !== 'active') {
      throw AppError.notFound('Post not found', ERROR_CODES.POST_NOT_FOUND);
    }

    // Check visibility
    if (post.visibility !== 'public' && viewerId) {
      const canView = await this.canViewPost(post, viewerId);
      if (!canView) {
        throw AppError.notFound('Post not found', ERROR_CODES.POST_NOT_FOUND);
      }
    }

    // Increment view count
    await Post.incrementStat(postId, 'viewsCount', 1);

    return this.formatPostWithAuthor(post, viewerId);
  }

  /**
   * Get posts by author
   */
  async getPostsByAuthor(
    authorId: string,
    viewerId: string,
    options: { limit?: number; cursor?: string } = {}
  ): Promise<PaginatedResult<PostWithAuthor>> {
    const { limit = DEFAULT_PAGE_SIZE, cursor } = options;
    const actualLimit = Math.min(limit, MAX_PAGE_SIZE);

    // Check if blocked
    const hasBlock = await (Block as any).hasBlockRelationship(viewerId, authorId);
    if (hasBlock) {
      throw AppError.notFound('User not found', ERROR_CODES.USER_NOT_FOUND);
    }

    // Check if viewer can see posts
    const author = await User.findById(authorId);
    if (!author) {
      throw AppError.notFound('User not found', ERROR_CODES.USER_NOT_FOUND);
    }

    let visibilityFilter: Record<string, any> = { visibility: 'public' };
    if (viewerId === authorId) {
      visibilityFilter = {}; // Can see all own posts
    } else if (author.isPrivate) {
      const isFollowing = await (Follow as any).isFollowing(viewerId, authorId);
      if (!isFollowing) {
        visibilityFilter = { visibility: 'public' };
      } else {
        visibilityFilter = { visibility: { $in: ['public', 'followers'] } };
      }
    }

    const query: Record<string, any> = {
      authorId,
      status: 'active',
      ...visibilityFilter,
    };

    if (cursor) {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
      query.createdAt = { $lt: new Date(decoded.createdAt) };
    }

    const posts = await Post.find(query)
      .sort({ isPinned: -1, createdAt: -1 })
      .limit(actualLimit + 1);

    const hasMore = posts.length > actualLimit;
    const data = hasMore ? posts.slice(0, actualLimit) : posts;

    const formattedData = await Promise.all(
      data.map((p) => this.formatPostWithAuthor(p, viewerId))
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

  /**
   * Search posts
   */
  async searchPosts(
    query: string,
    viewerId: string,
    options: { limit?: number; cursor?: string } = {}
  ): Promise<PaginatedResult<PostWithAuthor>> {
    const { limit = DEFAULT_PAGE_SIZE, cursor } = options;
    const actualLimit = Math.min(limit, MAX_PAGE_SIZE);

    // Get blocked IDs
    const blockedIds = await (Block as any).getAllBlockedIds(viewerId);

    const mongoQuery: Record<string, any> = {
      $text: { $search: query },
      status: 'active',
      visibility: 'public',
      authorId: { $nin: blockedIds },
    };

    if (cursor) {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
      mongoQuery.createdAt = { $lt: new Date(decoded.createdAt) };
    }

    const posts = await Post.find(mongoQuery, { score: { $meta: 'textScore' } })
      .sort({ score: { $meta: 'textScore' }, createdAt: -1 })
      .limit(actualLimit + 1);

    const hasMore = posts.length > actualLimit;
    const data = hasMore ? posts.slice(0, actualLimit) : posts;

    const formattedData = await Promise.all(
      data.map((p) => this.formatPostWithAuthor(p, viewerId))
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

  // ==================== UPDATE OPERATIONS ====================

  /**
   * Update a post
   */
  async updatePost(postId: string, body: UpdatePostBody, userId: string): Promise<PostWithAuthor> {
    const post = await Post.findById(postId);
    if (!post || post.status !== 'active') {
      throw AppError.notFound('Post not found', ERROR_CODES.POST_NOT_FOUND);
    }

    if (post.authorId.toString() !== userId) {
      throw AppError.forbidden('Not authorized', ERROR_CODES.NOT_AUTHORIZED);
    }

    // Only allow updating certain fields
    const updateData: Record<string, any> = {};
    if (body.text !== undefined) {
      updateData['content.text'] = body.text;
    }
    if (body.visibility !== undefined) {
      updateData.visibility = body.visibility;
    }
    if (body.commentsDisabled !== undefined) {
      updateData.commentsDisabled = body.commentsDisabled;
    }

    const updated = await Post.findByIdAndUpdate(
      postId,
      { $set: updateData },
      { new: true }
    );

    // Invalidate cache
    await this.fastify.redis.del(`post:${postId}`);

    return this.formatPostWithAuthor(updated!, userId);
  }

  /**
   * Pin/unpin a post
   */
  async togglePinPost(postId: string, userId: string): Promise<{ isPinned: boolean }> {
    const post = await Post.findById(postId);
    if (!post || post.status !== 'active') {
      throw AppError.notFound('Post not found', ERROR_CODES.POST_NOT_FOUND);
    }

    if (post.authorId.toString() !== userId) {
      throw AppError.forbidden('Not authorized', ERROR_CODES.NOT_AUTHORIZED);
    }

    // If pinning, unpin other posts first
    if (!post.isPinned) {
      await Post.updateMany(
        { authorId: userId, isPinned: true },
        { $set: { isPinned: false } }
      );
    }

    post.isPinned = !post.isPinned;
    await post.save();

    return { isPinned: post.isPinned };
  }

  /**
   * Vote on a poll
   */
  async votePoll(postId: string, body: VotePollBody, userId: string): Promise<PostWithAuthor> {
    const post = await Post.findById(postId);
    if (!post || post.status !== 'active') {
      throw AppError.notFound('Post not found', ERROR_CODES.POST_NOT_FOUND);
    }

    if (post.type !== 'poll' || !post.content.poll) {
      throw AppError.badRequest('Post is not a poll', ERROR_CODES.NOT_A_POLL);
    }

    // Check if poll has ended
    if (post.content.poll.endsAt && post.content.poll.endsAt < new Date()) {
      throw AppError.badRequest('Poll has ended', ERROR_CODES.POLL_ENDED);
    }

    // Check if already voted
    const existingVote = await Interaction.findOne({
      userId,
      targetId: postId,
      targetType: 'post',
      type: 'poll_vote',
    });

    if (existingVote) {
      throw AppError.conflict('Already voted', ERROR_CODES.ALREADY_VOTED);
    }

    // Validate options
    const validOptionIds = post.content.poll.options.map((o) => o.id);
    const invalidOptions = body.optionIds.filter((id) => !validOptionIds.includes(id));
    if (invalidOptions.length > 0) {
      throw AppError.badRequest('Invalid poll options', ERROR_CODES.INVALID_POLL_OPTIONS);
    }

    // Check multiple selection
    if (!post.content.poll.allowMultiple && body.optionIds.length > 1) {
      throw AppError.badRequest('Multiple selection not allowed', ERROR_CODES.MULTIPLE_NOT_ALLOWED);
    }

    // Update vote counts
    const updateOps: Record<string, any> = {};
    body.optionIds.forEach((optionId) => {
      const optionIndex = post.content.poll!.options.findIndex((o) => o.id === optionId);
      if (optionIndex !== -1) {
        updateOps[`content.poll.options.${optionIndex}.votesCount`] = 1;
      }
    });
    updateOps['content.poll.totalVotes'] = 1;

    await Post.updateOne({ _id: postId }, { $inc: updateOps });

    // Record the vote
    await Interaction.create({
      userId,
      targetId: postId,
      targetType: 'post',
      type: 'poll_vote',
      metadata: { optionIds: body.optionIds },
    });

    const updated = await Post.findById(postId);
    return this.formatPostWithAuthor(updated!, userId);
  }

  // ==================== DELETE OPERATIONS ====================

  /**
   * Delete a post (soft delete)
   */
  async deletePost(postId: string, userId: string): Promise<void> {
    const post = await Post.findById(postId);
    if (!post) {
      throw AppError.notFound('Post not found', ERROR_CODES.POST_NOT_FOUND);
    }

    if (post.authorId.toString() !== userId) {
      throw AppError.forbidden('Not authorized', ERROR_CODES.NOT_AUTHORIZED);
    }

    post.status = 'deleted';
    await post.save();

    // Update user stats
    await User.updateOne({ _id: userId }, { $inc: { 'stats.postsCount': -1 } });

    // Update hashtag counts
    if (post.hashtags.length > 0) {
      await this.updateHashtagCounts(post.hashtags, -1);
    }

    // Invalidate cache
    await this.fastify.redis.del(`post:${postId}`);

    // Emit event
    emitter.emit('post.deleted', { postId, authorId: userId });
  }

  /**
   * Remove a repost
   */
  async removeRepost(postId: string, userId: string): Promise<void> {
    const repost = await Post.findOne({
      authorId: userId,
      'repost.isRepost': true,
      'repost.originalPostId': postId,
      'repost.isQuote': false,
      status: 'active',
    });

    if (!repost) {
      return; // Not reposted, just return
    }

    repost.status = 'deleted';
    await repost.save();

    // Update original post stats
    await Post.incrementStat(postId, 'repostsCount', -1);
  }

  // ==================== HELPER METHODS ====================

  private extractMentions(text: string): string[] {
    const mentionRegex = /@(\w+)/g;
    const matches = text.match(mentionRegex);
    if (!matches) return [];
    return [...new Set(matches.map((m) => m.slice(1).toLowerCase()))];
  }

  private async resolveMentions(usernames: string[]): Promise<string[]> {
    if (usernames.length === 0) return [];

    const users = await User.find({
      username: { $in: usernames },
      status: 'active',
    }).select('_id');

    return users.map((u) => u._id.toString());
  }

  private async updateHashtagCounts(hashtags: string[], increment: number): Promise<void> {
    const bulkOps = hashtags.map((tag) => ({
      updateOne: {
        filter: { name: tag },
        update: {
          $inc: { postsCount: increment },
          $setOnInsert: { name: tag, createdAt: new Date() },
        },
        upsert: true,
      },
    }));

    await Hashtag.bulkWrite(bulkOps);
  }

  private async canViewPost(post: PostDocument, viewerId: string): Promise<boolean> {
    if (post.authorId.toString() === viewerId) return true;
    if (post.visibility === 'public') return true;
    if (post.visibility === 'private') return false;

    // Followers only
    const isFollowing = await (Follow as any).isFollowing(viewerId, post.authorId.toString());
    return isFollowing;
  }

  async formatPostWithAuthor(post: PostDocument, viewerId?: string): Promise<PostWithAuthor> {
    // Get author info
    const author = await User.findById(post.authorId).select(
      'username displayName avatar isVerified'
    );

    const authorInfo: PostAuthor = {
      id: author?.id || post.authorId.toString(),
      username: author?.username || 'unknown',
      displayName: author?.displayName || 'Unknown',
      avatar: author?.avatar,
      isVerified: author?.isVerified || false,
    };

    // Get interaction states if viewer provided
    let isLiked = false;
    let isDisliked = false;
    let isReposted = false;
    let isBookmarked = false;
    let myVote: string[] | undefined;

    if (viewerId) {
      const [likeInteraction, dislikeInteraction, repostCheck, bookmarkCheck, voteInteraction] =
        await Promise.all([
          Interaction.findOne({
            userId: viewerId,
            targetId: post._id,
            targetType: 'post',
            type: 'like',
          }),
          Interaction.findOne({
            userId: viewerId,
            targetId: post._id,
            targetType: 'post',
            type: 'dislike',
          }),
          Post.findOne({
            authorId: viewerId,
            'repost.originalPostId': post._id,
            'repost.isQuote': false,
            status: 'active',
          }),
          Bookmark.findOne({ userId: viewerId, postId: post._id }),
          post.type === 'poll'
            ? Interaction.findOne({
                userId: viewerId,
                targetId: post._id,
                targetType: 'post',
                type: 'poll_vote',
              })
            : null,
        ]);

      isLiked = !!likeInteraction;
      isDisliked = !!dislikeInteraction;
      isReposted = !!repostCheck;
      isBookmarked = !!bookmarkCheck;
      if (voteInteraction?.metadata?.optionIds) {
        myVote = voteInteraction.metadata.optionIds;
      }
    }

    // Get original post if repost/quote
    let originalPost: PostWithAuthor | undefined;
    if (post.repost.isRepost && post.repost.originalPostId) {
      const originalPostId = post.repost.originalPostId instanceof Types.ObjectId 
        ? post.repost.originalPostId.toString() 
        : String(post.repost.originalPostId);
      const original = await Post.findById(originalPostId);
      if (original && original.status === 'active') {
        originalPost = await this.formatPostWithAuthor(original, viewerId);
      }
    }

    return {
      id: post.id,
      author: authorInfo,
      type: post.type,
      content: post.content,
      visibility: post.visibility,
      stats: post.stats,
      repost: post.repost.isRepost ? {
        isRepost: post.repost.isRepost,
        originalPostId: post.repost.originalPostId?.toString(),
        originalAuthorId: post.repost.originalAuthorId?.toString(),
        isQuote: post.repost.isQuote,
      } : undefined,
      hashtags: post.hashtags,
      mentions: post.mentions.map((m) => m.toString()),
      location: post.location,
      isPinned: post.isPinned,
      commentsDisabled: post.commentsDisabled,
      status: post.status,
      createdAt: post.createdAt,
      updatedAt: post.updatedAt,
      isLiked,
      isDisliked,
      isReposted,
      isBookmarked,
      myVote,
      originalPost,
    };
  }
}
