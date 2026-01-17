// backend/src/modules/admin/feature-flags.service.ts

/**
 * Feature Flags Service
 * Feature flag management and checking
 */

import { Types } from 'mongoose';
import { FeatureFlag, FeatureFlagDocument } from './feature-flags.model.js';
import { AdminLog } from './admin-logs.model.js';
import { CacheService } from '../../shared/cache/cache.service.js';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import {
  FeatureFlagCategory,
  FeatureFlagResponse,
  CreateFeatureFlagDto,
  UpdateFeatureFlagDto,
  FeatureFlagsQuery,
  SubscriptionPlan,
  Platform,
} from './admin.types.js';

// ==================== SERVICE ====================

export class FeatureFlagsService {
  private cacheService?: CacheService;
  private cacheKeyPrefix = 'feature_flags:';
  private cacheTTL = 300; // 5 minutes

  constructor(cacheService?: CacheService) {
    this.cacheService = cacheService;
  }

  // ==================== CRUD OPERATIONS ====================

  /**
   * Get all feature flags
   */
  async getAllFlags(query?: FeatureFlagsQuery): Promise<FeatureFlagResponse[]> {
    let filter: Record<string, unknown> = {};

    if (query?.category) {
      filter.category = query.category;
    }

    if (query?.enabled !== undefined) {
      filter.enabled = query.enabled;
    }

    if (query?.search) {
      filter.$or = [
        { key: { $regex: query.search, $options: 'i' } },
        { name: { $regex: query.search, $options: 'i' } },
        { description: { $regex: query.search, $options: 'i' } },
      ];
    }

    const flags = await FeatureFlag.find(filter).sort({ category: 1, key: 1 });

    return flags.map((flag) => this.formatFlagResponse(flag));
  }

  /**
   * Get feature flag by key
   */
  async getFlag(key: string): Promise<FeatureFlagResponse> {
    const flag = await FeatureFlag.findByKey(key);

    if (!flag) {
      throw AppError.notFound('Feature flag', ERROR_CODES.FLAG_NOT_FOUND);
    }

    return this.formatFlagResponse(flag);
  }

  /**
   * Create new feature flag
   */
  async createFlag(
    dto: CreateFeatureFlagDto,
    adminId: string,
    clientInfo?: { ip?: string; userAgent?: string }
  ): Promise<FeatureFlagResponse> {
    // Check if key already exists
    const existing = await FeatureFlag.findByKey(dto.key);
    if (existing) {
      throw AppError.conflict('Feature flag with this key already exists', ERROR_CODES.FLAG_EXISTS);
    }

    const flag = await FeatureFlag.create({
      key: dto.key.toLowerCase(),
      name: dto.name,
      description: dto.description,
      category: dto.category,
      enabled: dto.enabled ?? false,
      rollout: {
        percentage: dto.rollout?.percentage ?? 100,
        userIds: dto.rollout?.userIds?.map((id) => new Types.ObjectId(id)) || [],
      },
      permissions: {
        free: dto.permissions?.free ?? true,
        premium: dto.permissions?.premium ?? true,
        business: dto.permissions?.business ?? true,
      },
      regions: dto.regions || ['*'],
      platforms: dto.platforms || ['ios', 'android', 'web'],
      updatedBy: new Types.ObjectId(adminId),
    });

    // Log action
    await AdminLog.createLog({
      adminId,
      action: 'flag_created',
      target: { type: 'flag', id: flag._id },
      details: { after: { key: flag.key, enabled: flag.enabled } },
      ip: clientInfo?.ip,
      userAgent: clientInfo?.userAgent,
    });

    // Invalidate cache
    await this.invalidateCache();

    return this.formatFlagResponse(flag);
  }

