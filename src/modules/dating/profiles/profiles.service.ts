// backend/src/modules/dating/profiles/profiles.service.ts

/**
 * Dating Profiles Service
 * Profile management for dating module
 */

import { Types } from 'mongoose';
import { DatingProfile, DatingProfileDocument } from './dating-profiles.model.js';
import { AppError } from '../../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../../shared/errors/error-codes.js';
import { emitter } from '../../../shared/events/emitter.js';
import {
  CreateDatingProfileDto,
  UpdateDatingProfileDto,
  DatingProfileResponse,
  BOOST_DURATION_MINUTES,
} from '../dating.types.js';

// ==================== SERVICE ====================

export class ProfilesService {
  // ==================== GET ====================

  /**
   * Get user's dating profile
   */
  async getProfile(userId: string): Promise<DatingProfileResponse> {
    const profile = await DatingProfile.findByUserId(userId);

    if (!profile) {
      throw AppError.notFound('Dating profile', ERROR_CODES.NOT_FOUND);
    }

    return this.formatProfileResponse(profile);
  }

  /**
   * Check if user has a dating profile
   */
  async hasProfile(userId: string): Promise<boolean> {
    const profile = await DatingProfile.findByUserId(userId);
    return !!profile;
  }

  // ==================== CREATE ====================

  /**
   * Create a new dating profile
   */
  async createProfile(
    userId: string,
    dto: CreateDatingProfileDto
  ): Promise<DatingProfileResponse> {
    // Check if profile already exists
    const existingProfile = await DatingProfile.findByUserId(userId);
    if (existingProfile) {
      throw AppError.conflict('Dating profile already exists', ERROR_CODES.ALREADY_EXISTS);
    }

    // Create profile
    const profile = await DatingProfile.create({
      userId: new Types.ObjectId(userId),
      photos: dto.photos || [],
      bio: dto.bio,
      prompts: dto.prompts || [],
      basics: dto.basics || {},
      lifestyle: dto.lifestyle || {},
      interests: dto.interests || [],
      preferences: {
        genderPreference: dto.preferences?.genderPreference || [],
        ageRange: dto.preferences?.ageRange || { min: 18, max: 50 },
        maxDistance: dto.preferences?.maxDistance || 50,
        showMe: dto.preferences?.showMe ?? true,
      },
      settings: {
        hideAge: dto.settings?.hideAge ?? false,
        hideDistance: dto.settings?.hideDistance ?? false,
        incognitoMode: dto.settings?.incognitoMode ?? false,
      },
    });

    // Emit event
    emitter.emit('dating.profileCreated', { userId, profileId: profile._id.toString() });

    return this.formatProfileResponse(profile);
  }

  // ==================== UPDATE ====================

  /**
   * Update dating profile
   */
  async updateProfile(
    userId: string,
    dto: UpdateDatingProfileDto
  ): Promise<DatingProfileResponse> {
    const profile = await DatingProfile.findByUserId(userId);

    if (!profile) {
      throw AppError.notFound('Dating profile', ERROR_CODES.NOT_FOUND);
    }

    // Update fields
    if (dto.isActive !== undefined) {
      profile.isActive = dto.isActive;
    }

    if (dto.photos !== undefined) {
      profile.photos = dto.photos;
    }

    if (dto.bio !== undefined) {
      profile.bio = dto.bio;
    }

    if (dto.prompts !== undefined) {
      profile.prompts = dto.prompts;
    }

    if (dto.basics) {
      profile.basics = { ...profile.basics, ...dto.basics };
    }

    if (dto.lifestyle) {
      profile.lifestyle = { ...profile.lifestyle, ...dto.lifestyle };
    }

    if (dto.interests !== undefined) {
      profile.interests = dto.interests;
    }

    if (dto.preferences) {
      if (dto.preferences.genderPreference !== undefined) {
        profile.preferences.genderPreference = dto.preferences.genderPreference;
      }
      if (dto.preferences.ageRange !== undefined) {
        profile.preferences.ageRange = dto.preferences.ageRange;
      }
      if (dto.preferences.maxDistance !== undefined) {
        profile.preferences.maxDistance = dto.preferences.maxDistance;
      }
      if (dto.preferences.showMe !== undefined) {
        profile.preferences.showMe = dto.preferences.showMe;
      }
    }

    if (dto.settings) {
      if (dto.settings.hideAge !== undefined) {
        profile.settings.hideAge = dto.settings.hideAge;
      }
      if (dto.settings.hideDistance !== undefined) {
        profile.settings.hideDistance = dto.settings.hideDistance;
      }
      if (dto.settings.incognitoMode !== undefined) {
        profile.settings.incognitoMode = dto.settings.incognitoMode;
      }
    }

    await profile.save();

    // Emit event
    emitter.emit('dating.profileUpdated', { userId, profileId: profile._id.toString() });

    return this.formatProfileResponse(profile);
  }

