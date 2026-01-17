// backend/src/modules/users/user-keys.model.ts

/**
 * User Keys Model
 * Stores public keys for E2EE (End-to-End Encryption)
 * Supports multi-device key management
 */

import mongoose, { Document, Schema, Types } from 'mongoose';

// ==================== INTERFACES ====================

export interface IUserKey {
  userId: Types.ObjectId;
  publicKey: string; // Base64 encoded X25519 public key
  deviceId: string;
  deviceName?: string;
  platform?: 'ios' | 'android' | 'web';
  isActive: boolean;
  lastUsedAt?: Date;
  createdAt: Date;
}

export interface UserKeyDocument extends IUserKey, Document {
  id: string;
}

// ==================== SCHEMA ====================

const userKeySchema = new Schema<UserKeyDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    publicKey: {
      type: String,
      required: true,
      maxlength: 1000,
    },
    deviceId: {
      type: String,
      required: true,
    },
    deviceName: {
      type: String,
      maxlength: 100,
    },
    platform: {
      type: String,
      enum: ['ios', 'android', 'web'],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastUsedAt: Date,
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

userKeySchema.index({ userId: 1 });
userKeySchema.index({ userId: 1, deviceId: 1 }, { unique: true });
userKeySchema.index({ userId: 1, isActive: 1 });

// ==================== STATIC METHODS ====================

userKeySchema.statics.findByUserId = function (userId: string, activeOnly = true) {
  const query: Record<string, any> = { userId };
  if (activeOnly) {
    query.isActive = true;
  }
  return this.find(query).sort({ createdAt: -1 });
};

userKeySchema.statics.findByUserAndDevice = function (userId: string, deviceId: string) {
  return this.findOne({ userId, deviceId });
};

userKeySchema.statics.upsertKey = async function (
  userId: string,
  deviceId: string,
  publicKey: string,
  deviceName?: string,
  platform?: 'ios' | 'android' | 'web'
) {
  return this.findOneAndUpdate(
    { userId, deviceId },
    {
      $set: {
        publicKey,
        deviceName,
        platform,
        isActive: true,
        lastUsedAt: new Date(),
      },
    },
    { upsert: true, new: true }
  );
};

userKeySchema.statics.deactivateDevice = function (userId: string, deviceId: string) {
  return this.updateOne({ userId, deviceId }, { $set: { isActive: false } });
};

userKeySchema.statics.deactivateAllDevices = function (userId: string) {
  return this.updateMany({ userId }, { $set: { isActive: false } });
};

userKeySchema.statics.updateLastUsed = function (userId: string, deviceId: string) {
  return this.updateOne({ userId, deviceId }, { $set: { lastUsedAt: new Date() } });
};

// ==================== MODEL ====================

export const UserKey = mongoose.model<UserKeyDocument>('UserKey', userKeySchema);