  /**
   * Update feature flag
   */
  async updateFlag(
    key: string,
    dto: UpdateFeatureFlagDto,
    adminId: string,
    clientInfo?: { ip?: string; userAgent?: string }
  ): Promise<FeatureFlagResponse> {
    const flag = await FeatureFlag.findByKey(key);

    if (!flag) {
      throw AppError.notFound('Feature flag', ERROR_CODES.FLAG_NOT_FOUND);
    }

    const before = {
      enabled: flag.enabled,
      rollout: flag.rollout,
      permissions: flag.permissions,
    };

    // Update fields
    if (dto.name !== undefined) flag.name = dto.name;
    if (dto.description !== undefined) flag.description = dto.description;
    if (dto.enabled !== undefined) flag.enabled = dto.enabled;

    if (dto.rollout) {
      if (dto.rollout.percentage !== undefined) {
        flag.rollout.percentage = dto.rollout.percentage;
      }
      if (dto.rollout.userIds !== undefined) {
        flag.rollout.userIds = dto.rollout.userIds.map((id) => new Types.ObjectId(id));
      }
    }

    if (dto.permissions) {
      if (dto.permissions.free !== undefined) flag.permissions.free = dto.permissions.free;
      if (dto.permissions.premium !== undefined) flag.permissions.premium = dto.permissions.premium;
      if (dto.permissions.business !== undefined) flag.permissions.business = dto.permissions.business;
    }

    if (dto.userSetting) {
      flag.userSetting = flag.userSetting || { hasUserSetting: false };
      if (dto.userSetting.hasUserSetting !== undefined) {
        flag.userSetting.hasUserSetting = dto.userSetting.hasUserSetting;
      }
      if (dto.userSetting.settingKey !== undefined) {
        flag.userSetting.settingKey = dto.userSetting.settingKey;
      }
      if (dto.userSetting.settingLabel) {
        flag.userSetting.settingLabel = flag.userSetting.settingLabel || { tr: '', en: '' };
        if (dto.userSetting.settingLabel.tr !== undefined) {
          flag.userSetting.settingLabel.tr = dto.userSetting.settingLabel.tr;
        }
        if (dto.userSetting.settingLabel.en !== undefined) {
          flag.userSetting.settingLabel.en = dto.userSetting.settingLabel.en;
        }
      }
      if (dto.userSetting.defaultValue !== undefined) {
        flag.userSetting.defaultValue = dto.userSetting.defaultValue;
      }
    }

    if (dto.regions !== undefined) flag.regions = dto.regions;
    if (dto.platforms !== undefined) flag.platforms = dto.platforms;

    flag.updatedBy = new Types.ObjectId(adminId);

    await flag.save();

    // Log action
    await AdminLog.createLog({
      adminId,
      action: 'flag_updated',
      target: { type: 'flag', id: flag._id },
      details: {
        before,
        after: {
          enabled: flag.enabled,
          rollout: flag.rollout,
          permissions: flag.permissions,
        },
      },
      ip: clientInfo?.ip,
      userAgent: clientInfo?.userAgent,
    });

    // Invalidate cache
    await this.invalidateCache();
    await this.invalidateFlagCache(key);

    return this.formatFlagResponse(flag);
  }

  /**
   * Delete feature flag
   */
  async deleteFlag(
    key: string,
    adminId: string,
    clientInfo?: { ip?: string; userAgent?: string }
  ): Promise<void> {
    const flag = await FeatureFlag.findByKey(key);

    if (!flag) {
      throw AppError.notFound('Feature flag', ERROR_CODES.FLAG_NOT_FOUND);
    }

    await flag.deleteOne();

    // Log action
    await AdminLog.createLog({
      adminId,
      action: 'flag_deleted',
      target: { type: 'flag', id: flag._id },
      details: { before: { key: flag.key } },
      ip: clientInfo?.ip,
      userAgent: clientInfo?.userAgent,
    });

    // Invalidate cache
    await this.invalidateCache();
    await this.invalidateFlagCache(key);
  }

  // ==================== CHECKING FLAGS ====================

  /**
   * Check if flag is enabled (for API use)
   */
  async isEnabled(
    key: string,
    options?: {
      userId?: string;
      plan?: SubscriptionPlan;
      region?: string;
      platform?: Platform;
    }
  ): Promise<boolean> {
    // Try cache first
    if (this.cacheService && !options?.userId) {
      const cached = await this.cacheService.get<boolean>(`${this.cacheKeyPrefix}${key}:enabled`);
      if (cached !== null) return cached;
    }

    const flag = await FeatureFlag.findByKey(key);

    if (!flag) {
      return false;
    }

    let enabled: boolean;

    if (options?.userId) {
      enabled = flag.isEnabledForUser(options.userId, options);
    } else {
      enabled = flag.enabled;
    }

    // Cache result (only if not user-specific)
    if (this.cacheService && !options?.userId) {
      await this.cacheService.set(`${this.cacheKeyPrefix}${key}:enabled`, enabled, { ttl: this.cacheTTL });
    }

    return enabled;
  }

