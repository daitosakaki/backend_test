// backend/src/modules/social/comments/comments.service.ts

/**
 * Comments Service
 * Business logic for comment management
 */

import { FastifyInstance } from 'fastify';
import { Comment, CommentDocument } from './comments.model.js';
import { Post } from '../posts/posts.model.js';
import { Interaction } from '../interactions/interactions.model.js';
import { User } from '../../users/users.model.js';
import { Block } from '../../users/blocks.model.js';
import { AppError } from '../../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../../shared/errors/error-codes.js';
import { emitter } from '../../../shared/events/emitter.js';

// ==================== TYPES ====================

interface CommentAuthor {
  id: string;
  username: string;
  displayName: string;
  avatar?: string;
  isVerified: boolean;
}

interface CommentWithAuthor {
  id: string;
  author: CommentAuthor;
  content: string;
  stats: {
    likesCount: number;
    repliesCount: number;
  };
  isLiked: boolean;
  parentId?: string;
  createdAt: Date;
}

interface CreateCommentBody {
  content: string;
  parentId?: string;
}

interface PaginatedResult<T> {
  data: T[];
  pagination: {
    hasMore: boolean;
    nextCursor: string | null;
  };
}

// ==================== CONSTANTS ====================

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

// ==================== SERVICE CLASS ====================

export class CommentsService {
  constructor(private fastify: FastifyInstance) {}

  // ==================== CREATE ====================

  /**
   * Create a comment on a post
   */
  async createComment(
    postId: string,
    body: CreateCommentBody,
    userId: string
  ): Promise<CommentWithAuthor> {
    const post = await Post.findById(postId);
    if (!post || post.status !== 'active') {
      throw AppError.notFound('Post not found', ERROR_CODES.POST_NOT_FOUND);
    }

    // Check if comments are disabled
    if (post.commentsDisabled) {
      throw AppError.forbidden('Comments are disabled', ERROR_CODES.COMMENTS_DISABLED);
    }

    // Check if blocked
    const hasBlock = await (Block as any).hasBlockRelationship(userId, post.authorId.toString());
    if (hasBlock) {
      throw AppError.forbidden('Cannot comment on this post', ERROR_CODES.BLOCKED_USER);
    }

    // Validate parent comment if provided
    let parentComment = null;
    if (body.parentId) {
      parentComment = await Comment.findById(body.parentId);
      if (!parentComment || parentComment.status !== 'active') {
        throw AppError.notFound('Parent comment not found', ERROR_CODES.COMMENT_NOT_FOUND);
      }
      if (parentComment.postId.toString() !== postId) {
        throw AppError.badRequest('Invalid parent comment', ERROR_CODES.INVALID_PARENT_COMMENT);
      }
    }

    // Extract mentions
    const mentions = this.extractMentions(body.content);
    const mentionUserIds = await this.resolveMentions(mentions);

    // Create comment
    const comment = await Comment.create({
      postId,
      authorId: userId,
      parentId: body.parentId || null,
      content: body.content,
      mentions: mentionUserIds,
    });

    // Update post stats
    await Post.incrementStat(postId, 'commentsCount', 1);

    // Update parent comment stats if reply
    if (parentComment) {
      await Comment.updateOne(
        { _id: body.parentId },
        { $inc: { 'stats.repliesCount': 1 } }
      );
    }

    // Emit event
    const commentJson = comment.toJSON() as any;
    emitter.emit('comment.created', {
      comment: {
        id: commentJson.id,
        postId: commentJson.postId || postId,
        authorId: commentJson.authorId || userId,
        parentId: commentJson.parentId,
      },
      postId,
      userId,
      authorId: post.authorId.toString(),
      parentId: body.parentId,
    });

    return this.formatCommentWithAuthor(comment, userId);
  }

  // ==================== READ ====================

