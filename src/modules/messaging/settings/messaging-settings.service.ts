// backend/src/modules/messaging/settings/messaging-settings.service.ts

/**
 * Messaging Settings Service
 * User preferences and blocked users management
 */

import { Types } from 'mongoose';
import { MessagingSettings, MessagingSettingsDocument } from './messaging-settings.model.js';
import { AppError } from '../../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../../shared/errors/error-codes.js';
import { CacheService } from '../../../shared/cache/cache.service.js';
import { CACHE_TTL, REDIS_KEYS } from '../../../config/constants.js';
import {
  UpdateMessagingSettingsDto,
  MessagingSettingsResponse,
} from '../messaging.types.js';

// ==================== SERVICE ====================

export class MessagingSettingsService {
  constructor(private cacheService?: CacheService) {}

  // ==================== GET SETTINGS ====================

  /**
   * Get user's messaging settings
   */
  async getSettings(userId: string): Promise<MessagingSettingsResponse> {
    // Try cache first
    if (this.cacheService) {
      const cached = await this.cacheService.get<MessagingSettingsResponse>(
        `${REDIS_KEYS.USER}:${userId}:messaging_settings`
      );
      if (cached) return cached;
    }

    // Get or create settings
    const settings = await MessagingSettings.findOrCreate(userId);
    const response = this.formatSettingsResponse(settings);

    // Cache
    if (this.cacheService) {
      await this.cacheService.set(
        `${REDIS_KEYS.USER}:${userId}:messaging_settings`,
        response,
        CACHE_TTL.USER_SETTINGS
      );
    }

    return response;
  }

  // ==================== UPDATE SETTINGS ====================

  /**
   * Update user's messaging settings
   */
  async updateSettings(
    userId: string,
    dto: UpdateMessagingSettingsDto
  ): Promise<MessagingSettingsResponse> {
    const settings = await MessagingSettings.findOrCreate(userId);

    // Apply updates
    if (dto.showOnlineStatus !== undefined) {
      settings.showOnlineStatus = dto.showOnlineStatus;
    }
    if (dto.showLastSeen !== undefined) {
      settings.showLastSeen = dto.showLastSeen;
    }
    if (dto.showTypingIndicator !== undefined) {
      settings.showTypingIndicator = dto.showTypingIndicator;
    }
    if (dto.showReadReceipts !== undefined) {
      settings.showReadReceipts = dto.showReadReceipts;
    }
    if (dto.mediaAutoDownload !== undefined) {
      settings.mediaAutoDownload = dto.mediaAutoDownload;
    }
    if (dto.autoDeleteMessages !== undefined) {
      settings.autoDeleteMessages = dto.autoDeleteMessages;
    }
    if (dto.quietHours !== undefined) {
      settings.quietHours = {
        enabled: dto.quietHours.enabled,
        startTime: dto.quietHours.startTime,
        endTime: dto.quietHours.endTime,
      };
    }

    await settings.save();

    // Invalidate cache
    if (this.cacheService) {
      await this.cacheService.del(`${REDIS_KEYS.USER}:${userId}:messaging_settings`);
    }

    return this.formatSettingsResponse(settings);
  }

  // ==================== BLOCKED USERS ====================

  /**
   * Get user's blocked users list
   */
  async getBlockedUsers(userId: string): Promise<string[]> {
    const blockedIds = await MessagingSettings.getBlockedUsers(userId);
    return blockedIds.map((id) => id.toString());
  }

  /**
   * Block a user
   */
  async blockUser(userId: string, targetUserId: string): Promise<void> {
    // Cannot block yourself
    if (userId === targetUserId) {
      throw AppError.badRequest('Cannot block yourself', ERROR_CODES.INVALID_INPUT);
    }

    await MessagingSettings.blockUser(userId, targetUserId);

    // Invalidate cache
    if (this.cacheService) {
      await this.cacheService.del(`${REDIS_KEYS.USER}:${userId}:blocked_users`);
    }
  }

