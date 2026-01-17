// backend/src/modules/media/media.model.ts

/**
 * Media Mongoose Model
 * File storage and processing tracking
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import {
  IMedia,
  MediaType,
  MediaStatus,
  MediaMetadata,
  MediaVariant,
} from './media.types.js';

// ==================== DOCUMENT INTERFACE ====================

export interface MediaDocument extends Omit<IMedia, '_id'>, Document {
  _id: Types.ObjectId;

  // Instance methods
  markAsReady(url: string, thumbnailUrl?: string): Promise<void>;
  markAsFailed(error: string): Promise<void>;
}

// ==================== STATIC METHODS INTERFACE ====================

export interface MediaModel extends Model<MediaDocument> {
  findByUser(
    userId: string | Types.ObjectId,
    options?: {
      limit?: number;
      cursor?: string;
      type?: MediaType;
      status?: MediaStatus;
    }
  ): Promise<MediaDocument[]>;

  findUnprocessed(limit?: number): Promise<MediaDocument[]>;

  validateOwnership(
    mediaIds: (string | Types.ObjectId)[],
    userId: string | Types.ObjectId
  ): Promise<boolean>;

  cleanupUnused(olderThanDays: number): Promise<number>;

  cleanupFailed(olderThanDays: number): Promise<number>;
}

// ==================== SUB-SCHEMAS ====================

const metadataSchema = new Schema<MediaMetadata>(
  {
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    width: Number,
    height: Number,
    duration: Number,
    blurhash: String,
    aspectRatio: Number,
    format: String,
    codec: String,
    bitrate: Number,
    frameRate: Number,
  },
  { _id: false }
);

const variantSchema = new Schema<MediaVariant>(
  {
    quality: { type: String, required: true },
    url: { type: String, required: true },
    width: Number,
    height: Number,
    size: Number,
  },
  { _id: false }
);

const usedInSchema = new Schema(
  {
    type: {
      type: String,
      enum: ['post', 'message', 'profile', 'listing'],
      required: true,
    },
    id: {
      type: Schema.Types.ObjectId,
      required: true,
    },
  },
  { _id: false }
);

// ==================== MAIN SCHEMA ====================

const mediaSchema = new Schema<MediaDocument, MediaModel>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['image', 'video', 'voice', 'file'] as MediaType[],
      required: true,
    },
    status: {
      type: String,
      enum: ['uploading', 'processing', 'ready', 'failed'] as MediaStatus[],
      default: 'uploading',
    },

    // Original file
    originalUrl: {
      type: String,
      required: true,
    },
    originalFilename: {
      type: String,
      required: true,
    },

    // Processed files
    url: String,
    thumbnailUrl: String,
    variants: [variantSchema],

    // Metadata
    metadata: {
      type: metadataSchema,
      required: true,
    },

    // Processing
    processingError: String,
    processingAttempts: {
      type: Number,
      default: 0,
    },
    processedAt: Date,

    // Usage tracking
    usedIn: usedInSchema,

    // TTL for unused uploads
    expiresAt: {
      type: Date,
      index: { expireAfterSeconds: 0 },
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
        delete ret.originalUrl;
        delete ret.originalFilename;
        delete ret.processingError;
        delete ret.processingAttempts;
        delete ret.usedIn;
        delete ret.expiresAt;
        return ret;
      },
    },
  }
);

// ==================== INDEXES ====================

// User's media
mediaSchema.index({ userId: 1, createdAt: -1 });

// Filter by type and status
mediaSchema.index({ userId: 1, type: 1, status: 1 });

// Unprocessed media for worker
mediaSchema.index({ status: 1, createdAt: 1 });

// Usage tracking
mediaSchema.index({ 'usedIn.type': 1, 'usedIn.id': 1 });

// ==================== INSTANCE METHODS ====================

mediaSchema.methods.markAsReady = async function (
  url: string,
  thumbnailUrl?: string
): Promise<void> {
  this.status = 'ready';
  this.url = url;
  if (thumbnailUrl) {
    this.thumbnailUrl = thumbnailUrl;
  }
  this.processedAt = new Date();
  this.expiresAt = undefined; // Clear TTL when ready
  await this.save();
};

mediaSchema.methods.markAsFailed = async function (error: string): Promise<void> {
  this.status = 'failed';
  this.processingError = error;
  this.processingAttempts += 1;
  await this.save();
};

// ==================== STATIC METHODS ====================

mediaSchema.statics.findByUser = async function (
  userId: string | Types.ObjectId,
  options: {
    limit?: number;
    cursor?: string;
    type?: MediaType;
    status?: MediaStatus;
  } = {}
): Promise<MediaDocument[]> {
  const { limit = 20, cursor, type, status } = options;
  const userObjectId = new Types.ObjectId(userId.toString());

  const query: Record<string, unknown> = {
    userId: userObjectId,
  };

  if (type) {
    query.type = type;
  }

  if (status) {
    query.status = status;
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

mediaSchema.statics.findUnprocessed = async function (
  limit = 10
): Promise<MediaDocument[]> {
  return this.find({
    status: { $in: ['uploading', 'processing'] },
    processingAttempts: { $lt: 3 },
  })
    .sort({ createdAt: 1 })
    .limit(limit)
    .exec();
};

mediaSchema.statics.validateOwnership = async function (
  mediaIds: (string | Types.ObjectId)[],
  userId: string | Types.ObjectId
): Promise<boolean> {
  const userObjectId = new Types.ObjectId(userId.toString());
  const objectIds = mediaIds.map((id) => new Types.ObjectId(id.toString()));

  const count = await this.countDocuments({
    _id: { $in: objectIds },
    userId: userObjectId,
  });

  return count === mediaIds.length;
};

mediaSchema.statics.cleanupUnused = async function (
  olderThanDays: number
): Promise<number> {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

  const result = await this.deleteMany({
    usedIn: { $exists: false },
    createdAt: { $lt: cutoffDate },
  });

  return result.deletedCount;
};

mediaSchema.statics.cleanupFailed = async function (
  olderThanDays: number
): Promise<number> {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

  const result = await this.deleteMany({
    status: 'failed',
    createdAt: { $lt: cutoffDate },
  });

  return result.deletedCount;
};

// ==================== MIDDLEWARE ====================

// Set expiration for new uploads (24 hours if not used)
mediaSchema.pre('save', function (next) {
  if (this.isNew && !this.usedIn) {
    this.expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  }
  next();
});

// ==================== MODEL ====================

export const Media = mongoose.model<MediaDocument, MediaModel>('Media', mediaSchema);
