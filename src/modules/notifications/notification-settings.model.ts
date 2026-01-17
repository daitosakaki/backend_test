// backend/src/modules/notifications/notification-settings.model.ts

/**
 * Notification Settings Mongoose Model
 * User notification preferences
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import {
  INotificationSettings,
  ChannelSettings,
  SocialNotificationSettings,
  MessageNotificationSettings,
  DisplaySettings,
  QuietHoursSettings,
} from './notifications.types.js';

// ==================== DOCUMENT INTERFACE ====================

export interface NotificationSettingsDocument extends Omit<INotificationSettings, '_id'>, Document {
  _id: Types.ObjectId;
}

// ==================== STATIC METHODS INTERFACE ====================

export interface NotificationSettingsModel extends Model<NotificationSettingsDocument> {
  findOrCreate(userId: string | Types.ObjectId): Promise<NotificationSettingsDocument>;
  shouldSendNotification(
    userId: string | Types.ObjectId,
    type: string,
    channel: 'push' | 'email' | 'sms'
  ): Promise<boolean>;
  isInQuietHours(userId: string | Types.ObjectId): Promise<boolean>;
}

// ==================== SUB-SCHEMAS ====================

const channelSettingsSchema = new Schema<ChannelSettings>(
  {
    push: { type: Boolean, default: true },
    email: { type: Boolean, default: true },
    sms: { type: Boolean, default: false },
  },
  { _id: false }
);

const socialNotificationSettingsSchema = new Schema<SocialNotificationSettings>(
  {
    likes: { type: Boolean, default: true },
    comments: { type: Boolean, default: true },
    mentions: { type: Boolean, default: true },
    follows: { type: Boolean, default: true },
    reposts: { type: Boolean, default: true },
    quotes: { type: Boolean, default: true },
  },
  { _id: false }
);

const messageNotificationSettingsSchema = new Schema<MessageNotificationSettings>(
  {
    directMessages: { type: Boolean, default: true },
    groupMessages: { type: Boolean, default: true },
    messageRequests: { type: Boolean, default: true },
  },
  { _id: false }
);

const displaySettingsSchema = new Schema<DisplaySettings>(
  {
    sound: { type: Boolean, default: true },
    vibration: { type: Boolean, default: true },
    showPreview: { type: Boolean, default: true },
    badgeCount: { type: Boolean, default: true },
  },
  { _id: false }
);

const quietHoursSettingsSchema = new Schema<QuietHoursSettings>(
  {
    enabled: { type: Boolean, default: false },
    startTime: String, // "23:00"
    endTime: String, // "07:00"
  },
  { _id: false }
);

// ==================== MAIN SCHEMA ====================

const notificationSettingsSchema = new Schema<
  NotificationSettingsDocument,
  NotificationSettingsModel
>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    channels: {
      type: channelSettingsSchema,
      default: () => ({
        push: true,
        email: true,
        sms: false,
      }),
    },
    social: {
      type: socialNotificationSettingsSchema,
      default: () => ({
        likes: true,
        comments: true,
        mentions: true,
        follows: true,
        reposts: true,
        quotes: true,
      }),
    },
    messages: {
      type: messageNotificationSettingsSchema,
      default: () => ({
        directMessages: true,
        groupMessages: true,
        messageRequests: true,
      }),
    },
    display: {
      type: displaySettingsSchema,
      default: () => ({
        sound: true,
        vibration: true,
        showPreview: true,
        badgeCount: true,
      }),
    },
    quietHours: {
      type: quietHoursSettingsSchema,
      default: () => ({
        enabled: false,
      }),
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
        return ret;
      },
    },
  }
);

// ==================== INDEXES ====================

notificationSettingsSchema.index({ userId: 1 }, { unique: true });

// ==================== STATIC METHODS ====================

notificationSettingsSchema.statics.findOrCreate = async function (
  userId: string | Types.ObjectId
): Promise<NotificationSettingsDocument> {
  const userObjectId = new Types.ObjectId(userId.toString());

  let settings = await this.findOne({ userId: userObjectId });

  if (!settings) {
    settings = await this.create({ userId: userObjectId });
  }

  return settings;
};

notificationSettingsSchema.statics.shouldSendNotification = async function (
  userId: string | Types.ObjectId,
  type: string,
  channel: 'push' | 'email' | 'sms'
): Promise<boolean> {
  const settings = await this.findOrCreate(userId);

  // Check if channel is enabled
  if (!settings.channels[channel]) {
    return false;
  }

  // Check quiet hours for push notifications
  if (channel === 'push') {
    const inQuietHours = await this.isInQuietHours(userId);
    if (inQuietHours) {
      return false;
    }
  }

  // Check type-specific settings
  const socialTypes = ['like', 'comment', 'reply', 'mention', 'repost', 'quote', 'follow'];
  const messageTypes = ['message'];

  if (socialTypes.includes(type)) {
    const settingKey = type === 'follow' ? 'follows' : type === 'mention' ? 'mentions' : `${type}s`;
    return settings.social[settingKey as keyof SocialNotificationSettings] ?? true;
  }

  if (messageTypes.includes(type)) {
    return settings.messages.directMessages;
  }

  // Default: allow notification
  return true;
};

notificationSettingsSchema.statics.isInQuietHours = async function (
  userId: string | Types.ObjectId
): Promise<boolean> {
  const settings = await this.findOrCreate(userId);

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

  // Normal range
  return currentTime >= startTime && currentTime < endTime;
};

// ==================== MODEL ====================

export const NotificationSettings = mongoose.model<
  NotificationSettingsDocument,
  NotificationSettingsModel
>('NotificationSettings', notificationSettingsSchema);
