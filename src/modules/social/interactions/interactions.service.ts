// backend/src/modules/social/interactions/interactions.service.ts

/**
 * Interactions Service
 * Business logic for likes, dislikes, and other interactions
 */

import { FastifyInstance } from 'fastify';
import { Interaction } from './interactions.model.js';
import { Post } from '../posts/posts.model.js';
import { Comment } from '../comments/comments.model.js';
import { AppError } from '../../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../../shared/errors/error-codes.js';
import { emitter } from '../../../shared/events/emitter.js';

// ==================== TYPES ====================

interface InteractionResult {
  likesCount: number;
  dislikesCount?: number;
}

// ==================== SERVICE CLASS ====================

export class InteractionsService {
  constructor(private fastify: FastifyInstance) {}

  // ==================== POST INTERACTIONS ====================

  /**
   * Like a post
   */
  async likePost(postId: string, userId: string): Promise<InteractionResult> {
    const post = await Post.findById(postId);
    if (!post || post.status !== 'active') {
      throw AppError.notFound('Post not found', ERROR_CODES.POST_NOT_FOUND);
    }

    // Check if already liked
    const existingLike = await Interaction.findInteraction(userId, postId, 'post', 'like');
    if (existingLike) {
      return { likesCount: post.stats.likesCount };
    }

    // Remove dislike if exists
    const existingDislike = await Interaction.findInteraction(userId, postId, 'post', 'dislike');
    if (existingDislike) {
      await existingDislike.deleteOne();
      await Post.incrementStat(postId, 'dislikesCount', -1);
    }

    // Create like
    await Interaction.create({
      userId,
      targetId: postId,
      targetType: 'post',
      type: 'like',
    });

    // Update stats
    await Post.incrementStat(postId, 'likesCount', 1);

    // Emit event
    emitter.emit('post.liked', {
      postId,
      userId,
      authorId: post.authorId.toString(),
    });

    const updated = await Post.findById(postId);
    return {
      likesCount: updated?.stats.likesCount || 0,
      dislikesCount: updated?.stats.dislikesCount || 0,
    };
  }

  /**
   * Unlike a post
   */
  async unlikePost(postId: string, userId: string): Promise<InteractionResult> {
    const post = await Post.findById(postId);
    if (!post || post.status !== 'active') {
      throw AppError.notFound('Post not found', ERROR_CODES.POST_NOT_FOUND);
    }

    const existingLike = await Interaction.findInteraction(userId, postId, 'post', 'like');
    if (!existingLike) {
      return { likesCount: post.stats.likesCount };
    }

    await existingLike.deleteOne();
    await Post.incrementStat(postId, 'likesCount', -1);

    // Emit event
    emitter.emit('post.unliked', { postId, userId });

    const updated = await Post.findById(postId);
    return {
      likesCount: updated?.stats.likesCount || 0,
      dislikesCount: updated?.stats.dislikesCount || 0,
    };
  }

  /**
   * Dislike a post
   */
  async dislikePost(postId: string, userId: string): Promise<InteractionResult> {
    const post = await Post.findById(postId);
    if (!post || post.status !== 'active') {
      throw AppError.notFound('Post not found', ERROR_CODES.POST_NOT_FOUND);
    }

    // Check if already disliked
    const existingDislike = await Interaction.findInteraction(userId, postId, 'post', 'dislike');
    if (existingDislike) {
      return {
        likesCount: post.stats.likesCount,
        dislikesCount: post.stats.dislikesCount,
      };
    }

    // Remove like if exists
    const existingLike = await Interaction.findInteraction(userId, postId, 'post', 'like');
    if (existingLike) {
      await existingLike.deleteOne();
      await Post.incrementStat(postId, 'likesCount', -1);
    }

    // Create dislike
    await Interaction.create({
      userId,
      targetId: postId,
      targetType: 'post',
      type: 'dislike',
    });

    // Update stats
    await Post.incrementStat(postId, 'dislikesCount', 1);

    const updated = await Post.findById(postId);
    return {
      likesCount: updated?.stats.likesCount || 0,
      dislikesCount: updated?.stats.dislikesCount || 0,
    };
  }

  /**
   * Remove dislike from a post
   */
  async removeDislike(postId: string, userId: string): Promise<InteractionResult> {
    const post = await Post.findById(postId);
    if (!post || post.status !== 'active') {
      throw AppError.notFound('Post not found', ERROR_CODES.POST_NOT_FOUND);
    }

    const existingDislike = await Interaction.findInteraction(userId, postId, 'post', 'dislike');
    if (!existingDislike) {
      return {
        likesCount: post.stats.likesCount,
        dislikesCount: post.stats.dislikesCount,
      };
    }

    await existingDislike.deleteOne();
    await Post.incrementStat(postId, 'dislikesCount', -1);

    const updated = await Post.findById(postId);
    return {
      likesCount: updated?.stats.likesCount || 0,
      dislikesCount: updated?.stats.dislikesCount || 0,
    };
  }

