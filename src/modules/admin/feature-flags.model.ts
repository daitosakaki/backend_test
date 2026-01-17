// backend/src/modules/admin/feature-flags.model.ts

/**
 * Feature Flags Model
 * Mongoose model for feature flag management
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import {
  IFeatureFlag,
  FeatureFlagCategory,
  Platform,
  SubscriptionPlan,
} from './admin.types.js';

// ==================== DOCUMENT INTERFACE ====================

export interface FeatureFlagDocument extends Omit<IFeatureFlag, '_id'>, Document {
  _id: Types.ObjectId;
  isEnabledForUser(
    userId: string,
    options?: {
      plan?: SubscriptionPlan;
      region?: string;
      platform?: Platform;
    }
  ): boolean;
}

// ==================== MODEL INTERFACE ====================

export interface FeatureFlagModel extends Model<FeatureFlagDocument> {
  findByKey(key: string): Promise<FeatureFlagDocument | null>;
  findByCategory(category: FeatureFlagCategory): Promise<FeatureFlagDocument[]>;
  findEnabled(): Promise<FeatureFlagDocument[]>;
  getAll(): Promise<FeatureFlagDocument[]>;
  isEnabled(
    key: string,
    options?: {
      userId?: string;
      plan?: SubscriptionPlan;
      region?: string;
      platform?: Platform;
    }
  ): Promise<boolean>;
  bulkUpdate(
    updates: Array<{ key: string; enabled: boolean }>
  ): Promise<void>;
}

// ==================== SCHEMA ====================

const featureFlagSchema = new Schema<FeatureFlagDocument, FeatureFlagModel>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[a-z][a-z0-9_]*$/,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    description: {
      type: String,
      maxlength: 500,
    },
    category: {
      type: String,
      enum: [
        'messaging',
        'social',
        'dating',
        'listings',
        'profile',
        'notifications',
        'privacy',
        'premium',
        'system',
      ],
      required: true,
      index: true,
    },
    enabled: {
      type: Boolean,
      default: false,
      index: true,
    },
    rollout: {
      percentage: {
        type: Number,
        min: 0,
        max: 100,
        default: 100,
      },
      userIds: {
        type: [Schema.Types.ObjectId],
        default: [],
      },
    },
    permissions: {
      free: {
        type: Boolean,
        default: true,
      },
      premium: {
        type: Boolean,
        default: true,
      },
      business: {
        type: Boolean,
        default: true,
      },
    },
    userSetting: {
      hasUserSetting: {
        type: Boolean,
        default: false,
      },
      settingKey: {
        type: String,
      },
      settingLabel: {
        tr: String,
        en: String,
      },
      defaultValue: {
        type: Boolean,
      },
    },
    regions: {
      type: [String],
      default: ['*'],
    },
    platforms: {
      type: [String],
      enum: ['ios', 'android', 'web'],
      default: ['ios', 'android', 'web'],
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'AdminUser',
    },
  },
  {
    timestamps: true,
    collection: 'feature_flags',
  }
);

// ==================== INDEXES ====================

featureFlagSchema.index({ category: 1, enabled: 1 });
featureFlagSchema.index({ 'rollout.userIds': 1 });

// ==================== INSTANCE METHODS ====================

/**
 * Check if flag is enabled for a specific user
 */
featureFlagSchema.methods.isEnabledForUser = function (
  userId: string,
  options: {
    plan?: SubscriptionPlan;
    region?: string;
    platform?: Platform;
  } = {}
): boolean {
  const { plan = 'free', region = 'TR', platform = 'web' } = options;

  // Check if globally disabled
  if (!this.enabled) return false;

  // Check platform
  if (!this.platforms.includes(platform)) return false;

  // Check region
  if (!this.regions.includes('*') && !this.regions.includes(region)) {
    return false;
  }

  // Check subscription plan permissions
  if (!this.permissions[plan]) return false;

  // Check if user is in beta list
  if (this.rollout.userIds.length > 0) {
    const userObjectId = new Types.ObjectId(userId);
    if (this.rollout.userIds.some((id: Types.ObjectId) => id.equals(userObjectId))) {
      return true;
    }
  }

  // Check rollout percentage
  if (this.rollout.percentage < 100) {
    // Deterministic hash based on userId + key
    const hash = simpleHash(userId + this.key);
    return hash % 100 < this.rollout.percentage;
  }

  return true;
};

// Simple deterministic hash function
function simpleHash(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return Math.abs(hash);
}

// ==================== STATIC METHODS ====================

/**
 * Find flag by key
 */
featureFlagSchema.statics.findByKey = function (
  key: string
): Promise<FeatureFlagDocument | null> {
  return this.findOne({ key: key.toLowerCase() });
};

/**
 * Find flags by category
 */
featureFlagSchema.statics.findByCategory = function (
  category: FeatureFlagCategory
): Promise<FeatureFlagDocument[]> {
  return this.find({ category }).sort({ key: 1 });
};

/**
 * Find all enabled flags
 */
featureFlagSchema.statics.findEnabled = function (): Promise<FeatureFlagDocument[]> {
  return this.find({ enabled: true }).sort({ category: 1, key: 1 });
};

/**
 * Get all flags
 */
featureFlagSchema.statics.getAll = function (): Promise<FeatureFlagDocument[]> {
  return this.find().sort({ category: 1, key: 1 });
};

/**
 * Check if a flag is enabled
 */
featureFlagSchema.statics.isEnabled = async function (
  key: string,
  options: {
    userId?: string;
    plan?: SubscriptionPlan;
    region?: string;
    platform?: Platform;
  } = {}
): Promise<boolean> {
  const flag = await this.findByKey(key);
  if (!flag) return false;

  if (options.userId) {
    return flag.isEnabledForUser(options.userId, options);
  }

  return flag.enabled;
};

/**
 * Bulk update flags
 */
featureFlagSchema.statics.bulkUpdate = async function (
  updates: Array<{ key: string; enabled: boolean }>
): Promise<void> {
  const operations = updates.map((update) => ({
    updateOne: {
      filter: { key: update.key },
      update: { $set: { enabled: update.enabled, updatedAt: new Date() } },
    },
  }));

  await this.bulkWrite(operations);
};

// ==================== MODEL EXPORT ====================

export const FeatureFlag = mongoose.model<FeatureFlagDocument, FeatureFlagModel>(
  'FeatureFlag',
  featureFlagSchema
);
