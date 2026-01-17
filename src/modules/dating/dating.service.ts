// backend/src/modules/dating/dating.service.ts

/**
 * Dating Service
 * Main orchestration service for dating module
 */

import { profilesService, ProfilesService } from './profiles/profiles.service.js';
import { discoverService, DiscoverService } from './discover/discover.service.js';
import { swipesService, SwipesService } from './swipes/swipes.service.js';
import { matchesService, MatchesService } from './matches/matches.service.js';
import { DatingProfile } from './profiles/dating-profiles.model.js';
import { Swipe } from './swipes/swipes.model.js';
import { Match } from './matches/matches.model.js';
import { emitter } from '../../shared/events/emitter.js';
import {
  CreateDatingProfileDto,
  UpdateDatingProfileDto,
  SwipeAction,
  DatingProfileResponse,
  DiscoverProfileResponse,
  SwipeResponse,
  MatchResponse,
  LikeReceivedResponse,
  DailyLimits,
} from './dating.types.js';

// ==================== TYPES ====================

interface UserContext {
  userId: string;
  isPremium: boolean;
  displayName: string;
  birthDate?: Date;
  gender?: string;
}

// ==================== SERVICE ====================

export class DatingService {
  private profilesService: ProfilesService;
  private discoverService: DiscoverService;
  private swipesService: SwipesService;
  private matchesService: MatchesService;

  constructor() {
    this.profilesService = profilesService;
    this.discoverService = discoverService;
    this.swipesService = swipesService;
    this.matchesService = matchesService;

    // Setup event listeners
    this.setupEventListeners();
  }

  // ==================== PROFILE ====================

  /**
   * Get user's dating profile
   */
  async getProfile(userId: string): Promise<DatingProfileResponse> {
    return this.profilesService.getProfile(userId);
  }

  /**
   * Check if user has dating profile
   */
  async hasProfile(userId: string): Promise<boolean> {
    return this.profilesService.hasProfile(userId);
  }

  /**
   * Create dating profile
   */
  async createProfile(
    userId: string,
    dto: CreateDatingProfileDto
  ): Promise<DatingProfileResponse> {
    return this.profilesService.createProfile(userId, dto);
  }

  /**
   * Update dating profile
   */
  async updateProfile(
    userId: string,
    dto: UpdateDatingProfileDto
  ): Promise<DatingProfileResponse> {
    return this.profilesService.updateProfile(userId, dto);
  }

  /**
   * Update location
   */
  async updateLocation(
    userId: string,
    latitude: number,
    longitude: number
  ): Promise<void> {
    await this.profilesService.updateLocation(userId, latitude, longitude);
    // Invalidate discover cache when location changes
    await this.discoverService.invalidateCache(userId);
  }

  /**
   * Activate boost
   */
  async activateBoost(userId: string): Promise<{ expiresAt: Date }> {
    return this.profilesService.activateBoost(userId);
  }

  /**
   * Delete dating profile
   */
  async deleteProfile(userId: string): Promise<void> {
    return this.profilesService.deleteProfile(userId);
  }

  // ==================== DISCOVER ====================

  /**
   * Get discover profiles
   */
  async getDiscover(
    context: UserContext,
    options?: { limit?: number }
  ): Promise<DiscoverProfileResponse[]> {
    return this.discoverService.getDiscoverProfiles(
      context.userId,
      {
        displayName: context.displayName,
        birthDate: context.birthDate,
        gender: context.gender,
      },
      options
    );
  }

  /**
   * Get top picks (premium)
   */
  async getTopPicks(
    context: UserContext,
    limit?: number
  ): Promise<DiscoverProfileResponse[]> {
    return this.discoverService.getTopPicks(
      context.userId,
      {
        displayName: context.displayName,
        birthDate: context.birthDate,
        gender: context.gender,
      },
      limit
    );
  }

  // ==================== SWIPE ====================

  /**
   * Process swipe
   */
  async swipe(
    userId: string,
    targetId: string,
    action: SwipeAction,
    isPremium = false
  ): Promise<SwipeResponse> {
    return this.swipesService.swipe(userId, targetId, action, isPremium);
  }

