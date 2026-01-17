// backend/src/modules/dating/discover/discover.service.ts

/**
 * Discover Service
 * Profile discovery and matching algorithm
 */

import { Types } from 'mongoose';
import { DatingProfile, DatingProfileDocument } from '../profiles/dating-profiles.model.js';
import { Swipe } from '../swipes/swipes.model.js';
import { Match } from '../matches/matches.model.js';
import { AppError } from '../../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../../shared/errors/error-codes.js';
import { CacheService } from '../../../shared/cache/cache.service.js';
import {
  DiscoverProfileResponse,
  GenderPreference,
} from '../dating.types.js';

// ==================== TYPES ====================

interface DiscoverOptions {
  limit?: number;
  skipUserIds?: string[];
}

interface UserInfo {
  displayName: string;
  birthDate?: Date;
  gender?: string;
}

// ==================== SERVICE ====================

export class DiscoverService {
  private cacheService?: CacheService;

  constructor(cacheService?: CacheService) {
    this.cacheService = cacheService;
  }

  // ==================== DISCOVER ====================

  /**
   * Get profiles for discover feed
   */
  async getDiscoverProfiles(
    userId: string,
    userInfo: UserInfo,
    options: DiscoverOptions = {}
  ): Promise<DiscoverProfileResponse[]> {
    const { limit = 10, skipUserIds = [] } = options;

    // Get user's dating profile
    const userProfile = await DatingProfile.findByUserId(userId);
    if (!userProfile) {
      throw AppError.notFound('Dating profile', ERROR_CODES.NOT_FOUND);
    }

    if (!userProfile.isActive) {
      throw AppError.badRequest('Dating profile is not active', ERROR_CODES.PROFILE_INACTIVE);
    }

    // Get already swiped user IDs
    const swipedUserIds = await Swipe.getSwipedUserIds(userId);
    
    // Get matched user IDs
    const matchedUserIds = await Match.getMatchedUserIds(userId);

    // Combine all user IDs to exclude
    const excludeUserIds = [
      userId,
      ...swipedUserIds.map(id => id.toString()),
      ...matchedUserIds.map(id => id.toString()),
      ...skipUserIds,
    ];

    // Build query for discover
    const profiles = await this.findDiscoverProfiles(
      userProfile,
      userInfo,
      excludeUserIds,
      limit
    );

    // Calculate age and distance for each profile
    return Promise.all(
      profiles.map(profile => this.formatDiscoverProfile(profile, userProfile, userInfo))
    );
  }

  // ==================== FIND PROFILES ====================

  /**
   * Find profiles matching user's preferences
   */
  private async findDiscoverProfiles(
    userProfile: DatingProfileDocument,
    userInfo: UserInfo,
    excludeUserIds: string[],
    limit: number
  ): Promise<DatingProfileDocument[]> {
    const excludeIds = excludeUserIds.map(id => new Types.ObjectId(id));

    // Build query
    const query: Record<string, unknown> = {
      isActive: true,
      'preferences.showMe': true,
      userId: { $nin: excludeIds },
      'photos.0': { $exists: true }, // Has at least one photo
    };

    // Gender preference filter
    if (userProfile.preferences.genderPreference?.length > 0) {
      // This would match users whose gender matches our preference
      // In a real app, you'd store gender in dating profile or reference user
    }

    // Location-based query
    if (userProfile.location?.coordinates) {
      const maxDistance = userProfile.preferences.maxDistance || 50;
      
      query.location = {
        $nearSphere: {
          $geometry: {
            type: 'Point',
            coordinates: userProfile.location.coordinates,
          },
          $maxDistance: maxDistance * 1000, // km to meters
        },
      };
    }

    // Sort by boost status and activity
    const sort: { [key: string]: 1 | -1 } = {
      'boost.isActive': -1,
      lastActiveAt: -1,
    };

    return DatingProfile.find(query)
      .sort(sort)
      .limit(limit)
      .exec();
  }

  // ==================== TOP PICKS ====================

