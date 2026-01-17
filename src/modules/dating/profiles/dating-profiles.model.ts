// backend/src/modules/dating/profiles/dating-profiles.model.ts

/**
 * Dating Profile Mongoose Model
 * User's dating profile with photos, preferences, and settings
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import {
  IDatingProfile,
  DatingPhoto,
  DatingPrompt,
  DatingBasics,
  DatingLifestyle,
  DatingPreferences,
  DatingSettings,
  DatingLocation,
  DatingStats,
  DatingBoost,
  Education,
  FrequencyOption,
  PetOption,
  ChildrenOption,
  GenderPreference,
  DEFAULT_MIN_AGE,
  DEFAULT_MAX_AGE,
  DEFAULT_MAX_DISTANCE,
} from '../dating.types.js';

// ==================== DOCUMENT INTERFACE ====================

export interface DatingProfileDocument extends Omit<IDatingProfile, '_id'>, Document {
  _id: Types.ObjectId;

  // Instance methods
  isBoostActive(): boolean;
  activateBoost(minutes: number): Promise<void>;
  updateLocation(longitude: number, latitude: number): Promise<void>;
  incrementStat(stat: keyof DatingStats, amount?: number): Promise<void>;
}

// ==================== STATIC METHODS INTERFACE ====================

export interface DatingProfileModel extends Model<DatingProfileDocument> {
  findByUserId(userId: string | Types.ObjectId): Promise<DatingProfileDocument | null>;
  findOrCreate(userId: string | Types.ObjectId): Promise<DatingProfileDocument>;
  findActiveProfiles(options: {
    excludeUserIds: (string | Types.ObjectId)[];
    genderPreference?: GenderPreference[];
    ageRange?: { min: number; max: number };
    maxDistance?: number;
    location?: { longitude: number; latitude: number };
    limit?: number;
    boostFirst?: boolean;
  }): Promise<DatingProfileDocument[]>;
  deactivateInactiveProfiles(daysInactive: number): Promise<number>;
}

// ==================== SUB-SCHEMAS ====================

const photoSchema = new Schema<DatingPhoto>(
  {
    url: { type: String, required: true },
    order: { type: Number, required: true },
    isMain: { type: Boolean, default: false },
  },
  { _id: false }
);

const promptSchema = new Schema<DatingPrompt>(
  {
    question: { type: String, required: true, maxlength: 200 },
    answer: { type: String, required: true, maxlength: 200 },
  },
  { _id: false }
);

const basicsSchema = new Schema<DatingBasics>(
  {
    height: Number,
    zodiac: String,
    education: {
      type: String,
      enum: ['high_school', 'bachelors', 'masters', 'phd', 'other'] as Education[],
    },
    work: String,
    company: String,
    livingIn: String,
    languages: [String],
    religion: String,
  },
  { _id: false }
);

const lifestyleSchema = new Schema<DatingLifestyle>(
  {
    smoking: {
      type: String,
      enum: ['never', 'sometimes', 'regularly'] as FrequencyOption[],
    },
    drinking: {
      type: String,
      enum: ['never', 'sometimes', 'regularly'] as FrequencyOption[],
    },
    workout: {
      type: String,
      enum: ['never', 'sometimes', 'regularly'] as FrequencyOption[],
    },
    pets: {
      type: String,
      enum: ['none', 'cat', 'dog', 'both', 'other'] as PetOption[],
    },
    children: {
      type: String,
      enum: ['none', 'have', 'want', 'dont_want'] as ChildrenOption[],
    },
  },
  { _id: false }
);

const preferencesSchema = new Schema<DatingPreferences>(
  {
    genderPreference: [{
      type: String,
      enum: ['male', 'female', 'other'] as GenderPreference[],
    }],
    ageRange: {
      min: { type: Number, default: DEFAULT_MIN_AGE },
      max: { type: Number, default: DEFAULT_MAX_AGE },
    },
    maxDistance: { type: Number, default: DEFAULT_MAX_DISTANCE },
    showMe: { type: Boolean, default: true },
  },
  { _id: false }
);

const settingsSchema = new Schema<DatingSettings>(
  {
    hideAge: { type: Boolean, default: false },
    hideDistance: { type: Boolean, default: false },
    incognitoMode: { type: Boolean, default: false },
  },
  { _id: false }
);

const locationSchema = new Schema<DatingLocation>(
  {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point',
    },
    coordinates: {
      type: [Number], // [longitude, latitude]
      required: true,
    },
    updatedAt: Date,
  },
  { _id: false }
);

const statsSchema = new Schema<DatingStats>(
  {
    likesReceived: { type: Number, default: 0 },
    likesSent: { type: Number, default: 0 },
    matchesCount: { type: Number, default: 0 },
    superLikesReceived: { type: Number, default: 0 },
  },
  { _id: false }
);

const boostSchema = new Schema<DatingBoost>(
  {
    isActive: { type: Boolean, default: false },
    expiresAt: Date,
  },
  { _id: false }
);

// ==================== MAIN SCHEMA ====================

const datingProfileSchema = new Schema<DatingProfileDocument, DatingProfileModel>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    photos: {
      type: [photoSchema],
      default: [],
    },
    bio: {
      type: String,
      maxlength: 500,
    },
    prompts: {
      type: [promptSchema],
      default: [],
    },
    basics: {
      type: basicsSchema,
      default: () => ({}),
    },
    lifestyle: {
      type: lifestyleSchema,
      default: () => ({}),
    },
    interests: {
      type: [String],
      default: [],
    },
    preferences: {
      type: preferencesSchema,
      default: () => ({
        genderPreference: [],
        ageRange: { min: DEFAULT_MIN_AGE, max: DEFAULT_MAX_AGE },
        maxDistance: DEFAULT_MAX_DISTANCE,
        showMe: true,
      }),
    },
    settings: {
      type: settingsSchema,
      default: () => ({
        hideAge: false,
        hideDistance: false,
        incognitoMode: false,
      }),
    },
    location: locationSchema,
    stats: {
      type: statsSchema,
      default: () => ({
        likesReceived: 0,
        likesSent: 0,
        matchesCount: 0,
        superLikesReceived: 0,
      }),
    },
    boost: {
      type: boostSchema,
      default: () => ({
        isActive: false,
      }),
    },
    photoVerified: {
      type: Boolean,
      default: false,
    },
    lastActiveAt: {
      type: Date,
      default: Date.now,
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
        return ret;
      },
    },
  }
);

// ==================== INDEXES ====================

// Primary lookup
datingProfileSchema.index({ userId: 1 }, { unique: true });

// Discover query with geospatial
datingProfileSchema.index({ isActive: 1, location: '2dsphere' });

// Boost priority
datingProfileSchema.index({
  isActive: 1,
  'preferences.showMe': 1,
  'boost.isActive': -1,
  lastActiveAt: -1,
});

// Gender preference filter
datingProfileSchema.index({
  isActive: 1,
  'preferences.genderPreference': 1,
});

// ==================== INSTANCE METHODS ====================

datingProfileSchema.methods.isBoostActive = function (): boolean {
  if (!this.boost.isActive) return false;
  if (!this.boost.expiresAt) return false;
  return this.boost.expiresAt > new Date();
};

datingProfileSchema.methods.activateBoost = async function (minutes: number): Promise<void> {
  this.boost.isActive = true;
  this.boost.expiresAt = new Date(Date.now() + minutes * 60 * 1000);
  await this.save();
};

datingProfileSchema.methods.updateLocation = async function (
  longitude: number,
  latitude: number
): Promise<void> {
  this.location = {
    type: 'Point',
    coordinates: [longitude, latitude],
    updatedAt: new Date(),
  };
  await this.save();
};

datingProfileSchema.methods.incrementStat = async function (
  stat: keyof DatingStats,
  amount = 1
): Promise<void> {
  this.stats[stat] = (this.stats[stat] || 0) + amount;
  await this.save();
};

// ==================== STATIC METHODS ====================

datingProfileSchema.statics.findByUserId = async function (
  userId: string | Types.ObjectId
): Promise<DatingProfileDocument | null> {
  return this.findOne({ userId: new Types.ObjectId(userId.toString()) });
};

datingProfileSchema.statics.findOrCreate = async function (
  userId: string | Types.ObjectId
): Promise<DatingProfileDocument> {
  const userObjectId = new Types.ObjectId(userId.toString());

  let profile = await this.findOne({ userId: userObjectId });

  if (!profile) {
    profile = await this.create({ userId: userObjectId });
  }

  return profile;
};

datingProfileSchema.statics.findActiveProfiles = async function (options: {
  excludeUserIds: (string | Types.ObjectId)[];
  genderPreference?: GenderPreference[];
  ageRange?: { min: number; max: number };
  maxDistance?: number;
  location?: { longitude: number; latitude: number };
  limit?: number;
  boostFirst?: boolean;
}): Promise<DatingProfileDocument[]> {
  const {
    excludeUserIds,
    genderPreference,
    maxDistance,
    location,
    limit = 10,
    boostFirst = true,
  } = options;

  const excludeIds = excludeUserIds.map((id) => new Types.ObjectId(id.toString()));

  const query: Record<string, unknown> = {
    isActive: true,
    'preferences.showMe': true,
    userId: { $nin: excludeIds },
    'photos.0': { $exists: true }, // Has at least one photo
  };

  // Gender filter (would be applied based on user's gender matching target preferences)
  // This is simplified - in production would need user's gender

  // Geospatial query for distance
  if (location && maxDistance) {
    query.location = {
      $nearSphere: {
        $geometry: {
          type: 'Point',
          coordinates: [location.longitude, location.latitude],
        },
        $maxDistance: maxDistance * 1000, // Convert km to meters
      },
    };
  }

  // Build sort
  const sort: { [key: string]: 1 | -1 } = {};
  if (boostFirst) {
    sort['boost.isActive'] = -1;
  }
  sort.lastActiveAt = -1;

  return this.find(query)
    .sort(sort)
    .limit(limit)
    .exec();
};

datingProfileSchema.statics.deactivateInactiveProfiles = async function (
  daysInactive: number
): Promise<number> {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysInactive);

  const result = await this.updateMany(
    {
      isActive: true,
      lastActiveAt: { $lt: cutoffDate },
    },
    {
      $set: { isActive: false },
    }
  );

  return result.modifiedCount;
};

// ==================== MIDDLEWARE ====================

// Update lastActiveAt on save
datingProfileSchema.pre('save', function (next) {
  if (this.isModified() && !this.isNew) {
    this.lastActiveAt = new Date();
  }
  next();
});

// Expire boost
datingProfileSchema.pre('find', function () {
  // Auto-expire boosts in queries
  this.where({
    $or: [
      { 'boost.isActive': false },
      { 'boost.expiresAt': { $gt: new Date() } },
      { 'boost.expiresAt': { $exists: false } },
    ],
  });
});

// ==================== MODEL ====================

export const DatingProfile = mongoose.model<DatingProfileDocument, DatingProfileModel>(
  'DatingProfile',
  datingProfileSchema
);
