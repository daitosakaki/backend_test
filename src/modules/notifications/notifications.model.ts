// backend/src/modules/notifications/notifications.model.ts

/**
 * Notification Mongoose Model
 * In-app and push notifications storage
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import {
  INotification,
  NotificationType,
  NotificationChannel,
  NotificationActor,
  NotificationTarget,
  NotificationContent,
  NotificationTargetType,
  NotificationData,
} from './notifications.types.js';

// ==================== DOCUMENT INTERFACE ====================

export interface NotificationDocument extends Omit<INotification, '_id'>, Document {
  _id: Types.ObjectId;

  // Instance methods
  markAsRead(): Promise<void>;
}

// ==================== STATIC METHODS INTERFACE ====================

export interface NotificationModel extends Model<NotificationDocument> {
  findByUser(
    userId: string | Types.ObjectId,
    options?: {
      limit?: number;
      cursor?: string;
      type?: NotificationType;
      unreadOnly?: boolean;
    }
  ): Promise<NotificationDocument[]>;

  getUnreadCount(userId: string | Types.ObjectId): Promise<number>;

  markManyAsRead(
    userId: string | Types.ObjectId,
    notificationIds?: (string | Types.ObjectId)[]
  ): Promise<number>;

  markAllAsRead(userId: string | Types.ObjectId): Promise<number>;

  deleteOld(daysOld: number): Promise<number>;
}

// ==================== SUB-SCHEMAS ====================

const actorSchema = new Schema<NotificationActor>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    username: String,
    displayName: String,
    avatar: String,
  },
  { _id: false }
);

const targetSchema = new Schema<NotificationTarget>(
  {
    type: {
      type: String,
      enum: ['post', 'comment', 'user', 'conversation', 'system'] as NotificationTargetType[],
      required: true,
    },
    id: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    preview: {
      type: String,
      maxlength: 200,
    },
  },
  { _id: false }
);

const contentSchema = new Schema<NotificationContent>(
  {
    title: {
      type: String,
      required: true,
      maxlength: 100,
    },
    body: {
      type: String,
      required: true,
      maxlength: 500,
    },
    imageUrl: String,
  },
  { _id: false }
);

// ==================== MAIN SCHEMA ====================

const notificationSchema = new Schema<NotificationDocument, NotificationModel>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: [
        'like',
        'comment',
        'reply',
        'mention',
        'repost',
        'quote',
        'follow',
        'follow_request',
        'follow_accepted',
        'message',
        'welcome',
        'account',
        'security',
        'admin_warning',
        'admin_action',
      ] as NotificationType[],
      required: true,
    },
    actor: actorSchema,
    target: targetSchema,
    content: {
      type: contentSchema,
      required: true,
    },
    data: {
      type: Schema.Types.Mixed,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    readAt: Date,
    channels: [{
      type: String,
      enum: ['push', 'email', 'sms', 'in_app'] as NotificationChannel[],
    }],
    expiresAt: {
      type: Date,
      index: { expireAfterSeconds: 0 }, // TTL index
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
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

// User's notifications (primary query)
notificationSchema.index({ userId: 1, createdAt: -1 });

// User's unread notifications
notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

// Filter by type
notificationSchema.index({ userId: 1, type: 1, createdAt: -1 });

// Cleanup old notifications (90 days)
notificationSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 90 * 24 * 60 * 60 }
);

// ==================== INSTANCE METHODS ====================

notificationSchema.methods.markAsRead = async function (): Promise<void> {
  if (!this.isRead) {
    this.isRead = true;
    this.readAt = new Date();
    await this.save();
  }
};

// ==================== STATIC METHODS ====================

notificationSchema.statics.findByUser = async function (
  userId: string | Types.ObjectId,
  options: {
    limit?: number;
    cursor?: string;
    type?: NotificationType;
    unreadOnly?: boolean;
  } = {}
): Promise<NotificationDocument[]> {
  const { limit = 20, cursor, type, unreadOnly } = options;
  const userObjectId = new Types.ObjectId(userId.toString());

  const query: Record<string, unknown> = {
    userId: userObjectId,
  };

  // Filter by type
  if (type) {
    query.type = type;
  }

  // Unread only filter
  if (unreadOnly) {
    query.isRead = false;
  }

  // Cursor pagination
  if (cursor) {
    try {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
      query.createdAt = { $lt: new Date(decoded.createdAt) };
    } catch {
      // Invalid cursor, ignore
    }
  }

  return this.find(query)
    .sort({ createdAt: -1 })
    .limit(limit + 1)
    .exec();
};

notificationSchema.statics.getUnreadCount = async function (
  userId: string | Types.ObjectId
): Promise<number> {
  return this.countDocuments({
    userId: new Types.ObjectId(userId.toString()),
    isRead: false,
  });
};

notificationSchema.statics.markManyAsRead = async function (
  userId: string | Types.ObjectId,
  notificationIds?: (string | Types.ObjectId)[]
): Promise<number> {
  const query: Record<string, unknown> = {
    userId: new Types.ObjectId(userId.toString()),
    isRead: false,
  };

  if (notificationIds && notificationIds.length > 0) {
    query._id = {
      $in: notificationIds.map((id) => new Types.ObjectId(id.toString())),
    };
  }

  const result = await this.updateMany(query, {
    $set: {
      isRead: true,
      readAt: new Date(),
    },
  });

  return result.modifiedCount;
};

notificationSchema.statics.markAllAsRead = async function (
  userId: string | Types.ObjectId
): Promise<number> {
  const result = await this.updateMany(
    {
      userId: new Types.ObjectId(userId.toString()),
      isRead: false,
    },
    {
      $set: {
        isRead: true,
        readAt: new Date(),
      },
    }
  );

  return result.modifiedCount;
};

notificationSchema.statics.deleteOld = async function (
  daysOld: number
): Promise<number> {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysOld);

  const result = await this.deleteMany({
    createdAt: { $lt: cutoffDate },
  });

  return result.deletedCount;
};

// ==================== MODEL ====================

export const Notification = mongoose.model<NotificationDocument, NotificationModel>(
  'Notification',
  notificationSchema
);