  /**
   * Get all enabled flags for a user (for client config)
   */
  async getEnabledFlagsForUser(
    userId: string,
    options?: {
      plan?: SubscriptionPlan;
      region?: string;
      platform?: Platform;
    }
  ): Promise<Record<string, boolean>> {
    const flags = await FeatureFlag.getAll();

    const result: Record<string, boolean> = {};

    for (const flag of flags) {
      result[flag.key] = flag.isEnabledForUser(userId, options || {});
    }

    return result;
  }

  /**
   * Get client config (all flags for app startup)
   */
  async getClientConfig(options?: {
    userId?: string;
    plan?: SubscriptionPlan;
    region?: string;
    platform?: Platform;
  }): Promise<{
    features: Record<string, boolean>;
    premiumFeatures: string[];
    userSettings: Array<{
      key: string;
      settingKey: string;
      label: { tr: string; en: string };
      defaultValue: boolean;
    }>;
  }> {
    const flags = await FeatureFlag.getAll();

    const features: Record<string, boolean> = {};
    const premiumFeatures: string[] = [];
    const userSettings: Array<{
      key: string;
      settingKey: string;
      label: { tr: string; en: string };
      defaultValue: boolean;
    }> = [];

    for (const flag of flags) {
      // Determine if enabled for this context
      if (options?.userId) {
        features[flag.key] = flag.isEnabledForUser(options.userId, options);
      } else {
        features[flag.key] = flag.enabled;
      }

      // Collect premium-only features
      if (!flag.permissions.free && (flag.permissions.premium || flag.permissions.business)) {
        premiumFeatures.push(flag.key);
      }

      // Collect user settings
      if (flag.userSetting?.hasUserSetting && flag.userSetting.settingKey) {
        userSettings.push({
          key: flag.key,
          settingKey: flag.userSetting.settingKey,
          label: flag.userSetting.settingLabel || { tr: '', en: '' },
          defaultValue: flag.userSetting.defaultValue ?? true,
        });
      }
    }

    return { features, premiumFeatures, userSettings };
  }

  // ==================== BULK OPERATIONS ====================

  /**
   * Toggle flag enabled status
   */
  async toggleFlag(
    key: string,
    adminId: string,
    clientInfo?: { ip?: string; userAgent?: string }
  ): Promise<FeatureFlagResponse> {
    const flag = await FeatureFlag.findByKey(key);

    if (!flag) {
      throw AppError.notFound('Feature flag', ERROR_CODES.FLAG_NOT_FOUND);
    }

    return this.updateFlag(key, { enabled: !flag.enabled }, adminId, clientInfo);
  }

  /**
   * Bulk enable/disable flags
   */
  async bulkUpdateFlags(
    updates: Array<{ key: string; enabled: boolean }>,
    adminId: string,
    clientInfo?: { ip?: string; userAgent?: string }
  ): Promise<void> {
    await FeatureFlag.bulkUpdate(updates);

    // Log action
    await AdminLog.createLog({
      adminId,
      action: 'flag_updated',
      target: { type: 'system' },
      details: {
        after: { bulkUpdate: updates },
      },
      ip: clientInfo?.ip,
      userAgent: clientInfo?.userAgent,
    });

    // Invalidate cache
    await this.invalidateCache();
  }

  // ==================== HELPERS ====================

  /**
   * Format flag for response
   */
  private formatFlagResponse(flag: FeatureFlagDocument): FeatureFlagResponse {
    return {
      key: flag.key,
      name: flag.name,
      description: flag.description,
      category: flag.category,
      enabled: flag.enabled,
      rollout: {
        percentage: flag.rollout.percentage,
        userIds: flag.rollout.userIds.map((id) => id.toString()),
      },
      permissions: flag.permissions,
      userSetting: flag.userSetting,
      regions: flag.regions,
      platforms: flag.platforms,
      updatedAt: flag.updatedAt.toISOString(),
    };
  }

  /**
   * Invalidate all flags cache
   */
  private async invalidateCache(): Promise<void> {
    if (this.cacheService) {
      await this.cacheService.del(`${this.cacheKeyPrefix}all`);
    }
  }

  /**
   * Invalidate specific flag cache
   */
  private async invalidateFlagCache(key: string): Promise<void> {
    if (this.cacheService) {
      await this.cacheService.del(`${this.cacheKeyPrefix}${key}:enabled`);
    }
  }
}

// ==================== SINGLETON ====================

export const featureFlagsService = new FeatureFlagsService();
