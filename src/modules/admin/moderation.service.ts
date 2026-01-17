// backend/src/modules/admin/moderation.service.ts

/**
 * Moderation Service
 * User management and content moderation
 */

import mongoose, { Types } from 'mongoose';
import { AdminLog } from './admin-logs.model.js';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import { emitter } from '../../shared/events/emitter.js';
import {
  UserStatus,
  AdminUsersQuery,
  AdminLogAction,
} from './admin.types.js';

// ==================== TYPES ====================

interface UserListResult {
  users: Array<{
    id: string;
    username: string;
    email: string;
    displayName: string;
    avatar?: string;
    status: UserStatus;
    isVerified: boolean;
    stats: {
      postsCount: number;
      followersCount: number;
      followingCount: number;
    };
    subscription: {
      plan: string;
      expiresAt?: Date;
    };
    createdAt: Date;
    lastSeenAt?: Date;
  }>;
  pagination: {
    hasMore: boolean;
    nextCursor: string | null;
    total: number;
  };
}

interface UserDetail {
  id: string;
  username: string;
  email: string;
  phone?: string;
  displayName: string;
  avatar?: string;
  coverImage?: string;
  bio?: string;
  website?: string;
  status: UserStatus;
  banReason?: string;
  suspendedUntil?: Date;
  isVerified: boolean;
  isPrivate: boolean;
  stats: {
    postsCount: number;
    followersCount: number;
    followingCount: number;
    likesCount: number;
  };
  subscription: {
    plan: string;
    expiresAt?: Date;
    subscribedAt?: Date;
  };
  verification: {
    email: boolean;
    phone: boolean;
    identity: boolean;
  };
  modules: {
    dating: boolean;
    listings: boolean;
  };
  createdAt: Date;
  updatedAt: Date;
  lastSeenAt?: Date;
}

// ==================== SERVICE ====================

export class ModerationService {
  // ==================== USER LISTING ====================

