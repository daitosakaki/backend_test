// backend/src/modules/users/follows.model.ts

/**
 * Follow Model
 * Manages user follow relationships
 */

import mongoose, { Document, Schema, Types } from 'mongoose';

// ==================== INTERFACES ====================

export interface IFollow {
  followerId: Types.ObjectId;
  followingId: Types.ObjectId;
  status: 'active' | 'pending';
  createdAt: Date;
  acceptedAt?: Date;
}

export interface FollowDocument extends IFollow, Document {
  id: string;
}

// ==================== SCHEMA ====================

const followSchema = new Schema<FollowDocument>(
  {
    followerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    followingId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ['active', 'pending'],
      default: 'active',
    },
    acceptedAt: Date,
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

// Unique constraint: one follow relationship per pair
followSchema.index({ followerId: 1, followingId: 1 }, { unique: true });

// Query indexes
followSchema.index({ followerId: 1, status: 1, createdAt: -1 }); // User's following list
followSchema.index({ followingId: 1, status: 1, createdAt: -1 }); // User's followers list
followSchema.index({ followingId: 1, status: 1 }); // Pending requests

// ==================== STATIC METHODS ====================

/**
 * Check if user A follows user B
 */
followSchema.statics.isFollowing = async function (
  followerId: string,
  followingId: string
): Promise<boolean> {
  const follow = await this.findOne({
    followerId,
    followingId,
    status: 'active',
  });
  return !!follow;
};

/**
 * Check follow status between two users
 */
followSchema.statics.getFollowStatus = async function (
  followerId: string,
  followingId: string
): Promise<'following' | 'pending' | 'none'> {
  const follow = await this.findOne({ followerId, followingId });
  if (!follow) return 'none';
  return follow.status === 'active' ? 'following' : 'pending';
};

/**
 * Get mutual follow status between two users
 */
followSchema.statics.getMutualStatus = async function (
  userAId: string,
  userBId: string
): Promise<{ isFollowing: boolean; isFollowedBy: boolean }> {
  const [aFollowsB, bFollowsA] = await Promise.all([
    this.findOne({ followerId: userAId, followingId: userBId, status: 'active' }),
    this.findOne({ followerId: userBId, followingId: userAId, status: 'active' }),
  ]);

  return {
    isFollowing: !!aFollowsB,
    isFollowedBy: !!bFollowsA,
  };
};

/**
 * Create follow relationship
 */
followSchema.statics.createFollow = async function (
  followerId: string,
  followingId: string,
  isPending = false
): Promise<FollowDocument> {
  const status = isPending ? 'pending' : 'active';
  const acceptedAt = isPending ? undefined : new Date();

  return this.create({
    followerId,
    followingId,
    status,
    acceptedAt,
  });
};

/**
 * Accept pending follow request
 */
followSchema.statics.acceptFollow = function (followerId: string, followingId: string) {
  return this.updateOne(
    { followerId, followingId, status: 'pending' },
    { $set: { status: 'active', acceptedAt: new Date() } }
  );
};

/**
 * Reject/Delete follow request or unfollow
 */
followSchema.statics.removeFollow = function (followerId: string, followingId: string) {
  return this.deleteOne({ followerId, followingId });
};

/**
 * Get followers of a user
 */
followSchema.statics.getFollowers = function (
  userId: string,
  options: { limit?: number; cursor?: string; status?: 'active' | 'pending' } = {}
) {
  const { limit = 20, cursor, status = 'active' } = options;

  const query: Record<string, any> = { followingId: userId, status };

  if (cursor) {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    query.createdAt = { $lt: new Date(decoded.createdAt) };
  }

  return this.find(query)
    .sort({ createdAt: -1 })
    .limit(limit + 1)
    .populate('followerId', 'username displayName avatar isVerified');
};

/**
 * Get following of a user
 */
followSchema.statics.getFollowing = function (
  userId: string,
  options: { limit?: number; cursor?: string } = {}
) {
  const { limit = 20, cursor } = options;

  const query: Record<string, any> = { followerId: userId, status: 'active' };

  if (cursor) {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    query.createdAt = { $lt: new Date(decoded.createdAt) };
  }

  return this.find(query)
    .sort({ createdAt: -1 })
    .limit(limit + 1)
    .populate('followingId', 'username displayName avatar isVerified');
};

/**
 * Get pending follow requests for a user
 */
followSchema.statics.getPendingRequests = function (
  userId: string,
  options: { limit?: number; cursor?: string } = {}
) {
  const { limit = 20, cursor } = options;

  const query: Record<string, any> = { followingId: userId, status: 'pending' };

  if (cursor) {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    query.createdAt = { $lt: new Date(decoded.createdAt) };
  }

  return this.find(query)
    .sort({ createdAt: -1 })
    .limit(limit + 1)
    .populate('followerId', 'username displayName avatar isVerified');
};

/**
 * Get all following IDs (for feed queries)
 */
followSchema.statics.getFollowingIds = async function (userId: string): Promise<string[]> {
  const follows = await this.find(
    { followerId: userId, status: 'active' },
    { followingId: 1 }
  );
  return follows.map((f: FollowDocument) => f.followingId.toString());
};

/**
 * Get followers count
 */
followSchema.statics.getFollowersCount = function (userId: string) {
  return this.countDocuments({ followingId: userId, status: 'active' });
};

/**
 * Get following count
 */
followSchema.statics.getFollowingCount = function (userId: string) {
  return this.countDocuments({ followerId: userId, status: 'active' });
};

/**
 * Get pending requests count
 */
followSchema.statics.getPendingRequestsCount = function (userId: string) {
  return this.countDocuments({ followingId: userId, status: 'pending' });
};

/**
 * Remove all follows when user is deleted
 */
followSchema.statics.removeAllUserFollows = function (userId: string) {
  return this.deleteMany({
    $or: [{ followerId: userId }, { followingId: userId }],
  });
};

// ==================== MODEL ====================

export const Follow = mongoose.model<FollowDocument>('Follow', followSchema);
