// backend/src/modules/users/users.model.ts

/**
 * User Model
 * Main user collection for the application
 */

import mongoose, { Document, Schema, Model } from 'mongoose';

// ==================== INTERFACES ====================

export interface IUserStats {
  postsCount: number;
  followersCount: number;
  followingCount: number;
  likesCount: number;
}

export interface IUserSubscription {
  plan: 'free' | 'premium' | 'business';
  expiresAt?: Date;
  subscribedAt?: Date;
}

export interface IUserVerification {
  email: boolean;
  phone: boolean;
  identity: boolean;
}

export interface IUserOAuth {
  google?: string;
  apple?: string;
}

export interface IFCMToken {
  token: string;
  deviceId: string;
  platform: 'ios' | 'android' | 'web';
  createdAt: Date;
}

export interface IUserModules {
  dating: boolean;
  listings: boolean;
}

export interface IUser {
  username: string;
  email: string;
  phone?: string;
  passwordHash: string;
  displayName: string;
  avatar?: string;
  coverImage?: string;
  bio?: string;
  website?: string;
  birthDate?: Date;
  gender?: 'male' | 'female' | 'other' | 'prefer_not_to_say';
  isPrivate: boolean;
  isVerified: boolean;
  role: 'user' | 'admin' | 'superadmin';
  stats: IUserStats;
  subscription: IUserSubscription;
  status: 'active' | 'suspended' | 'banned' | 'deleted';
  banReason?: string;
  suspendedUntil?: Date;
  lastSeenAt?: Date;
  oauth: IUserOAuth;
  verification: IUserVerification;
  fcmTokens: IFCMToken[];
  modules: IUserModules;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserDocument extends IUser, Document {
  id: string;
}

export interface UserModel extends Model<UserDocument> {
  findByUsername(username: string): Promise<UserDocument | null>;
  findByEmail(email: string): Promise<UserDocument | null>;
  searchUsers(query: string, limit?: number): Promise<UserDocument[]>;
}

// ==================== SCHEMA ====================

const fcmTokenSchema = new Schema<IFCMToken>(
  {
    token: { type: String, required: true },
    deviceId: { type: String, required: true },
    platform: {
      type: String,
      enum: ['ios', 'android', 'web'],
      required: true,
    },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const userSchema = new Schema<UserDocument, UserModel>(
  {
    // ========== IDENTITY ==========
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      minlength: 3,
      maxlength: 20,
      match: /^[a-z0-9_]+$/,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      unique: true,
      sparse: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },

    // ========== PROFILE ==========
    displayName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },
    avatar: String,
    coverImage: String,
    bio: {
      type: String,
      maxlength: 500,
    },
    website: String,
    birthDate: {
      type: Date,
      select: false,
    },
    gender: {
      type: String,
      enum: ['male', 'female', 'other', 'prefer_not_to_say'],
    },

    // ========== FLAGS ==========
    isPrivate: {
      type: Boolean,
      default: false,
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    role: {
      type: String,
      enum: ['user', 'admin', 'superadmin'],
      default: 'user',
    },

    // ========== STATS (Denormalized) ==========
    stats: {
      postsCount: { type: Number, default: 0 },
      followersCount: { type: Number, default: 0 },
      followingCount: { type: Number, default: 0 },
      likesCount: { type: Number, default: 0 },
    },

    // ========== SUBSCRIPTION ==========
    subscription: {
      plan: {
        type: String,
        enum: ['free', 'premium', 'business'],
        default: 'free',
      },
      expiresAt: Date,
      subscribedAt: Date,
    },

    // ========== STATUS ==========
    status: {
      type: String,
      enum: ['active', 'suspended', 'banned', 'deleted'],
      default: 'active',
    },
    banReason: String,
    suspendedUntil: Date,
    lastSeenAt: Date,

    // ========== AUTH ==========
    oauth: {
      google: { type: String, sparse: true },
      apple: { type: String, sparse: true },
    },

    // ========== VERIFICATION ==========
    verification: {
      email: { type: Boolean, default: false },
      phone: { type: Boolean, default: false },
      identity: { type: Boolean, default: false },
    },

    // ========== DEVICES ==========
    fcmTokens: [fcmTokenSchema],

    // ========== MODULES ==========
    modules: {
      dating: { type: Boolean, default: false },
      listings: { type: Boolean, default: false },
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
        delete ret.passwordHash;
        return ret;
      },
    },
    toObject: {
      virtuals: true,
    },
  }
);

// ==================== INDEXES ====================

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ username: 1 }, { unique: true });
userSchema.index({ phone: 1 }, { unique: true, sparse: true });
userSchema.index({ 'oauth.google': 1 }, { sparse: true });
userSchema.index({ 'oauth.apple': 1 }, { sparse: true });
userSchema.index({ status: 1, createdAt: -1 });
userSchema.index({ displayName: 'text', username: 'text' });

// ==================== STATIC METHODS ====================

userSchema.statics.findByUsername = function (username: string) {
  return this.findOne({ username: username.toLowerCase() });
};

userSchema.statics.findByEmail = function (email: string) {
  return this.findOne({ email: email.toLowerCase() });
};

userSchema.statics.searchUsers = function (query: string, limit = 20) {
  return this.find(
    {
      $text: { $search: query },
      status: 'active',
    },
    {
      score: { $meta: 'textScore' },
    }
  )
    .sort({ score: { $meta: 'textScore' } })
    .limit(limit)
    .select('username displayName avatar isVerified');
};

// ==================== INSTANCE METHODS ====================

userSchema.methods.isPremium = function (): boolean {
  return (
    this.subscription.plan !== 'free' &&
    this.subscription.expiresAt &&
    this.subscription.expiresAt > new Date()
  );
};

// ==================== HOOKS ====================

userSchema.pre('save', function (next) {
  this.updatedAt = new Date();
  next();
});

// ==================== MODEL ====================

export const User = mongoose.model<UserDocument, UserModel>('User', userSchema);
