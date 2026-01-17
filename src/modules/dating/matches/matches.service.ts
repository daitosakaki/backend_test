// backend/src/modules/dating/matches/matches.service.ts

/**
 * Matches Service
 * Match management and operations
 */

import { Types } from 'mongoose';
import { Match, MatchDocument } from './matches.model.js';
import { DatingProfile } from '../profiles/dating-profiles.model.js';
import { profilesService } from '../profiles/profiles.service.js';
import { AppError } from '../../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../../shared/errors/error-codes.js';
import { emitter } from '../../../shared/events/emitter.js';
import { MatchResponse } from '../dating.types.js';

// ==================== TYPES ====================

interface PaginatedMatchesResult {
  matches: MatchResponse[];
  pagination: {
    hasMore: boolean;
    nextCursor: string | null;
  };
}

// ==================== SERVICE ====================

export class MatchesService {
  // ==================== GET MATCHES ====================

  /**
   * Get user's matches
   */
  async getMatches(
    userId: string,
    options: { cursor?: string; limit?: number } = {}
  ): Promise<PaginatedMatchesResult> {
    const { cursor, limit = 20 } = options;

    const matches = await Match.findUserMatches(userId, {
      status: 'active',
      limit,
      cursor,
    });

    const hasMore = matches.length > limit;
    const resultMatches = hasMore ? matches.slice(0, limit) : matches;

    let nextCursor: string | null = null;
    if (hasMore && resultMatches.length > 0) {
      const lastItem = resultMatches[resultMatches.length - 1];
      nextCursor = Buffer.from(
        JSON.stringify({ matchedAt: lastItem.matchedAt.toISOString() })
      ).toString('base64url');
    }

    // Format matches with user info
    const formattedMatches = await Promise.all(
      resultMatches.map(match => this.formatMatchResponse(match, userId))
    );

    return {
      matches: formattedMatches,
      pagination: {
        hasMore,
        nextCursor,
      },
    };
  }

  /**
   * Get single match by ID
   */
  async getMatch(userId: string, matchId: string): Promise<MatchResponse> {
    const match = await Match.findById(matchId);

    if (!match) {
      throw AppError.notFound('Match', ERROR_CODES.NOT_FOUND);
    }

    // Verify user is part of match
    const userObjectId = new Types.ObjectId(userId);
    const isParticipant = match.users.some(u => u.equals(userObjectId));

    if (!isParticipant) {
      throw AppError.forbidden('Not authorized to view this match', ERROR_CODES.FORBIDDEN);
    }

    return this.formatMatchResponse(match, userId);
  }

  // ==================== UNMATCH ====================

  /**
   * Unmatch with another user
   */
  async unmatch(userId: string, matchId: string): Promise<void> {
    const match = await Match.findById(matchId);

    if (!match) {
      throw AppError.notFound('Match', ERROR_CODES.NOT_FOUND);
    }

    // Verify user is part of match
    const userObjectId = new Types.ObjectId(userId);
    const isParticipant = match.users.some(u => u.equals(userObjectId));

    if (!isParticipant) {
      throw AppError.forbidden('Not authorized to unmatch', ERROR_CODES.FORBIDDEN);
    }

    if (match.status === 'unmatched') {
      throw AppError.badRequest('Already unmatched', ERROR_CODES.ALREADY_UNMATCHED);
    }

    // Get other user
    const otherUserId = match.getOtherUserId(userId);

    // Unmatch
    await match.unmatch(userId);

    // Decrement match stats
    await profilesService.incrementStat(userId, 'matchesCount', -1);
    await profilesService.incrementStat(otherUserId.toString(), 'matchesCount', -1);

    // Emit unmatch event
    emitter.emit('dating.unmatched', {
      matchId: match._id.toString(),
      unmatchedBy: userId,
      otherUserId: otherUserId.toString(),
    });
  }

  // ==================== CHECK MATCH ====================

  /**
   * Check if two users are matched
   */
  async isMatched(userId1: string, userId2: string): Promise<boolean> {
    return Match.isMatched(userId1, userId2);
  }

  /**
   * Get match between two users if exists
   */
  async getMatchBetweenUsers(
    userId1: string,
    userId2: string
  ): Promise<MatchDocument | null> {
    return Match.findMatch(userId1, userId2);
  }

  // ==================== STATS ====================

  /**
   * Get total match count for user
   */
  async getMatchCount(userId: string): Promise<number> {
    return Match.getMatchCount(userId);
  }

  // ==================== CONVERSATION ====================

  /**
   * Link conversation to match
   */
  async linkConversation(
    matchId: string,
    conversationId: string
  ): Promise<void> {
    const match = await Match.findById(matchId);

    if (!match) {
      throw AppError.notFound('Match', ERROR_CODES.NOT_FOUND);
    }

    match.conversationId = new Types.ObjectId(conversationId);
    await match.save();
  }

  /**
   * Get conversation ID for match
   */
  async getConversationId(
    userId: string,
    matchId: string
  ): Promise<string | null> {
    const match = await Match.findById(matchId);

    if (!match) {
      throw AppError.notFound('Match', ERROR_CODES.NOT_FOUND);
    }

    // Verify user is part of match
    const userObjectId = new Types.ObjectId(userId);
    const isParticipant = match.users.some(u => u.equals(userObjectId));

    if (!isParticipant) {
      throw AppError.forbidden('Not authorized', ERROR_CODES.FORBIDDEN);
    }

    return match.conversationId?.toString() || null;
  }

  // ==================== HELPERS ====================

  /**
   * Format match for response
   */
  private async formatMatchResponse(
    match: MatchDocument,
    currentUserId: string
  ): Promise<MatchResponse> {
    const otherUserId = match.getOtherUserId(currentUserId);

    // Get other user's info
    const userInfo = await this.getMatchUserInfo(otherUserId.toString());

    return {
      id: match._id.toString(),
      user: {
        id: otherUserId.toString(),
        displayName: userInfo.displayName,
        avatar: userInfo.avatar,
        age: userInfo.age,
      },
      conversationId: match.conversationId?.toString(),
      matchedAt: match.matchedAt.toISOString(),
    };
  }

  /**
   * Get user info for match (placeholder)
   */
  private async getMatchUserInfo(userId: string): Promise<{
    displayName: string;
    avatar?: string;
    age: number;
  }> {
    // In real implementation, fetch from User model and DatingProfile
    const profile = await DatingProfile.findByUserId(userId);
    
    return {
      displayName: 'User',
      avatar: profile?.photos?.[0]?.url,
      age: 25,
    };
  }
}

// ==================== SINGLETON ====================

export const matchesService = new MatchesService();
