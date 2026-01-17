// backend/src/modules/users/users.service.ts

/**
 * Users Service
 * Business logic for user management operations
 */

import { FastifyInstance } from 'fastify';
import { User, UserDocument } from './users.model.js';
import { UserSettings } from './user-settings.model.js';
import { UserKey } from './user-keys.model.js';
import { Follow } from './follows.model.js';
import { Block, Mute } from './blocks.model.js';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import { emitter } from '../../shared/events/emitter.js';
import {
  UserProfile,
  PublicUserProfile,
  UserSettings as IUserSettings,
  UpdateProfileBody,
  UpdateSettingsBody,
  FollowResult,
  FollowerInfo,
  BlockedUserInfo,
  UserPublicKey,
  UserSearchResult,
  PaginatedResult,
} from './users.types.js';

// ==================== CONSTANTS ====================

const CACHE_TTL = {
  USER: 300, // 5 minutes
  SETTINGS: 300,
  FOLLOWING_IDS: 300,
};

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

// ==================== SERVICE CLASS ====================

export class UsersService {
  constructor(private fastify: FastifyInstance) {}

  // ==================== PROFILE OPERATIONS ====================

  /**
   * Get current user's full profile
   */
  async getProfile(userId: string): Promise<UserProfile> {
    // Try cache first
    const cacheKey = `user:${userId}`;
    const cached = await this.fastify.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    const user = await User.findById(userId);
    if (!user) {
      throw AppError.notFound('User not found', ERROR_CODES.USER_NOT_FOUND);
    }

    const profile = this.formatUserProfile(user);

    // Cache
    await this.fastify.redis.setex(cacheKey, CACHE_TTL.USER, JSON.stringify(profile));

    return profile;
  }

  /**
   * Get public profile of another user
   */
  async getPublicProfile(targetId: string, viewerId: string): Promise<PublicUserProfile> {
    const user = await User.findById(targetId);
    if (!user) {
      throw AppError.notFound('User not found', ERROR_CODES.USER_NOT_FOUND);
    }

    // Check if blocked
    const blockStatus = await (Block as any).getBlockStatus(viewerId, targetId);
    if (blockStatus.blockedMe) {
      throw AppError.notFound('User not found', ERROR_CODES.USER_NOT_FOUND);
    }

    // Get follow status
    const [followStatus, mutualStatus] = await Promise.all([
      (Follow as any).getFollowStatus(viewerId, targetId),
      (Follow as any).getMutualStatus(viewerId, targetId),
    ]);

    return {
      ...this.formatPublicProfile(user),
      isFollowing: mutualStatus.isFollowing,
      isFollowedBy: mutualStatus.isFollowedBy,
      isBlocked: blockStatus.blockedByMe,
      followStatus,
    };
  }

  /**
   * Get user by username
   */
  async getByUsername(username: string, viewerId?: string): Promise<PublicUserProfile> {
    const user = await User.findByUsername(username);
    if (!user) {
      throw AppError.notFound('User not found', ERROR_CODES.USER_NOT_FOUND);
    }

    if (viewerId) {
      return this.getPublicProfile(user.id, viewerId);
    }

    return this.formatPublicProfile(user);
  }

  /**
   * Update user profile
   */
  async updateProfile(userId: string, data: UpdateProfileBody): Promise<UserProfile> {
    const user = await User.findByIdAndUpdate(
      userId,
      { $set: data },
      { new: true, runValidators: true }
    );

    if (!user) {
      throw AppError.notFound('User not found', ERROR_CODES.USER_NOT_FOUND);
    }

    // Invalidate cache
    await this.fastify.redis.del(`user:${userId}`);

    // Emit event
    emitter.emit('user.updated', { userId, fields: Object.keys(data) });

    return this.formatUserProfile(user);
  }

  // ==================== SETTINGS OPERATIONS ====================

  /**
   * Get user settings
   */
  async getSettings(userId: string): Promise<IUserSettings> {
    const cacheKey = `user:${userId}:settings`;
    const cached = await this.fastify.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    let settings = await UserSettings.findOne({ userId });
    if (!settings) {
      settings = await UserSettings.create({ userId });
    }

    const formatted = this.formatSettings(settings);

    await this.fastify.redis.setex(cacheKey, CACHE_TTL.SETTINGS, JSON.stringify(formatted));

    return formatted;
  }