  /**
   * Unblock a user
   */
  async unblockUser(userId: string, targetUserId: string): Promise<void> {
    await MessagingSettings.unblockUser(userId, targetUserId);

    // Invalidate cache
    if (this.cacheService) {
      await this.cacheService.del(`${REDIS_KEYS.USER}:${userId}:blocked_users`);
    }
  }

  /**
   * Check if a user is blocked
   */
  async isBlocked(userId: string, targetUserId: string): Promise<boolean> {
    return MessagingSettings.isBlocked(userId, targetUserId);
  }

  /**
   * Check if either user has blocked the other
   */
  async isBlockedEitherWay(userId1: string, userId2: string): Promise<boolean> {
    const [blocked1, blocked2] = await Promise.all([
      MessagingSettings.isBlocked(userId1, userId2),
      MessagingSettings.isBlocked(userId2, userId1),
    ]);

    return blocked1 || blocked2;
  }

  // ==================== PRIVACY CHECKS ====================

  /**
   * Check if user can see another user's online status
   */
  async canSeeOnlineStatus(viewerId: string, targetUserId: string): Promise<boolean> {
    // Check if blocked
    const blocked = await this.isBlockedEitherWay(viewerId, targetUserId);
    if (blocked) return false;

    // Check target's settings
    const settings = await MessagingSettings.findOrCreate(targetUserId);
    return settings.showOnlineStatus;
  }

  /**
   * Check if user can see another user's last seen
   */
  async canSeeLastSeen(viewerId: string, targetUserId: string): Promise<boolean> {
    // Check if blocked
    const blocked = await this.isBlockedEitherWay(viewerId, targetUserId);
    if (blocked) return false;

    // Check target's settings
    const settings = await MessagingSettings.findOrCreate(targetUserId);
    return settings.showLastSeen;
  }

  /**
   * Check if user shows typing indicators
   */
  async showsTypingIndicator(userId: string): Promise<boolean> {
    const settings = await MessagingSettings.findOrCreate(userId);
    return settings.showTypingIndicator;
  }

  /**
   * Check if user shows read receipts
   */
  async showsReadReceipts(userId: string): Promise<boolean> {
    const settings = await MessagingSettings.findOrCreate(userId);
    return settings.showReadReceipts;
  }

  /**
   * Check if user is in quiet hours
   */
  async isInQuietHours(userId: string): Promise<boolean> {
    const settings = await MessagingSettings.findOrCreate(userId);

    if (!settings.quietHours.enabled) {
      return false;
    }

    const { startTime, endTime } = settings.quietHours;
    if (!startTime || !endTime) {
      return false;
    }

    const now = new Date();
    const currentTime = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

    // Handle overnight quiet hours (e.g., 23:00 to 07:00)
    if (startTime > endTime) {
      return currentTime >= startTime || currentTime < endTime;
    }

    // Normal range (e.g., 22:00 to 06:00 same day)
    return currentTime >= startTime && currentTime < endTime;
  }

  // ==================== HELPERS ====================

  /**
   * Format settings for API response
   */
  private formatSettingsResponse(
    settings: MessagingSettingsDocument
  ): MessagingSettingsResponse {
    return {
      showOnlineStatus: settings.showOnlineStatus,
      showLastSeen: settings.showLastSeen,
      showTypingIndicator: settings.showTypingIndicator,
      showReadReceipts: settings.showReadReceipts,
      mediaAutoDownload: settings.mediaAutoDownload,
      autoDeleteMessages: settings.autoDeleteMessages,
      quietHours: {
        enabled: settings.quietHours.enabled,
        startTime: settings.quietHours.startTime,
        endTime: settings.quietHours.endTime,
      },
    };
  }
}

// ==================== SINGLETON ====================

export const messagingSettingsService = new MessagingSettingsService();
