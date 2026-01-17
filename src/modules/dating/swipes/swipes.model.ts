// backend/src/modules/dating/swipes/swipes.model.ts

/**
 * Swipes Mongoose Model
 * Track like, pass, and superlike actions between users
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import { ISwipe, SwipeAction } from '../dating.types.js';

// ==================== DOCUMENT INTERFACE ====================

export interface SwipeDocument extends Omit<ISwipe, '_id'>, Document {
  _id: Types.ObjectId;
}

// ==================== STATIC METHODS INTERFACE ====================

export interface SwipeModel extends Model<SwipeDocument> {
  findSwipe(
    swiperId: string | Types.ObjectId,
    targetId: string | Types.ObjectId
  ): Promise<SwipeDocument | null>;

  hasUserSwiped(
    swiperId: string | Types.ObjectId,
    targetId: string | Types.ObjectId
  ): Promise<boolean>;

  getSwipedUserIds(
    swiperId: string | Types.ObjectId,
    action?: SwipeAction
  ): Promise<Types.ObjectId[]>;

  getUsersWhoLiked(
    targetId: string | Types.ObjectId,
    options?: {
      includeSuperlikes?: boolean;
      excludeMatched?: boolean;
      matchedUserIds?: (string | Types.ObjectId)[];
      limit?: number;
      cursor?: string;
    }
  ): Promise<SwipeDocument[]>;

  getDailySwipeCount(
    swiperId: string | Types.ObjectId,
    action?: SwipeAction
  ): Promise<number>;

  checkMutualLike(
    userId1: string | Types.ObjectId,
    userId2: string | Types.ObjectId
  ): Promise<boolean>;

  cleanupOldPasses(daysOld: number): Promise<number>;
}

// ==================== SCHEMA ====================

const swipeSchema = new Schema<SwipeDocument, SwipeModel>(
  {
    swiperId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    targetId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    action: {
      type: String,
      enum: ['like', 'pass', 'superlike'] as SwipeAction[],
      required: true,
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

// Unique swipe per pair
swipeSchema.index({ swiperId: 1, targetId: 1 }, { unique: true });

// "Who liked me" query
swipeSchema.index({ targetId: 1, action: 1, createdAt: -1 });

// User's swipe history
swipeSchema.index({ swiperId: 1, createdAt: -1 });

// Daily count
swipeSchema.index({ swiperId: 1, action: 1, createdAt: -1 });

// ==================== STATIC METHODS ====================

swipeSchema.statics.findSwipe = async function (
  swiperId: string | Types.ObjectId,
  targetId: string | Types.ObjectId
): Promise<SwipeDocument | null> {
  return this.findOne({
    swiperId: new Types.ObjectId(swiperId.toString()),
    targetId: new Types.ObjectId(targetId.toString()),
  });
};

swipeSchema.statics.hasUserSwiped = async function (
  swiperId: string | Types.ObjectId,
  targetId: string | Types.ObjectId
): Promise<boolean> {
  const count = await this.countDocuments({
    swiperId: new Types.ObjectId(swiperId.toString()),
    targetId: new Types.ObjectId(targetId.toString()),
  });
  return count > 0;
};

swipeSchema.statics.getSwipedUserIds = async function (
  swiperId: string | Types.ObjectId,
  action?: SwipeAction
): Promise<Types.ObjectId[]> {
  const query: Record<string, unknown> = {
    swiperId: new Types.ObjectId(swiperId.toString()),
  };

  if (action) {
    query.action = action;
  }

  const swipes = await this.find(query).select('targetId').lean();
  return swipes.map((s) => s.targetId);
};

swipeSchema.statics.getUsersWhoLiked = async function (
  targetId: string | Types.ObjectId,
  options: {
    includeSuperlikes?: boolean;
    excludeMatched?: boolean;
    matchedUserIds?: (string | Types.ObjectId)[];
    limit?: number;
    cursor?: string;
  } = {}
): Promise<SwipeDocument[]> {
  const {
    includeSuperlikes = true,
    excludeMatched = true,
    matchedUserIds = [],
    limit = 20,
    cursor,
  } = options;

  const actions: SwipeAction[] = includeSuperlikes ? ['like', 'superlike'] : ['like'];

  const query: Record<string, unknown> = {
    targetId: new Types.ObjectId(targetId.toString()),
    action: { $in: actions },
  };

  // Exclude already matched users
  if (excludeMatched && matchedUserIds.length > 0) {
    query.swiperId = {
      $nin: matchedUserIds.map((id) => new Types.ObjectId(id.toString())),
    };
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

swipeSchema.statics.getDailySwipeCount = async function (
  swiperId: string | Types.ObjectId,
  action?: SwipeAction
): Promise<number> {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const query: Record<string, unknown> = {
    swiperId: new Types.ObjectId(swiperId.toString()),
    createdAt: { $gte: startOfDay },
  };

  if (action) {
    query.action = action;
  }

  return this.countDocuments(query);
};

swipeSchema.statics.checkMutualLike = async function (
  userId1: string | Types.ObjectId,
  userId2: string | Types.ObjectId
): Promise<boolean> {
  const id1 = new Types.ObjectId(userId1.toString());
  const id2 = new Types.ObjectId(userId2.toString());

  const [swipe1, swipe2] = await Promise.all([
    this.findOne({
      swiperId: id1,
      targetId: id2,
      action: { $in: ['like', 'superlike'] },
    }),
    this.findOne({
      swiperId: id2,
      targetId: id1,
      action: { $in: ['like', 'superlike'] },
    }),
  ]);

  return !!(swipe1 && swipe2);
};

swipeSchema.statics.cleanupOldPasses = async function (daysOld: number): Promise<number> {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysOld);

  // Only cleanup passes (allow re-seeing passed profiles after some time)
  const result = await this.deleteMany({
    action: 'pass',
    createdAt: { $lt: cutoffDate },
  });

  return result.deletedCount;
};

// ==================== MODEL ====================

export const Swipe = mongoose.model<SwipeDocument, SwipeModel>('Swipe', swipeSchema);