  // ==================== LOCATION ====================

  /**
   * Update user's location
   */
  async updateLocation(
    userId: string,
    latitude: number,
    longitude: number
  ): Promise<void> {
    const profile = await DatingProfile.findByUserId(userId);

    if (!profile) {
      throw AppError.notFound('Dating profile', ERROR_CODES.NOT_FOUND);
    }

    await profile.updateLocation(longitude, latitude);
  }

  // ==================== BOOST ====================

  /**
   * Activate boost for user's profile
   */
  async activateBoost(userId: string): Promise<{ expiresAt: Date }> {
    const profile = await DatingProfile.findByUserId(userId);

    if (!profile) {
      throw AppError.notFound('Dating profile', ERROR_CODES.NOT_FOUND);
    }

    await profile.activateBoost(BOOST_DURATION_MINUTES);

    // Emit event
    emitter.emit('dating.boostActivated', {
      userId,
      expiresAt: profile.boost.expiresAt,
    });

    return { expiresAt: profile.boost.expiresAt! };
  }

  // ==================== DELETE ====================

  /**
   * Delete dating profile
   */
  async deleteProfile(userId: string): Promise<void> {
    const profile = await DatingProfile.findByUserId(userId);

    if (!profile) {
      throw AppError.notFound('Dating profile', ERROR_CODES.NOT_FOUND);
    }

    await profile.deleteOne();

    // Emit event
    emitter.emit('dating.profileDeleted', { userId });
  }

  /**
   * Deactivate dating profile (soft delete)
   */
  async deactivateProfile(userId: string): Promise<void> {
    const profile = await DatingProfile.findByUserId(userId);

    if (!profile) {
      throw AppError.notFound('Dating profile', ERROR_CODES.NOT_FOUND);
    }

    profile.isActive = false;
    await profile.save();
  }

  // ==================== INTERNAL ====================

  /**
   * Get profile for discover (with user info)
   */
  async getProfileForDiscover(userId: string): Promise<DatingProfileDocument | null> {
    return DatingProfile.findByUserId(userId);
  }

  /**
   * Increment profile stat
   */
  async incrementStat(
    userId: string,
    stat: 'likesReceived' | 'likesSent' | 'matchesCount' | 'superLikesReceived',
    amount = 1
  ): Promise<void> {
    const profile = await DatingProfile.findByUserId(userId);
    if (profile) {
      await profile.incrementStat(stat, amount);
    }
  }

  // ==================== HELPERS ====================

  private formatProfileResponse(profile: DatingProfileDocument): DatingProfileResponse {
    return {
      id: profile._id.toString(),
      userId: profile.userId.toString(),
      isActive: profile.isActive,
      photos: profile.photos,
      bio: profile.bio,
      prompts: profile.prompts,
      basics: profile.basics,
      lifestyle: profile.lifestyle,
      interests: profile.interests,
      preferences: profile.preferences,
      settings: profile.settings,
      stats: profile.stats,
      photoVerified: profile.photoVerified,
      lastActiveAt: profile.lastActiveAt.toISOString(),
    };
  }
}

// ==================== SINGLETON ====================

export const profilesService = new ProfilesService();
