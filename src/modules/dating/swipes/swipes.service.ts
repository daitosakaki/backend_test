// backend/src/modules/dating/swipes/swipes.service.ts

/**
 * Swipes Service
 * Handle like, pass, and superlike actions
 */

import { Types } from 'mongoose';
import { Swipe, SwipeDocument } from './swipes.model.js';
import { Match } from '../matches/matches.model.js';
import { DatingProfile } from '../profiles/dating-profiles.model.js';
import { profilesService } from '../profiles/profiles.service.js';
import { AppError } from '../../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../../shared/errors/error-codes.js';
import { emitter } from '../../../shared/events/emitter.js';
import {
  SwipeAction,
  SwipeResponse,
  LikeReceivedResponse,
  DailyLimits,
  FREE_DAILY_LIMITS,
  PREMIUM_DAILY_LIMITS,
} from '../dating.types.js';

// ==================== TYPES ====================

interface SwipeResult {
  match: boolean;
  matchId?: string;
  conversationId?: string;
}

// ==================== SERVICE ====================

export class SwipesService {
  // ==================== SWIPE ====================

  /**
   * Process a swipe action
   */
  async swipe(
    userId: string,
    targetId: string,
    action: SwipeAction,
    isPremium = false
  ): Promise<SwipeResponse> {
    // Validate not swiping on self
    if (userId === targetId) {
      throw AppError.badRequest('Cannot swipe on yourself', ERROR_CODES.INVALID_ACTION);
    }

    // Check if already swiped
    const existingSwipe = await Swipe.findSwipe(userId, targetId);
    if (existingSwipe) {
      throw AppError.conflict('Already swiped on this user', ERROR_CODES.ALREADY_SWIPED);
    }

    // Check daily limits
    await this.checkDailyLimits(userId, action, isPremium);

    // Verify target has active dating profile
    const targetProfile = await DatingProfile.findByUserId(targetId);
    if (!targetProfile || !targetProfile.isActive) {
      throw AppError.notFound('Target profile not found', ERROR_CODES.NOT_FOUND);
    }

    // Create swipe
    const swipe = await Swipe.create({
      swiperId: new Types.ObjectId(userId),
      targetId: new Types.ObjectId(targetId),
      action,
    });

    // Update stats
    await profilesService.incrementStat(userId, 'likesSent');
    
    if (action === 'like' || action === 'superlike') {
      await profilesService.incrementStat(targetId, 'likesReceived');
      
      if (action === 'superlike') {
        await profilesService.incrementStat(targetId, 'superLikesReceived');
      }
    }

    // Check for match
    let result: SwipeResponse = { match: false };

    if (action === 'like' || action === 'superlike') {
      const isMutualLike = await Swipe.checkMutualLike(userId, targetId);

      if (isMutualLike) {
        // Create match
        const match = await Match.createMatch(userId, targetId);
        
        // Update match stats
        await profilesService.incrementStat(userId, 'matchesCount');
        await profilesService.incrementStat(targetId, 'matchesCount');

        result = {
          match: true,
          matchId: match._id.toString(),
          conversationId: match.conversationId?.toString(),
        };

        // Emit match event
        emitter.emit('dating.matched', {
          matchId: match._id.toString(),
          userId1: userId,
          userId2: targetId,
          users: [userId, targetId],
        });
      } else {
        // Emit like event (for notifications)
        emitter.emit('dating.liked', {
          swiperId: userId,
          targetId,
          action,
        });
      }
    }

    return result;
  }

  // ==================== REWIND ====================

  /**
   * Undo last swipe (premium feature)
   */
  async rewind(userId: string, isPremium = false): Promise<{ targetId: string }> {
    if (!isPremium) {
      throw AppError.forbidden('Rewind is a premium feature', ERROR_CODES.PREMIUM_REQUIRED);
    }

    // Get last swipe
    const lastSwipe = await Swipe.findOne({
      swiperId: new Types.ObjectId(userId),
    })
      .sort({ createdAt: -1 })
      .exec();

    if (!lastSwipe) {
      throw AppError.notFound('No swipe to rewind', ERROR_CODES.NOT_FOUND);
    }

    // Check if swipe is recent (within 5 minutes)
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    if (lastSwipe.createdAt < fiveMinutesAgo) {
      throw AppError.badRequest('Swipe too old to rewind', ERROR_CODES.REWIND_EXPIRED);
    }

    const targetId = lastSwipe.targetId.toString();

    // If there was a match, remove it
    const match = await Match.findByUsers(userId, targetId);
    if (match && match.status === 'active') {
      await match.unmatch(userId);
      
      // Decrement match stats
      await profilesService.incrementStat(userId, 'matchesCount', -1);
      await profilesService.incrementStat(targetId, 'matchesCount', -1);
    }

    // Delete the swipe
    await lastSwipe.deleteOne();

    // Decrement stats
    await profilesService.incrementStat(userId, 'likesSent', -1);
    
    if (lastSwipe.action === 'like' || lastSwipe.action === 'superlike') {
      await profilesService.incrementStat(targetId, 'likesReceived', -1);
      
      if (lastSwipe.action === 'superlike') {
        await profilesService.incrementStat(targetId, 'superLikesReceived', -1);
      }
    }

    return { targetId };
  }