  /**
   * Get paginated list of users
   */
  async getUsers(query: AdminUsersQuery): Promise<UserListResult> {
    const User = mongoose.model('User');

    const {
      status,
      search,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      cursor,
      limit = 20,
    } = query;

    // Build query
    const filter: Record<string, unknown> = {};

    if (status) {
      filter.status = status;
    }

    if (search) {
      filter.$or = [
        { username: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { displayName: { $regex: search, $options: 'i' } },
      ];
    }

    // Cursor pagination
    if (cursor) {
      try {
        const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
        const sortValue = decoded[sortBy];
        const direction = sortOrder === 'desc' ? '$lt' : '$gt';

        filter.$or = [
          { [sortBy]: { [direction]: sortValue } },
          {
            [sortBy]: sortValue,
            _id: { [direction]: new Types.ObjectId(decoded.id) },
          },
        ];
      } catch {
        // Invalid cursor, ignore
      }
    }

    // Sort
    const sort: Record<string, 1 | -1> = {
      [sortBy]: sortOrder === 'desc' ? -1 : 1,
      _id: sortOrder === 'desc' ? -1 : 1,
    };

    // Execute query
    const [users, total] = await Promise.all([
      User.find(filter)
        .select('username email displayName avatar status isVerified stats subscription createdAt lastSeenAt')
        .sort(sort)
        .limit(limit + 1)
        .lean(),
      User.countDocuments(status ? { status } : {}),
    ]);

    const hasMore = users.length > limit;
    const resultUsers = hasMore ? users.slice(0, limit) : users;

    let nextCursor: string | null = null;
    if (hasMore && resultUsers.length > 0) {
      const lastUser = resultUsers[resultUsers.length - 1];
      nextCursor = Buffer.from(
        JSON.stringify({
          [sortBy]: lastUser[sortBy as keyof typeof lastUser],
          id: lastUser._id.toString(),
        })
      ).toString('base64url');
    }

    return {
      users: resultUsers.map((user: any) => ({
        id: user._id.toString(),
        username: user.username,
        email: user.email,
        displayName: user.displayName,
        avatar: user.avatar,
        status: user.status,
        isVerified: user.isVerified,
        stats: user.stats,
        subscription: user.subscription,
        createdAt: user.createdAt,
        lastSeenAt: user.lastSeenAt,
      })),
      pagination: {
        hasMore,
        nextCursor,
        total,
      },
    };
  }

  /**
   * Get user details
   */
  async getUserDetail(userId: string): Promise<UserDetail> {
    const User = mongoose.model('User');

    const user = await User.findById(userId).select('+email +phone').lean();

    if (!user) {
      throw AppError.notFound('User', ERROR_CODES.USER_NOT_FOUND);
    }

    return {
      id: (user as any)._id.toString(),
      username: (user as any).username,
      email: (user as any).email,
      phone: (user as any).phone,
      displayName: (user as any).displayName,
      avatar: (user as any).avatar,
      coverImage: (user as any).coverImage,
      bio: (user as any).bio,
      website: (user as any).website,
      status: (user as any).status,
      banReason: (user as any).banReason,
      suspendedUntil: (user as any).suspendedUntil,
      isVerified: (user as any).isVerified,
      isPrivate: (user as any).isPrivate,
      stats: (user as any).stats,
      subscription: (user as any).subscription,
      verification: (user as any).verification,
      modules: (user as any).modules,
      createdAt: (user as any).createdAt,
      updatedAt: (user as any).updatedAt,
      lastSeenAt: (user as any).lastSeenAt,
    };
  }

  // ==================== USER ACTIONS ====================

  /**
   * Ban user
   */
  async banUser(
    userId: string,
    adminId: string,
    reason: string,
    permanent = false,
    clientInfo?: { ip?: string; userAgent?: string }
  ): Promise<void> {
    const User = mongoose.model('User');

    const user = await User.findById(userId);

    if (!user) {
      throw AppError.notFound('User', ERROR_CODES.USER_NOT_FOUND);
    }

    if ((user as any).status === 'banned') {
      throw AppError.badRequest('User is already banned', ERROR_CODES.ALREADY_BANNED);
    }

    const before = { status: (user as any).status };

    // Update user status
    (user as any).status = 'banned';
    (user as any).banReason = reason;
    await user.save();

    // Log action
    await AdminLog.createLog({
      adminId,
      action: 'user_banned',
      target: { type: 'user', id: userId },
      details: {
        before,
        after: { status: 'banned' },
        reason,
      },
      ip: clientInfo?.ip,
      userAgent: clientInfo?.userAgent,
    });

    // Emit event
    emitter.emit('admin.userBanned', { userId, adminId, reason, permanent });
  }

  /**
   * Unban user
   */
  async unbanUser(
    userId: string,
    adminId: string,
    clientInfo?: { ip?: string; userAgent?: string }
  ): Promise<void> {
    const User = mongoose.model('User');

    const user = await User.findById(userId);

    if (!user) {
      throw AppError.notFound('User', ERROR_CODES.USER_NOT_FOUND);
    }

    if ((user as any).status !== 'banned') {
      throw AppError.badRequest('User is not banned', ERROR_CODES.NOT_BANNED);
    }

    const before = { status: (user as any).status, banReason: (user as any).banReason };

    // Update user status
    (user as any).status = 'active';
    (user as any).banReason = undefined;
    await user.save();

    // Log action
    await AdminLog.createLog({
      adminId,
      action: 'user_unbanned',
      target: { type: 'user', id: userId },
      details: {
        before,
        after: { status: 'active' },
      },
      ip: clientInfo?.ip,
      userAgent: clientInfo?.userAgent,
    });

    // Emit event
    emitter.emit('admin.userUnbanned', { userId, adminId });
  }

  /**
   * Suspend user temporarily
   */
  async suspendUser(
    userId: string,
    adminId: string,
    reason: string,
    durationHours: number,
    clientInfo?: { ip?: string; userAgent?: string }
  ): Promise<{ suspendedUntil: Date }> {
    const User = mongoose.model('User');

    const user = await User.findById(userId);

    if (!user) {
      throw AppError.notFound('User', ERROR_CODES.USER_NOT_FOUND);
    }

    if ((user as any).status === 'banned') {
      throw AppError.badRequest('Cannot suspend banned user', ERROR_CODES.USER_BANNED);
    }

    const before = { status: (user as any).status };
    const suspendedUntil = new Date(Date.now() + durationHours * 60 * 60 * 1000);

    // Update user status
    (user as any).status = 'suspended';
    (user as any).suspendedUntil = suspendedUntil;
    await user.save();

    // Log action
    await AdminLog.createLog({
      adminId,
      action: 'user_suspended',
      target: { type: 'user', id: userId },
      details: {
        before,
        after: { status: 'suspended', suspendedUntil },
        reason,
      },
      ip: clientInfo?.ip,
      userAgent: clientInfo?.userAgent,
    });

    // Emit event
    emitter.emit('admin.userSuspended', { userId, adminId, reason, suspendedUntil });

    return { suspendedUntil };
  }

  /**
   * Unsuspend user
   */
  async unsuspendUser(
    userId: string,
    adminId: string,
    clientInfo?: { ip?: string; userAgent?: string }
  ): Promise<void> {
    const User = mongoose.model('User');

    const user = await User.findById(userId);

    if (!user) {
      throw AppError.notFound('User', ERROR_CODES.USER_NOT_FOUND);
    }

    if ((user as any).status !== 'suspended') {
      throw AppError.badRequest('User is not suspended', ERROR_CODES.NOT_SUSPENDED);
    }

    const before = { status: (user as any).status, suspendedUntil: (user as any).suspendedUntil };

    // Update user status
    (user as any).status = 'active';
    (user as any).suspendedUntil = undefined;
    await user.save();

    // Log action
    await AdminLog.createLog({
      adminId,
      action: 'user_unsuspended',
      target: { type: 'user', id: userId },
      details: {
        before,
        after: { status: 'active' },
      },
      ip: clientInfo?.ip,
      userAgent: clientInfo?.userAgent,
    });

    // Emit event
    emitter.emit('admin.userUnsuspended', { userId, adminId });
  }

  /**
   * Verify user (blue badge)
   */
  async verifyUser(
    userId: string,
    adminId: string,
    verified: boolean,
    clientInfo?: { ip?: string; userAgent?: string }
  ): Promise<void> {
    const User = mongoose.model('User');

    const user = await User.findById(userId);

    if (!user) {
      throw AppError.notFound('User', ERROR_CODES.USER_NOT_FOUND);
    }

    const before = { isVerified: (user as any).isVerified };

    // Update verification status
    (user as any).isVerified = verified;
    (user as any).verification = (user as any).verification || {};
    (user as any).verification.identity = verified;
    await user.save();

    // Log action
    await AdminLog.createLog({
      adminId,
      action: verified ? 'user_verified' : 'user_unverified',
      target: { type: 'user', id: userId },
      details: {
        before,
        after: { isVerified: verified },
      },
      ip: clientInfo?.ip,
      userAgent: clientInfo?.userAgent,
    });

    // Emit event
    emitter.emit('admin.userVerificationChanged', { userId, adminId, verified });
  }

  // ==================== CONTENT MODERATION ====================

  /**
   * Delete post
   */
  async deletePost(
    postId: string,
    adminId: string,
    reason: string,
    clientInfo?: { ip?: string; userAgent?: string }
  ): Promise<void> {
    const Post = mongoose.models.Post;

    if (!Post) {
      throw AppError.notFound('Post model not found', ERROR_CODES.NOT_FOUND);
    }

    const post = await Post.findById(postId);

    if (!post) {
      throw AppError.notFound('Post', ERROR_CODES.POST_NOT_FOUND);
    }

    // Delete post
    await post.deleteOne();

    // Log action
    await AdminLog.createLog({
      adminId,
      action: 'post_deleted',
      target: { type: 'post', id: postId },
      details: {
        reason,
        before: { content: (post as any).content?.substring(0, 200) },
      },
      ip: clientInfo?.ip,
      userAgent: clientInfo?.userAgent,
    });

    // Emit event
    emitter.emit('admin.postDeleted', { postId, adminId, reason });
  }

  /**
   * Delete comment
   */
  async deleteComment(
    commentId: string,
    adminId: string,
    reason: string,
    clientInfo?: { ip?: string; userAgent?: string }
  ): Promise<void> {
    const Comment = mongoose.models.Comment;

    if (!Comment) {
      throw AppError.notFound('Comment model not found', ERROR_CODES.NOT_FOUND);
    }

    const comment = await Comment.findById(commentId);

    if (!comment) {
      throw AppError.notFound('Comment', ERROR_CODES.COMMENT_NOT_FOUND);
    }

    // Delete comment
    await comment.deleteOne();

    // Log action
    await AdminLog.createLog({
      adminId,
      action: 'comment_deleted',
      target: { type: 'comment', id: commentId },
      details: {
        reason,
        before: { content: (comment as any).content?.substring(0, 200) },
      },
      ip: clientInfo?.ip,
      userAgent: clientInfo?.userAgent,
    });

    // Emit event
    emitter.emit('admin.commentDeleted', { commentId, adminId, reason });
  }

  // ==================== ADMIN LOGS ====================

  /**
   * Get admin action logs
   */
  async getLogs(query: {
    adminId?: string;
    action?: AdminLogAction;
    targetType?: string;
    startDate?: Date;
    endDate?: Date;
    cursor?: string;
    limit?: number;
  }): Promise<{
    logs: Array<{
      id: string;
      adminId: string;
      adminName?: string;
      action: string;
      target: { type: string; id?: string };
      details: Record<string, unknown>;
      ip?: string;
      createdAt: Date;
    }>;
    pagination: { hasMore: boolean; nextCursor: string | null };
  }> {
    const { limit = 50, cursor } = query;

    const filter: Record<string, unknown> = {};

    if (query.adminId) {
      filter.adminId = new Types.ObjectId(query.adminId);
    }

    if (query.action) {
      filter.action = query.action;
    }

    if (query.targetType) {
      filter['target.type'] = query.targetType;
    }

    if (query.startDate || query.endDate) {
      filter.createdAt = {};
      if (query.startDate) (filter.createdAt as any).$gte = query.startDate;
      if (query.endDate) (filter.createdAt as any).$lte = query.endDate;
    }

    if (cursor) {
      try {
        const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
        filter.createdAt = { ...((filter.createdAt as any) || {}), $lt: new Date(decoded.createdAt) };
      } catch {
        // Invalid cursor
      }
    }

    const logs = await AdminLog.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit + 1)
      .populate('adminId', 'name email')
      .lean();

    const hasMore = logs.length > limit;
    const resultLogs = hasMore ? logs.slice(0, limit) : logs;

    let nextCursor: string | null = null;
    if (hasMore && resultLogs.length > 0) {
      const lastLog = resultLogs[resultLogs.length - 1];
      nextCursor = Buffer.from(
        JSON.stringify({ createdAt: lastLog.createdAt.toISOString() })
      ).toString('base64url');
    }

    return {
      logs: resultLogs.map((log: any) => ({
        id: log._id.toString(),
        adminId: log.adminId?._id?.toString() || log.adminId?.toString(),
        adminName: log.adminId?.name,
        action: log.action,
        target: log.target,
        details: log.details,
        ip: log.ip,
        createdAt: log.createdAt,
      })),
      pagination: { hasMore, nextCursor },
    };
  }
}

// ==================== SINGLETON ====================

export const moderationService = new ModerationService();