  /**
   * Get comments for a post
   */
  async getComments(
    postId: string,
    viewerId: string,
    options: { limit?: number; cursor?: string; parentId?: string } = {}
  ): Promise<PaginatedResult<CommentWithAuthor>> {
    const { limit = DEFAULT_PAGE_SIZE, cursor, parentId } = options;
    const actualLimit = Math.min(limit, MAX_PAGE_SIZE);

    const post = await Post.findById(postId);
    if (!post || post.status !== 'active') {
      throw AppError.notFound('Post not found', ERROR_CODES.POST_NOT_FOUND);
    }

    // Get blocked IDs
    const blockedIds = await (Block as any).getAllBlockedIds(viewerId);

    const query: Record<string, any> = {
      postId,
      status: 'active',
      parentId: parentId || null,
      authorId: { $nin: blockedIds },
    };

    if (cursor) {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
      query.createdAt = { $gt: new Date(decoded.createdAt) };
    }

    const comments = await Comment.find(query)
      .sort({ createdAt: 1 })
      .limit(actualLimit + 1)
      .populate('authorId', 'username displayName avatar isVerified');

    const hasMore = comments.length > actualLimit;
    const data = hasMore ? comments.slice(0, actualLimit) : comments;

    const formattedData = await Promise.all(
      data.map((c) => this.formatCommentWithAuthor(c, viewerId))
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
   * Get replies to a comment
   */
  async getReplies(
    commentId: string,
    viewerId: string,
    options: { limit?: number; cursor?: string } = {}
  ): Promise<PaginatedResult<CommentWithAuthor>> {
    const { limit = 10, cursor } = options;
    const actualLimit = Math.min(limit, MAX_PAGE_SIZE);

    const comment = await Comment.findById(commentId);
    if (!comment || comment.status !== 'active') {
      throw AppError.notFound('Comment not found', ERROR_CODES.COMMENT_NOT_FOUND);
    }

    // Get blocked IDs
    const blockedIds = await (Block as any).getAllBlockedIds(viewerId);

    const query: Record<string, any> = {
      parentId: commentId,
      status: 'active',
      authorId: { $nin: blockedIds },
    };

    if (cursor) {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
      query.createdAt = { $gt: new Date(decoded.createdAt) };
    }

    const replies = await Comment.find(query)
      .sort({ createdAt: 1 })
      .limit(actualLimit + 1)
      .populate('authorId', 'username displayName avatar isVerified');

    const hasMore = replies.length > actualLimit;
    const data = hasMore ? replies.slice(0, actualLimit) : replies;

    const formattedData = await Promise.all(
      data.map((c) => this.formatCommentWithAuthor(c, viewerId))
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

  // ==================== DELETE ====================

  /**
   * Delete a comment
   */
  async deleteComment(commentId: string, userId: string): Promise<void> {
    const comment = await Comment.findById(commentId);
    if (!comment) {
      throw AppError.notFound('Comment not found', ERROR_CODES.COMMENT_NOT_FOUND);
    }

    // Check ownership
    if (comment.authorId.toString() !== userId) {
      // Also allow post author to delete comments
      const post = await Post.findById(comment.postId);
      if (!post || post.authorId.toString() !== userId) {
        throw AppError.forbidden('Not authorized', ERROR_CODES.NOT_AUTHORIZED);
      }
    }

    comment.status = 'deleted';
    await comment.save();

    // Update post stats
    await Post.incrementStat(comment.postId.toString(), 'commentsCount', -1);

    // Update parent comment stats if reply
    if (comment.parentId) {
      await Comment.updateOne(
        { _id: comment.parentId },
        { $inc: { 'stats.repliesCount': -1 } }
      );
    }

    // Emit event
    emitter.emit('comment.deleted', {
      commentId,
      postId: comment.postId.toString(),
      userId,
    });
  }

  // ==================== HELPERS ====================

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

  private async formatCommentWithAuthor(
    comment: CommentDocument,
    viewerId?: string
  ): Promise<CommentWithAuthor> {
    // Get author info (may already be populated)
    let author: CommentAuthor;
    if (comment.populated('authorId')) {
      const authorData = comment.authorId as any;
      author = {
        id: authorData._id.toString(),
        username: authorData.username,
        displayName: authorData.displayName,
        avatar: authorData.avatar,
        isVerified: authorData.isVerified || false,
      };
    } else {
      const authorDoc = await User.findById(comment.authorId).select(
        'username displayName avatar isVerified'
      );
      author = {
        id: comment.authorId.toString(),
        username: authorDoc?.username || 'unknown',
        displayName: authorDoc?.displayName || 'Unknown',
        avatar: authorDoc?.avatar,
        isVerified: authorDoc?.isVerified || false,
      };
    }

    // Check if liked
    let isLiked = false;
    if (viewerId) {
      const like = await Interaction.findInteraction(viewerId, comment.id, 'comment', 'like');
      isLiked = !!like;
    }

    return {
      id: comment.id,
      author,
      content: comment.content,
      stats: comment.stats,
      isLiked,
      parentId: comment.parentId?.toString(),
      createdAt: comment.createdAt,
    };
  }
}