  /**
   * Update user settings
   */
  async updateSettings(userId: string, data: UpdateSettingsBody): Promise<IUserSettings> {
    const updateData: Record<string, any> = {};

    // Flatten nested updates
    if (data.privacy) {
      Object.entries(data.privacy).forEach(([key, value]) => {
        updateData[`privacy.${key}`] = value;
      });
    }
    if (data.content) {
      Object.entries(data.content).forEach(([key, value]) => {
        updateData[`content.${key}`] = value;
      });
    }
    if (data.display) {
      Object.entries(data.display).forEach(([key, value]) => {
        updateData[`display.${key}`] = value;
      });
    }
    if (data.notifications) {
      Object.entries(data.notifications).forEach(([key, value]) => {
        updateData[`notifications.${key}`] = value;
      });
    }

    const settings = await UserSettings.findOneAndUpdate(
      { userId },
      { $set: updateData },
      { new: true, upsert: true }
    );

    // Invalidate cache
    await this.fastify.redis.del(`user:${userId}:settings`);

    // Emit event
    emitter.emit('user.settingsUpdated', { userId });

    return this.formatSettings(settings!);
  }

  // ==================== FOLLOW OPERATIONS ====================

  /**
   * Follow a user
   */
  async followUser(followerId: string, followingId: string): Promise<FollowResult> {
    if (followerId === followingId) {
      throw AppError.badRequest('Cannot follow yourself', ERROR_CODES.CANNOT_FOLLOW_SELF);
    }

    const targetUser = await User.findById(followingId);
    if (!targetUser) {
      throw AppError.notFound('User not found', ERROR_CODES.USER_NOT_FOUND);
    }

    // Check if blocked
    const hasBlock = await (Block as any).hasBlockRelationship(followerId, followingId);
    if (hasBlock) {
      throw AppError.forbidden('Cannot follow this user', ERROR_CODES.BLOCKED_USER);
    }

    // Check if already following
    const existingFollow = await Follow.findOne({ followerId, followingId });
    if (existingFollow) {
      if (existingFollow.status === 'active') {
        throw AppError.conflict('Already following this user', ERROR_CODES.ALREADY_FOLLOWING);
      }
      // Pending request exists
      return { status: 'pending' };
    }

    // Create follow
    const isPending = targetUser.isPrivate;
    await (Follow as any).createFollow(followerId, followingId, isPending);

    // Update stats if not pending
    if (!isPending) {
      await Promise.all([
        User.updateOne({ _id: followerId }, { $inc: { 'stats.followingCount': 1 } }),
        User.updateOne({ _id: followingId }, { $inc: { 'stats.followersCount': 1 } }),
      ]);

      // Invalidate cache
      await this.invalidateFollowCache(followerId, followingId);
    }

    // Emit event
    emitter.emit('user.followed', {
      followerId,
      followingId,
      status: isPending ? 'pending' : 'active',
    });

    return { status: isPending ? 'pending' : 'following' };
  }

  /**
   * Unfollow a user
   */
  async unfollowUser(followerId: string, followingId: string): Promise<void> {
    const follow = await Follow.findOne({ followerId, followingId });
    if (!follow) {
      return; // Not following, just return
    }

    const wasActive = follow.status === 'active';
    await (Follow as any).removeFollow(followerId, followingId);

    // Update stats if was active
    if (wasActive) {
      await Promise.all([
        User.updateOne({ _id: followerId }, { $inc: { 'stats.followingCount': -1 } }),
        User.updateOne({ _id: followingId }, { $inc: { 'stats.followersCount': -1 } }),
      ]);

      await this.invalidateFollowCache(followerId, followingId);
    }

    // Emit event
    emitter.emit('user.unfollowed', { followerId, followingId });
  }

  /**
   * Accept follow request
   */
  async acceptFollowRequest(userId: string, followerId: string): Promise<void> {
    const result = await (Follow as any).acceptFollow(followerId, userId);
    if (result.modifiedCount === 0) {
      throw AppError.notFound('Follow request not found', ERROR_CODES.FOLLOW_REQUEST_NOT_FOUND);
    }

    // Update stats
    await Promise.all([
      User.updateOne({ _id: followerId }, { $inc: { 'stats.followingCount': 1 } }),
      User.updateOne({ _id: userId }, { $inc: { 'stats.followersCount': 1 } }),
    ]);

    await this.invalidateFollowCache(followerId, userId);

    // Emit event
    emitter.emit('user.followAccepted', { followerId, followingId: userId });
  }

  /**
   * Reject follow request
   */
  async rejectFollowRequest(userId: string, followerId: string): Promise<void> {
    await (Follow as any).removeFollow(followerId, userId);
  }

