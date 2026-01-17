// backend/src/modules/messaging/settings/messaging-settings.model.ts

/**
 * Messaging Settings Mongoose Model
 * User preferences for messaging
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import {
  IMessagingSettings,
  MediaAutoDownload,
  AutoDeleteMessages,
  QuietHours,
} from '../messaging.types.js';

// ==================== DOCUMENT INTERFACE ====================

export interface MessagingSettingsDocument extends Omit<IMessagingSettings, '_id'>, Document {
  _id: Types.ObjectId;
}

// ==================== STATIC METHODS INTERFACE ====================

export interface MessagingSettingsModel extends Model<MessagingSettingsDocument> {
  findOrCreate(userId: string | Types.ObjectId): Promise<MessagingSettingsDocument>;
  isBlocked(
    userId: string | Types.ObjectId,
    targetUserId: string | Types.ObjectId
  ): Promise<boolean>;
  blockUser(
    userId: string | Types.ObjectId,
    targetUserId: string | Types.ObjectId
  ): Promise<void>;
  unblockUser(
    userId: string | Types.ObjectId,
    targetUserId: string | Types.ObjectId
  ): Promise<void>;
  getBlockedUsers(userId: string | Types.ObjectId): Promise<Types.ObjectId[]>;
}

// ==================== SUB-SCHEMAS ====================

const quietHoursSchema = new Schema<QuietHours>(
  {
    enabled: {
      type: Boolean,
      default: false,
    },
    startTime: String, // "23:00"
    endTime: String, // "07:00"
  },
  { _id: false }
);

// ==================== MAIN SCHEMA ====================

const messagingSettingsSchema = new Schema<MessagingSettingsDocument, MessagingSettingsModel>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    showOnlineStatus: {
      type: Boolean,
      default: true,
    },
    showLastSeen: {
      type: Boolean,
      default: true,
    },
    showTypingIndicator: {
      type: Boolean,
      default: true,
    },
    showReadReceipts: {
      type: Boolean,
      default: true,
    },
    mediaAutoDownload: {
      type: String,
      enum: ['always', 'wifi', 'never'] as MediaAutoDownload[],
      default: 'wifi',
    },
    autoDeleteMessages: {
      type: String,
      enum: ['off', '24h', '7d', '30d'] as AutoDeleteMessages[],
      default: 'off',
    },
    quietHours: {
      type: quietHoursSchema,
      default: () => ({
        enabled: false,
      }),
    },
    blockedUsers: [{
      type: Schema.Types.ObjectId,
      ref: 'User',
    }],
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
        delete ret.blockedUsers; // Don't expose in regular responses
        return ret;
      },
    },
  }
);

// ==================== INDEXES ====================

// Primary lookup
messagingSettingsSchema.index({ userId: 1 }, { unique: true });

// Blocked users lookup
messagingSettingsSchema.index({ blockedUsers: 1 }, { sparse: true });

// ==================== STATIC METHODS ====================

messagingSettingsSchema.statics.findOrCreate = async function (
  userId: string | Types.ObjectId
): Promise<MessagingSettingsDocument> {
  const userObjectId = new Types.ObjectId(userId.toString());

  let settings = await this.findOne({ userId: userObjectId });

  if (!settings) {
    settings = await this.create({ userId: userObjectId });
  }

  return settings;
};

messagingSettingsSchema.statics.isBlocked = async function (
  userId: string | Types.ObjectId,
  targetUserId: string | Types.ObjectId
): Promise<boolean> {
  const userObjectId = new Types.ObjectId(userId.toString());
  const targetObjectId = new Types.ObjectId(targetUserId.toString());

  const settings = await this.findOne({
    userId: userObjectId,
    blockedUsers: targetObjectId,
  });

  return !!settings;
};

messagingSettingsSchema.statics.blockUser = async function (
  userId: string | Types.ObjectId,
  targetUserId: string | Types.ObjectId
): Promise<void> {
  const userObjectId = new Types.ObjectId(userId.toString());
  const targetObjectId = new Types.ObjectId(targetUserId.toString());

  await this.updateOne(
    { userId: userObjectId },
    { $addToSet: { blockedUsers: targetObjectId } },
    { upsert: true }
  );
};

messagingSettingsSchema.statics.unblockUser = async function (
  userId: string | Types.ObjectId,
  targetUserId: string | Types.ObjectId
): Promise<void> {
  const userObjectId = new Types.ObjectId(userId.toString());
  const targetObjectId = new Types.ObjectId(targetUserId.toString());

  await this.updateOne(
    { userId: userObjectId },
    { $pull: { blockedUsers: targetObjectId } }
  );
};

messagingSettingsSchema.statics.getBlockedUsers = async function (
  userId: string | Types.ObjectId
): Promise<Types.ObjectId[]> {
  const settings = await this.findOne({
    userId: new Types.ObjectId(userId.toString()),
  }).select('blockedUsers');

  return settings?.blockedUsers || [];
};

// ==================== MODEL ====================

export const MessagingSettings = mongoose.model<
  MessagingSettingsDocument,
  MessagingSettingsModel
>('MessagingSettings', messagingSettingsSchema);