  /**
   * Rewind last swipe (premium)
   */
  async rewind(userId: string, isPremium = false): Promise<{ targetId: string }> {
    const result = await this.swipesService.rewind(userId, isPremium);
    // Invalidate discover cache to show rewound profile again
    await this.discoverService.invalidateCache(userId);
    return result;
  }

  /**
   * Get likes received (premium)
   */
  async getLikesReceived(
    userId: string,
    isPremium = false,
    options?: { cursor?: string; limit?: number }
  ): Promise<{
    likes: LikeReceivedResponse[];
    pagination: { hasMore: boolean; nextCursor: string | null };
  }> {
    return this.swipesService.getLikesReceived(userId, isPremium, options);
  }

  /**
   * Get remaining daily limits
   */
  async getRemainingLimits(userId: string, isPremium: boolean): Promise<DailyLimits> {
    return this.swipesService.getRemainingLimits(userId, isPremium);
  }

  // ==================== MATCHES ====================

  /**
   * Get matches
   */
  async getMatches(
    userId: string,
    options?: { cursor?: string; limit?: number }
  ): Promise<{
    matches: MatchResponse[];
    pagination: { hasMore: boolean; nextCursor: string | null };
  }> {
    return this.matchesService.getMatches(userId, options);
  }

  /**
   * Get single match
   */
  async getMatch(userId: string, matchId: string): Promise<MatchResponse> {
    return this.matchesService.getMatch(userId, matchId);
  }

  /**
   * Unmatch
   */
  async unmatch(userId: string, matchId: string): Promise<void> {
    return this.matchesService.unmatch(userId, matchId);
  }

  /**
   * Check if users are matched
   */
  async isMatched(userId1: string, userId2: string): Promise<boolean> {
    return this.matchesService.isMatched(userId1, userId2);
  }

  /**
   * Get match count
   */
  async getMatchCount(userId: string): Promise<number> {
    return this.matchesService.getMatchCount(userId);
  }

  // ==================== STATS ====================

  /**
   * Get dating stats for user
   */
  async getStats(userId: string): Promise<{
    likesReceived: number;
    likesSent: number;
    matchesCount: number;
    superLikesReceived: number;
  }> {
    const profile = await DatingProfile.findByUserId(userId);
    
    if (!profile) {
      return {
        likesReceived: 0,
        likesSent: 0,
        matchesCount: 0,
        superLikesReceived: 0,
      };
    }

    return profile.stats;
  }

  // ==================== EVENT LISTENERS ====================

  private setupEventListeners(): void {
    // Handle match created - create conversation
    emitter.on('dating.matched', async (data) => {
      try {
        // Support both formats - users array or userId1/userId2
        const users = data.users || [data.userId1, data.userId2];
        
        // Emit event for messaging module to create conversation
        emitter.emit('messaging.createConversation', {
          type: 'dating',
          participants: users,
          metadata: { matchId: data.matchId },
        });

        // Send notifications
        for (const userId of users) {
          emitter.emit('notification.create', {
            userId,
            type: 'match',
            data: { matchId: data.matchId },
          });
        }
      } catch (error) {
        console.error('Error handling match event:', error);
      }
    });

    // Handle like received - send notification
    emitter.on('dating.liked', async (data) => {
      try {
        // Only notify for premium users who can see likes
        // In real implementation, check if target is premium
        emitter.emit('notification.create', {
          userId: data.targetId,
          type: data.action === 'superlike' ? 'superlike' : 'like',
          actorId: data.swiperId,
        });
      } catch (error) {
        console.error('Error handling like event:', error);
      }
    });
  }

  // ==================== CLEANUP ====================

  /**
   * Cleanup old passes (allow re-seeing after time)
   */
  async cleanupOldPasses(daysOld = 30): Promise<number> {
    return Swipe.cleanupOldPasses(daysOld);
  }

  /**
   * Deactivate inactive profiles
   */
  async deactivateInactiveProfiles(daysInactive = 30): Promise<number> {
    return DatingProfile.deactivateInactiveProfiles(daysInactive);
  }
}

// ==================== SINGLETON ====================

export const datingService = new DatingService();