  // ==================== COMMENT INTERACTIONS ====================

  /**
   * Like a comment
   */
  async likeComment(commentId: string, userId: string): Promise<{ likesCount: number }> {
    const comment = await Comment.findById(commentId);
    if (!comment || comment.status !== 'active') {
      throw AppError.notFound('Comment not found', ERROR_CODES.COMMENT_NOT_FOUND);
    }

    // Check if already liked
    const existingLike = await Interaction.findInteraction(userId, commentId, 'comment', 'like');
    if (existingLike) {
      return { likesCount: comment.stats.likesCount };
    }

    // Create like
    await Interaction.create({
      userId,
      targetId: commentId,
      targetType: 'comment',
      type: 'like',
    });

    // Update stats
    await Comment.updateOne(
      { _id: commentId },
      { $inc: { 'stats.likesCount': 1 } }
    );

    // Emit event
    emitter.emit('comment.liked', {
      commentId,
      userId,
      authorId: comment.authorId.toString(),
      postId: comment.postId.toString(),
    });

    const updated = await Comment.findById(commentId);
    return { likesCount: updated?.stats.likesCount || 0 };
  }

  /**
   * Unlike a comment
   */
  async unlikeComment(commentId: string, userId: string): Promise<{ likesCount: number }> {
    const comment = await Comment.findById(commentId);
    if (!comment || comment.status !== 'active') {
      throw AppError.notFound('Comment not found', ERROR_CODES.COMMENT_NOT_FOUND);
    }

    const existingLike = await Interaction.findInteraction(userId, commentId, 'comment', 'like');
    if (!existingLike) {
      return { likesCount: comment.stats.likesCount };
    }

    await existingLike.deleteOne();
    await Comment.updateOne(
      { _id: commentId },
      { $inc: { 'stats.likesCount': -1 } }
    );

    const updated = await Comment.findById(commentId);
    return { likesCount: updated?.stats.likesCount || 0 };
  }

  // ==================== QUERY METHODS ====================

  /**
   * Get users who liked a post
   */
  async getPostLikers(
    postId: string,
    options: { limit?: number; cursor?: string } = {}
  ): Promise<{ data: any[]; pagination: { hasMore: boolean; nextCursor: string | null } }> {
    const { limit = 20, cursor } = options;

    const interactions = await Interaction.getInteractionsByTarget(
      postId,
      'post',
      'like',
      { limit, cursor }
    );

    const hasMore = interactions.length > limit;
    const data = hasMore ? interactions.slice(0, limit) : interactions;

    const formattedData = data.map((i: any) => ({
      id: i.userId._id.toString(),
      username: i.userId.username,
      displayName: i.userId.displayName,
      avatar: i.userId.avatar,
      isVerified: i.userId.isVerified,
      likedAt: i.createdAt,
    }));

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
   * Check if user has liked a post
   */
  async hasLikedPost(postId: string, userId: string): Promise<boolean> {
    return Interaction.hasInteraction(userId, postId, 'post', 'like');
  }

  /**
   * Check if user has disliked a post
   */
  async hasDislikedPost(postId: string, userId: string): Promise<boolean> {
    return Interaction.hasInteraction(userId, postId, 'post', 'dislike');
  }

  /**
   * Get interaction states for multiple posts
   */
  async getInteractionStates(
    postIds: string[],
    userId: string
  ): Promise<Map<string, { isLiked: boolean; isDisliked: boolean }>> {
    const interactions = await Interaction.find({
      userId,
      targetId: { $in: postIds },
      targetType: 'post',
      type: { $in: ['like', 'dislike'] },
    });

    const stateMap = new Map<string, { isLiked: boolean; isDisliked: boolean }>();

    // Initialize all posts
    postIds.forEach((id) => {
      stateMap.set(id, { isLiked: false, isDisliked: false });
    });

    // Update based on interactions
    interactions.forEach((i) => {
      const postId = i.targetId.toString();
      const state = stateMap.get(postId)!;
      if (i.type === 'like') {
        state.isLiked = true;
      } else if (i.type === 'dislike') {
        state.isDisliked = true;
      }
    });

    return stateMap;
  }
}
