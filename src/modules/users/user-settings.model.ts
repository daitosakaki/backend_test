// backend/src/modules/users/user-settings.model.ts

/**
 * User Settings Model
 * Stores user preferences and settings
 */

import mongoose, { Document, Schema, Types } from 'mongoose';

// ==================== INTERFACES ====================

export interface IPrivacySettings {
  whoCanDM: 'everyone' | 'followers' | 'none';
  whoCanTag: 'everyone' | 'followers' | 'none';
  whoCanSeeFollowers: 'everyone' | 'followers' | 'none';
  hideFromSearch: boolean;
  hideFromContacts: boolean;
  twoFactorEnabled: boolean;
  twoFactorSecret?: string;
}

export interface IContentSettings {
  sensitiveContentFilter: boolean;
  mutedWords: string[];
  contentLanguages: string[];
  autoPlayVideos: 'always' | 'wifi' | 'never';
}

export interface IDisplaySettings {
  theme: 'light' | 'dark' | 'system';
  language: string;
  dataSaver: boolean;
  reduceMotion: boolean;
  hapticFeedback: boolean;
}

export interface ILocationSettings {
  type: 'Point';
  coordinates: [number, number]; // [longitude, latitude]
  city?: string;
  country?: string;
  updatedAt?: Date;
}

export interface IUserSettings {
  userId: Types.ObjectId;
  privacy: IPrivacySettings;
  content: IContentSettings;
  display: IDisplaySettings;
  location?: ILocationSettings;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserSettingsDocument extends IUserSettings, Document {}

// ==================== SCHEMA ====================

const privacySettingsSchema = new Schema<IPrivacySettings>(
  {
    whoCanDM: {
      type: String,
      enum: ['everyone', 'followers', 'none'],
      default: 'everyone',
    },
    whoCanTag: {
      type: String,
      enum: ['everyone', 'followers', 'none'],
      default: 'everyone',
    },
    whoCanSeeFollowers: {
      type: String,
      enum: ['everyone', 'followers', 'none'],
      default: 'everyone',
    },
    hideFromSearch: { type: Boolean, default: false },
    hideFromContacts: { type: Boolean, default: false },
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorSecret: { type: String, select: false },
  },
  { _id: false }
);

const contentSettingsSchema = new Schema<IContentSettings>(
  {
    sensitiveContentFilter: { type: Boolean, default: true },
    mutedWords: [{ type: String }],
    contentLanguages: [{ type: String }],
    autoPlayVideos: {
      type: String,
      enum: ['always', 'wifi', 'never'],
      default: 'wifi',
    },
  },
  { _id: false }
);

const displaySettingsSchema = new Schema<IDisplaySettings>(
  {
    theme: {
      type: String,
      enum: ['light', 'dark', 'system'],
      default: 'system',
    },
    language: { type: String, default: 'tr' },
    dataSaver: { type: Boolean, default: false },
    reduceMotion: { type: Boolean, default: false },
    hapticFeedback: { type: Boolean, default: true },
  },
  { _id: false }
);

const locationSettingsSchema = new Schema<ILocationSettings>(
  {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point',
    },
    coordinates: {
      type: [Number],
      index: '2dsphere',
    },
    city: String,
    country: String,
    updatedAt: Date,
  },
  { _id: false }
);

const userSettingsSchema = new Schema<UserSettingsDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    privacy: {
      type: privacySettingsSchema,
      default: () => ({}),
    },
    content: {
      type: contentSettingsSchema,
      default: () => ({}),
    },
    display: {
      type: displaySettingsSchema,
      default: () => ({}),
    },
    location: {
      type: locationSettingsSchema,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_: unknown, ret: any) => {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        delete ret.userId;
        // Remove 2FA secret from response
        if (ret.privacy) {
          delete ret.privacy.twoFactorSecret;
        }
        return ret;
      },
    },
  }
);

// ==================== INDEXES ====================

userSettingsSchema.index({ userId: 1 }, { unique: true });

// ==================== STATIC METHODS ====================

userSettingsSchema.statics.findByUserId = function (userId: string) {
  return this.findOne({ userId });
};

userSettingsSchema.statics.findOrCreate = async function (userId: string) {
  let settings = await this.findOne({ userId });
  if (!settings) {
    settings = await this.create({ userId });
  }
  return settings;
};

// ==================== MODEL ====================

export const UserSettings = mongoose.model<UserSettingsDocument>(
  'UserSettings',
  userSettingsSchema
);