  /**
   * Get followers list
   */
  async getFollowers(
    userId: string,
    viewerId: string,
    options: { limit?: number; cursor?: string } = {}
  ): Promise<PaginatedResult<FollowerInfo>> {
    const { limit = DEFAULT_PAGE_SIZE, cursor } = options;
    const actualLimit = Math.min(limit, MAX_PAGE_SIZE);

    // Check permissions
    const settings = await UserSettings.findOne({ userId });
    if (settings?.privacy.whoCanSeeFollowers === 'none') {
      if (userId !== viewerId) {
        throw AppError.forbidden('Cannot view followers', ERROR_CODES.PRIVACY_RESTRICTED);
      }
    }
    if (settings?.privacy.whoCanSeeFollowers === 'followers') {
      const isFollowing = await (Follow as any).isFollowing(viewerId, userId);
      if (!isFollowing && userId !== viewerId) {
        throw AppError.forbidden('Cannot view followers', ERROR_CODES.PRIVACY_RESTRICTED);
      }
    }

    const followers = await (Follow as any).getFollowers(userId, { limit: actualLimit, cursor });
    const hasMore = followers.length > actualLimit;
    const data = hasMore ? followers.slice(0, actualLimit) : followers;

    // Get follow status for each follower
    const formattedData = await Promise.all(
      data.map(async (f: any) => {
        const mutualStatus = await (Follow as any).getMutualStatus(viewerId, f.followerId._id.toString());
        return {
          id: f.followerId._id.toString(),
          username: f.followerId.username,
          displayName: f.followerId.displayName,
          avatar: f.followerId.avatar,
          isVerified: f.followerId.isVerified,
          isFollowing: mutualStatus.isFollowing,
          isFollowedBy: mutualStatus.isFollowedBy,
        };
      })
    );

    const lastItem = data[data.length - 1];
    const nextCursor = hasMore && lastItem
      ? Buffer.from(JSON.stringify({ createdAt: lastItem.createdAt })).toString('base64url')
      : null;

    return {
      data: formattedData,
      pagination: { hasMore, nextCursor },
    };
  }

  /**
   * Get following list
   */
  async getFollowing(
    userId: string,
    viewerId: string,
    options: { limit?: number; cursor?: string } = {}
  ): Promise<PaginatedResult<FollowerInfo>> {
    const { limit = DEFAULT_PAGE_SIZE, cursor } = options;
    const actualLimit = Math.min(limit, MAX_PAGE_SIZE);

    const following = await (Follow as any).getFollowing(userId, { limit: actualLimit, cursor });
    const hasMore = following.length > actualLimit;
    const data = hasMore ? following.slice(0, actualLimit) : following;

    const formattedData = await Promise.all(
      data.map(async (f: any) => {
        const mutualStatus = await (Follow as any).getMutualStatus(viewerId, f.followingId._id.toString());
        return {
          id: f.followingId._id.toString(),
          username: f.followingId.username,
          displayName: f.followingId.displayName,
          avatar: f.followingId.avatar,
          isVerified: f.followingId.isVerified,
          isFollowing: mutualStatus.isFollowing,
          isFollowedBy: mutualStatus.isFollowedBy,
        };
      })
    );

    const lastItem = data[data.length - 1];
    const nextCursor = hasMore && lastItem
      ? Buffer.from(JSON.stringify({ createdAt: lastItem.createdAt })).toString('base64url')
      : null;

    return {
      data: formattedData,
      pagination: { hasMore, nextCursor },
    };
  }

  // ==================== BLOCK OPERATIONS ====================

  /**
   * Block a user
   */
  async blockUser(blockerId: string, blockedId: string): Promise<void> {
    if (blockerId === blockedId) {
      throw AppError.badRequest('Cannot block yourself', ERROR_CODES.CANNOT_BLOCK_SELF);
    }

    const targetUser = await User.findById(blockedId);
    if (!targetUser) {
      throw AppError.notFound('User not found', ERROR_CODES.USER_NOT_FOUND);
    }

    await (Block as any).createBlock(blockerId, blockedId);

    // Emit event
    emitter.emit('user.blocked', { blockerId, blockedId });
  }

  /**
   * Unblock a user
   */
  async unblockUser(blockerId: string, blockedId: string): Promise<void> {
    await (Block as any).removeBlock(blockerId, blockedId);

    // Emit event
    emitter.emit('user.unblocked', { blockerId, unblockedId: blockedId });
  }

  /**
   * Get blocked users list
   */
  async getBlockedUsers(userId: string): Promise<BlockedUserInfo[]> {
    const blocks = await (Block as any).getBlockedUsers(userId);

    return blocks.map((b: any) => ({
      id: b.blockedId._id.toString(),
      username: b.blockedId.username,
      displayName: b.blockedId.displayName,
      avatar: b.blockedId.avatar,
      blockedAt: b.createdAt,
    }));
  }

  // ==================== PUBLIC KEYS (E2EE) ====================

