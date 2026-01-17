// backend/src/modules/dating/matches/matches.model.ts

/**
 * Matches Mongoose Model
 * Track matches between users (mutual likes)
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import { IMatch, MatchStatus } from '../dating.types.js';

// ==================== DOCUMENT INTERFACE ====================

export interface MatchDocument extends Omit<IMatch, '_id'>, Document {
  _id: Types.ObjectId;

  // Instance methods
  unmatch(unmatchedByUserId: string | Types.ObjectId): Promise<void>;
  getOtherUserId(userId: string | Types.ObjectId): Types.ObjectId;
}

// ==================== STATIC METHODS INTERFACE ====================

export interface MatchModel extends Model<MatchDocument> {
  findMatch(
    userId1: string | Types.ObjectId,
    userId2: string | Types.ObjectId
  ): Promise<MatchDocument | null>;

  findByUsers(
    userId1: string | Types.ObjectId,
    userId2: string | Types.ObjectId
  ): Promise<MatchDocument | null>;

  createMatch(
    userId1: string | Types.ObjectId,
    userId2: string | Types.ObjectId,
    conversationId?: string | Types.ObjectId
  ): Promise<MatchDocument>;

  findUserMatches(
    userId: string | Types.ObjectId,
    options?: {
      status?: MatchStatus;
      limit?: number;
      cursor?: string;
    }
  ): Promise<MatchDocument[]>;

  getMatchedUserIds(userId: string | Types.ObjectId): Promise<Types.ObjectId[]>;

  isMatched(
    userId1: string | Types.ObjectId,
    userId2: string | Types.ObjectId
  ): Promise<boolean>;

  getMatchCount(userId: string | Types.ObjectId): Promise<number>;
}

// ==================== SCHEMA ====================

const matchSchema = new Schema<MatchDocument, MatchModel>(
  {
    users: {
      type: [{
        type: Schema.Types.ObjectId,
        ref: 'User',
      }],
      required: true,
      validate: {
        validator: function (v: Types.ObjectId[]) {
          return v.length === 2;
        },
        message: 'Match must have exactly 2 users',
      },
    },
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: 'Conversation',
    },
    status: {
      type: String,
      enum: ['active', 'unmatched'] as MatchStatus[],
      default: 'active',
    },
    unmatchedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    matchedAt: {
      type: Date,
      default: Date.now,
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

// Find match between two users
matchSchema.index({ users: 1 });

// User's matches
matchSchema.index({ 'users.0': 1, status: 1, matchedAt: -1 });
matchSchema.index({ 'users.1': 1, status: 1, matchedAt: -1 });

// ==================== INSTANCE METHODS ====================

matchSchema.methods.unmatch = async function (
  unmatchedByUserId: string | Types.ObjectId
): Promise<void> {
  this.status = 'unmatched';
  this.unmatchedBy = new Types.ObjectId(unmatchedByUserId.toString());
  await this.save();
};

matchSchema.methods.getOtherUserId = function (
  userId: string | Types.ObjectId
): Types.ObjectId {
  const userObjectId = new Types.ObjectId(userId.toString());
  const otherUser = this.users.find(
    (u: Types.ObjectId) => !u.equals(userObjectId)
  );
  return otherUser || this.users[0];
};

// ==================== STATIC METHODS ====================

/**
 * Sort user IDs to ensure consistent ordering
 */
function sortUserIds(
  userId1: string | Types.ObjectId,
  userId2: string | Types.ObjectId
): [Types.ObjectId, Types.ObjectId] {
  const id1 = new Types.ObjectId(userId1.toString());
  const id2 = new Types.ObjectId(userId2.toString());

  // Sort by string representation for consistent ordering
  return id1.toString() < id2.toString() ? [id1, id2] : [id2, id1];
}

matchSchema.statics.findMatch = async function (
  userId1: string | Types.ObjectId,
  userId2: string | Types.ObjectId
): Promise<MatchDocument | null> {
  const [sortedId1, sortedId2] = sortUserIds(userId1, userId2);

  return this.findOne({
    users: [sortedId1, sortedId2],
    status: 'active',
  });
};

matchSchema.statics.findByUsers = async function (
  userId1: string | Types.ObjectId,
  userId2: string | Types.ObjectId
): Promise<MatchDocument | null> {
  const [sortedId1, sortedId2] = sortUserIds(userId1, userId2);

  return this.findOne({
    users: [sortedId1, sortedId2],
  });
};

matchSchema.statics.createMatch = async function (
  userId1: string | Types.ObjectId,
  userId2: string | Types.ObjectId,
  conversationId?: string | Types.ObjectId
): Promise<MatchDocument> {
  const [sortedId1, sortedId2] = sortUserIds(userId1, userId2);

  // Check if match already exists
  const existingMatch = await this.findOne({
    users: [sortedId1, sortedId2],
  });

  if (existingMatch) {
    // Reactivate if unmatched
    if (existingMatch.status === 'unmatched') {
      existingMatch.status = 'active';
      existingMatch.matchedAt = new Date();
      existingMatch.unmatchedBy = undefined;
      if (conversationId) {
        existingMatch.conversationId = new Types.ObjectId(conversationId.toString());
      }
      await existingMatch.save();
    }
    return existingMatch;
  }

  return this.create({
    users: [sortedId1, sortedId2],
    conversationId: conversationId ? new Types.ObjectId(conversationId.toString()) : undefined,
    matchedAt: new Date(),
  });
};

matchSchema.statics.findUserMatches = async function (
  userId: string | Types.ObjectId,
  options: {
    status?: MatchStatus;
    limit?: number;
    cursor?: string;
  } = {}
): Promise<MatchDocument[]> {
  const { status = 'active', limit = 20, cursor } = options;
  const userObjectId = new Types.ObjectId(userId.toString());

  const query: Record<string, unknown> = {
    users: userObjectId,
    status,
  };

  // Cursor pagination
  if (cursor) {
    try {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
      query.matchedAt = { $lt: new Date(decoded.matchedAt) };
    } catch {
      // Invalid cursor, ignore
    }
  }

  return this.find(query)
    .sort({ matchedAt: -1 })
    .limit(limit + 1)
    .exec();
};

matchSchema.statics.getMatchedUserIds = async function (
  userId: string | Types.ObjectId
): Promise<Types.ObjectId[]> {
  const userObjectId = new Types.ObjectId(userId.toString());

  const matches = await this.find({
    users: userObjectId,
    status: 'active',
  }).lean();

  return matches.map((match) => {
    const otherUser = match.users.find(
      (u: Types.ObjectId) => !u.equals(userObjectId)
    );
    return otherUser || match.users[0];
  });
};

matchSchema.statics.isMatched = async function (
  userId1: string | Types.ObjectId,
  userId2: string | Types.ObjectId
): Promise<boolean> {
  const match = await this.findMatch(userId1, userId2);
  return !!match;
};

matchSchema.statics.getMatchCount = async function (
  userId: string | Types.ObjectId
): Promise<number> {
  return this.countDocuments({
    users: new Types.ObjectId(userId.toString()),
    status: 'active',
  });
};

// ==================== MIDDLEWARE ====================

// Ensure users array is sorted before save
matchSchema.pre('save', function (next) {
  if (this.isNew || this.isModified('users')) {
    const [id1, id2] = sortUserIds(this.users[0], this.users[1]);
    this.users = [id1, id2];
  }
  next();
});

// ==================== MODEL ====================

export const Match = mongoose.model<MatchDocument, MatchModel>('Match', matchSchema);