  /**
   * Get top picks for the day (premium feature)
   */
  async getTopPicks(
    userId: string,
    userInfo: UserInfo,
    limit = 10
  ): Promise<DiscoverProfileResponse[]> {
    const userProfile = await DatingProfile.findByUserId(userId);
    if (!userProfile) {
      throw AppError.notFound('Dating profile', ERROR_CODES.NOT_FOUND);
    }

    // Get already swiped user IDs
    const swipedUserIds = await Swipe.getSwipedUserIds(userId);
    const matchedUserIds = await Match.getMatchedUserIds(userId);

    const excludeUserIds = [
      userId,
      ...swipedUserIds.map(id => id.toString()),
      ...matchedUserIds.map(id => id.toString()),
    ];

    const excludeIds = excludeUserIds.map(id => new Types.ObjectId(id));

    // Find highly active profiles with good stats
    const profiles = await DatingProfile.find({
      isActive: true,
      'preferences.showMe': true,
      userId: { $nin: excludeIds },
      'photos.0': { $exists: true },
      photoVerified: true, // Verified profiles for top picks
    })
      .sort({
        'stats.likesReceived': -1,
        'stats.matchesCount': -1,
        lastActiveAt: -1,
      })
      .limit(limit)
      .exec();

    return Promise.all(
      profiles.map(profile => this.formatDiscoverProfile(profile, userProfile, userInfo))
    );
  }

  // ==================== HELPERS ====================

  /**
   * Calculate distance between two coordinates
   */
  private calculateDistance(
    coords1: [number, number],
    coords2: [number, number]
  ): number {
    const [lon1, lat1] = coords1;
    const [lon2, lat2] = coords2;

    const R = 6371; // Earth's radius in km
    const dLat = this.toRad(lat2 - lat1);
    const dLon = this.toRad(lon2 - lon1);
    
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(lat1)) *
        Math.cos(this.toRad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    
    return Math.round(R * c);
  }

  private toRad(deg: number): number {
    return deg * (Math.PI / 180);
  }

  /**
   * Calculate age from birth date
   */
  private calculateAge(birthDate: Date): number {
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    
    return age;
  }

  /**
   * Format profile for discover response
   */
  private async formatDiscoverProfile(
    profile: DatingProfileDocument,
    userProfile: DatingProfileDocument,
    userInfo: UserInfo
  ): Promise<DiscoverProfileResponse> {
    // Calculate distance
    let distance: number | undefined;
    if (
      userProfile.location?.coordinates &&
      profile.location?.coordinates &&
      !profile.settings.hideDistance
    ) {
      distance = this.calculateDistance(
        userProfile.location.coordinates as [number, number],
        profile.location.coordinates as [number, number]
      );
    }

    // Get user info for this profile (would come from User model in real app)
    // For now, we'll use placeholder data
    const profileUserInfo = await this.getProfileUserInfo(profile.userId.toString());

    return {
      id: profile._id.toString(),
      userId: profile.userId.toString(),
      displayName: profileUserInfo.displayName,
      age: profileUserInfo.birthDate
        ? this.calculateAge(profileUserInfo.birthDate)
        : 0,
      photos: profile.photos,
      bio: profile.bio,
      prompts: profile.prompts,
      basics: profile.basics,
      lifestyle: profile.lifestyle,
      interests: profile.interests,
      distance: profile.settings.hideDistance ? undefined : distance,
      photoVerified: profile.photoVerified,
      isBoosted: profile.isBoostActive(),
    };
  }

  /**
   * Get user info for a profile (placeholder - would query User model)
   */
  private async getProfileUserInfo(userId: string): Promise<UserInfo> {
    // In real implementation, this would fetch from User model
    // For now, return placeholder
    return {
      displayName: 'User',
      birthDate: new Date(1995, 0, 1),
      gender: 'other',
    };
  }

  // ==================== CACHE ====================

  /**
   * Get cached discover profiles
   */
  private async getCachedProfiles(userId: string): Promise<string[] | null> {
    if (!this.cacheService) return null;

    const cached = await this.cacheService.get<string[]>(`discover:${userId}`);
    return cached;
  }

  /**
   * Cache discover profile IDs
   */
  private async cacheProfiles(userId: string, profileIds: string[]): Promise<void> {
    if (!this.cacheService) return;

    await this.cacheService.set(`discover:${userId}`, profileIds, { ttl: 300 }); // 5 min
  }

  /**
   * Invalidate discover cache
   */
  async invalidateCache(userId: string): Promise<void> {
    if (!this.cacheService) return;

    await this.cacheService.del(`discover:${userId}`);
  }
}

// ==================== SINGLETON ====================

export const discoverService = new DiscoverService();