  /**
   * Upload/Update public key
   */
  async uploadPublicKey(
    userId: string,
    publicKey: string,
    deviceId: string,
    deviceName?: string,
    platform?: 'ios' | 'android' | 'web'
  ): Promise<UserPublicKey> {
    const key = await (UserKey as any).upsertKey(userId, deviceId, publicKey, deviceName, platform);

    return {
      id: key.id,
      publicKey: key.publicKey,
      deviceId: key.deviceId,
      deviceName: key.deviceName,
      platform: key.platform,
      isActive: key.isActive,
      lastUsedAt: key.lastUsedAt,
      createdAt: key.createdAt,
    };
  }

  /**
   * Get user's public keys
   */
  async getPublicKeys(userId: string): Promise<UserPublicKey[]> {
    const keys = await (UserKey as any).findByUserId(userId, true);

    return keys.map((k: any) => ({
      id: k.id,
      publicKey: k.publicKey,
      deviceId: k.deviceId,
      deviceName: k.deviceName,
      platform: k.platform,
      isActive: k.isActive,
      lastUsedAt: k.lastUsedAt,
      createdAt: k.createdAt,
    }));
  }

  /**
   * Deactivate a device's public key
   */
  async deactivatePublicKey(userId: string, deviceId: string): Promise<void> {
    await (UserKey as any).deactivateDevice(userId, deviceId);
  }

  // ==================== SEARCH ====================

  /**
   * Search users
   */
  async searchUsers(
    query: string,
    viewerId: string,
    limit = DEFAULT_PAGE_SIZE
  ): Promise<UserSearchResult[]> {
    const actualLimit = Math.min(limit, MAX_PAGE_SIZE);

    // Get blocked user IDs to exclude
    const blockedIds = await (Block as any).getAllBlockedIds(viewerId);

    const users = await User.find({
      $text: { $search: query },
      status: 'active',
      _id: { $nin: blockedIds },
    })
      .sort({ score: { $meta: 'textScore' } })
      .limit(actualLimit)
      .select('username displayName avatar isVerified');

    // Get follow status for each result
    const results = await Promise.all(
      users.map(async (u) => {
        const isFollowing = await (Follow as any).isFollowing(viewerId, u.id);
        return {
          id: u.id,
          username: u.username,
          displayName: u.displayName,
          avatar: u.avatar,
          isVerified: u.isVerified,
          isFollowing,
        };
      })
    );

    return results;
  }

  // ==================== HELPER METHODS ====================

  private formatUserProfile(user: UserDocument): UserProfile {
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      phone: user.phone,
      avatar: user.avatar,
      coverImage: user.coverImage,
      bio: user.bio,
      website: user.website,
      isPrivate: user.isPrivate,
      isVerified: user.isVerified,
      stats: user.stats,
      subscription: user.subscription,
      verification: user.verification,
      modules: user.modules,
      createdAt: user.createdAt,
    };
  }

  private formatPublicProfile(user: UserDocument): PublicUserProfile {
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      avatar: user.avatar,
      coverImage: user.coverImage,
      bio: user.bio,
      website: user.website,
      isPrivate: user.isPrivate,
      isVerified: user.isVerified,
      stats: user.stats,
      createdAt: user.createdAt,
    };
  }

  private formatSettings(settings: any): IUserSettings {
    return {
      privacy: {
        whoCanDM: settings.privacy?.whoCanDM || 'everyone',
        whoCanTag: settings.privacy?.whoCanTag || 'everyone',
        whoCanSeeFollowers: settings.privacy?.whoCanSeeFollowers || 'everyone',
        hideFromSearch: settings.privacy?.hideFromSearch || false,
        hideFromContacts: settings.privacy?.hideFromContacts || false,
        twoFactorEnabled: settings.privacy?.twoFactorEnabled || false,
      },
      content: {
        sensitiveContentFilter: settings.content?.sensitiveContentFilter ?? true,
        mutedWords: settings.content?.mutedWords || [],
        contentLanguages: settings.content?.contentLanguages || [],
        autoPlayVideos: settings.content?.autoPlayVideos || 'wifi',
      },
      display: {
        theme: settings.display?.theme || 'system',
        language: settings.display?.language || 'tr',
        dataSaver: settings.display?.dataSaver || false,
        reduceMotion: settings.display?.reduceMotion || false,
        hapticFeedback: settings.display?.hapticFeedback ?? true,
      },
      notifications: {
        push: true,
        email: true,
        sms: false,
        likes: true,
        comments: true,
        mentions: true,
        follows: true,
        messages: true,
      },
      location: settings.location,
    };
  }

  private async invalidateFollowCache(followerId: string, followingId: string): Promise<void> {
    await Promise.all([
      this.fastify.redis.del(`user:${followerId}`),
      this.fastify.redis.del(`user:${followingId}`),
      this.fastify.redis.del(`following:${followerId}`),
    ]);
  }
}