  // ==================== LIKES RECEIVED ====================

  /**
   * Get users who liked the current user (premium feature)
   */
  async getLikesReceived(
    userId: string,
    isPremium = false,
    options: { cursor?: string; limit?: number } = {}
  ): Promise<{
    likes: LikeReceivedResponse[];
    pagination: { hasMore: boolean; nextCursor: string | null };
  }> {
    if (!isPremium) {
      throw AppError.forbidden('See who liked is a premium feature', ERROR_CODES.PREMIUM_REQUIRED);
    }

    const { cursor, limit = 20 } = options;

    // Get matched user IDs to exclude
    const matchedUserIds = await Match.getMatchedUserIds(userId);

    // Get likes
    const likes = await Swipe.getUsersWhoLiked(userId, {
      includeSuperlikes: true,
      excludeMatched: true,
      matchedUserIds,
      limit,
      cursor,
    });

    const hasMore = likes.length > limit;
    const resultLikes = hasMore ? likes.slice(0, limit) : likes;

    let nextCursor: string | null = null;
    if (hasMore && resultLikes.length > 0) {
      const lastItem = resultLikes[resultLikes.length - 1];
      nextCursor = Buffer.from(
        JSON.stringify({ createdAt: lastItem.createdAt.toISOString() })
      ).toString('base64url');
    }

    // Format response
    const formattedLikes = await Promise.all(
      resultLikes.map(like => this.formatLikeReceived(like))
    );

    return {
      likes: formattedLikes,
      pagination: {
        hasMore,
        nextCursor,
      },
    };
  }

  // ==================== DAILY LIMITS ====================

  /**
   * Check if user has exceeded daily limits
   */
  private async checkDailyLimits(
    userId: string,
    action: SwipeAction,
    isPremium: boolean
  ): Promise<void> {
    const limits = isPremium ? PREMIUM_DAILY_LIMITS : FREE_DAILY_LIMITS;

    if (action === 'like') {
      const likeCount = await Swipe.getDailySwipeCount(userId, 'like');
      const superlikeCount = await Swipe.getDailySwipeCount(userId, 'superlike');
      const totalLikes = likeCount + superlikeCount;

      if (totalLikes >= limits.likes) {
        throw AppError.forbidden(
          `Daily like limit reached (${limits.likes})`,
          ERROR_CODES.DAILY_LIMIT_REACHED
        );
      }
    }

    if (action === 'superlike') {
      const superlikeCount = await Swipe.getDailySwipeCount(userId, 'superlike');

      if (superlikeCount >= limits.superLikes) {
        throw AppError.forbidden(
          `Daily super like limit reached (${limits.superLikes})`,
          ERROR_CODES.DAILY_LIMIT_REACHED
        );
      }
    }
  }

  /**
   * Get remaining daily limits for user
   */
  async getRemainingLimits(userId: string, isPremium: boolean): Promise<DailyLimits> {
    const limits = isPremium ? PREMIUM_DAILY_LIMITS : FREE_DAILY_LIMITS;

    const likeCount = await Swipe.getDailySwipeCount(userId, 'like');
    const superlikeCount = await Swipe.getDailySwipeCount(userId, 'superlike');

    return {
      likes: Math.max(0, limits.likes - (likeCount + superlikeCount)),
      superLikes: Math.max(0, limits.superLikes - superlikeCount),
      rewinds: limits.rewinds,
    };
  }

  // ==================== HELPERS ====================

  /**
   * Format like received for response
   */
  private async formatLikeReceived(swipe: SwipeDocument): Promise<LikeReceivedResponse> {
    // In real implementation, fetch user info from User model
    const userInfo = await this.getSwipeUserInfo(swipe.swiperId.toString());

    return {
      id: swipe._id.toString(),
      user: {
        id: swipe.swiperId.toString(),
        displayName: userInfo.displayName,
        avatar: userInfo.avatar,
        age: userInfo.age,
      },
      isSuperLike: swipe.action === 'superlike',
      createdAt: swipe.createdAt.toISOString(),
    };
  }

  /**
   * Get user info for swipe (placeholder)
   */
  private async getSwipeUserInfo(userId: string): Promise<{
    displayName: string;
    avatar?: string;
    age: number;
  }> {
    // In real implementation, fetch from User model and DatingProfile
    return {
      displayName: 'User',
      avatar: undefined,
      age: 25,
    };
  }
}

// ==================== SINGLETON ====================

export const swipesService = new SwipesService();
