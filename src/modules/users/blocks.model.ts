// backend/src/modules/users/blocks.model.ts

/**
 * Block Model
 * Manages user blocking and muting relationships
 */

import mongoose, { Document, Schema, Types } from 'mongoose';

// ==================== INTERFACES ====================

export interface IBlock {
  blockerId: Types.ObjectId;
  blockedId: Types.ObjectId;
  reason?: string;
  createdAt: Date;
}

export interface BlockDocument extends IBlock, Document {
  id: string;
}

export interface IMute {
  muterId: Types.ObjectId;
  mutedId: Types.ObjectId;
  muteUntil?: Date; // If null, muted indefinitely
  muteType: 'all' | 'posts' | 'stories' | 'notifications';
  createdAt: Date;
}

export interface MuteDocument extends IMute, Document {
  id: string;
}

// ==================== BLOCK SCHEMA ====================

const blockSchema = new Schema<BlockDocument>(
  {
    blockerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    blockedId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reason: {
      type: String,
      maxlength: 500,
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

// ==================== BLOCK INDEXES ====================

blockSchema.index({ blockerId: 1, blockedId: 1 }, { unique: true });
blockSchema.index({ blockerId: 1, createdAt: -1 });
blockSchema.index({ blockedId: 1 }); // For checking if blocked by someone

// ==================== BLOCK STATIC METHODS ====================

/**
 * Check if user A has blocked user B
 */
blockSchema.statics.isBlocked = async function (
  blockerId: string,
  blockedId: string
): Promise<boolean> {
  const block = await this.findOne({ blockerId, blockedId });
  return !!block;
};

/**
 * Check if either user has blocked the other
 */
blockSchema.statics.hasBlockRelationship = async function (
  userAId: string,
  userBId: string
): Promise<boolean> {
  const block = await this.findOne({
    $or: [
      { blockerId: userAId, blockedId: userBId },
      { blockerId: userBId, blockedId: userAId },
    ],
  });
  return !!block;
};

/**
 * Get detailed block status between two users
 */
blockSchema.statics.getBlockStatus = async function (
  userAId: string,
  userBId: string
): Promise<{ blockedByMe: boolean; blockedMe: boolean }> {
  const [blockedByMe, blockedMe] = await Promise.all([
    this.findOne({ blockerId: userAId, blockedId: userBId }),
    this.findOne({ blockerId: userBId, blockedId: userAId }),
  ]);

  return {
    blockedByMe: !!blockedByMe,
    blockedMe: !!blockedMe,
  };
};

/**
 * Create block
 */
blockSchema.statics.createBlock = async function (
  blockerId: string,
  blockedId: string,
  reason?: string
): Promise<BlockDocument> {
  // Also remove any follow relationships
  const Follow = mongoose.model('Follow');
  await Follow.deleteMany({
    $or: [
      { followerId: blockerId, followingId: blockedId },
      { followerId: blockedId, followingId: blockerId },
    ],
  });

  return this.create({ blockerId, blockedId, reason });
};

/**
 * Remove block
 */
blockSchema.statics.removeBlock = function (blockerId: string, blockedId: string) {
  return this.deleteOne({ blockerId, blockedId });
};

/**
 * Get all blocked users for a user
 */
blockSchema.statics.getBlockedUsers = function (
  userId: string,
  options: { limit?: number; cursor?: string } = {}
) {
  const { limit = 50, cursor } = options;

  const query: Record<string, any> = { blockerId: userId };

  if (cursor) {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    query.createdAt = { $lt: new Date(decoded.createdAt) };
  }

  return this.find(query)
    .sort({ createdAt: -1 })
    .limit(limit + 1)
    .populate('blockedId', 'username displayName avatar');
};

/**
 * Get all user IDs blocked by a user (for filtering queries)
 */
blockSchema.statics.getBlockedIds = async function (userId: string): Promise<string[]> {
  const blocks = await this.find({ blockerId: userId }, { blockedId: 1 });
  return blocks.map((b: BlockDocument) => b.blockedId.toString());
};

/**
 * Get all user IDs that have blocked this user
 */
blockSchema.statics.getBlockedByIds = async function (userId: string): Promise<string[]> {
  const blocks = await this.find({ blockedId: userId }, { blockerId: 1 });
  return blocks.map((b: BlockDocument) => b.blockerId.toString());
};

/**
 * Get all blocked IDs (both directions)
 */
blockSchema.statics.getAllBlockedIds = async function (userId: string): Promise<string[]> {
  const blocks = await this.find({
    $or: [{ blockerId: userId }, { blockedId: userId }],
  });

  const ids = new Set<string>();
  blocks.forEach((b: BlockDocument) => {
    if (b.blockerId.toString() === userId) {
      ids.add(b.blockedId.toString());
    } else {
      ids.add(b.blockerId.toString());
    }
  });

  return Array.from(ids);
};

/**
 * Remove all blocks when user is deleted
 */
blockSchema.statics.removeAllUserBlocks = function (userId: string) {
  return this.deleteMany({
    $or: [{ blockerId: userId }, { blockedId: userId }],
  });
};

// ==================== MUTE SCHEMA ====================

const muteSchema = new Schema<MuteDocument>(
  {
    muterId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    mutedId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    muteUntil: Date,
    muteType: {
      type: String,
      enum: ['all', 'posts', 'stories', 'notifications'],
      default: 'all',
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

// ==================== MUTE INDEXES ====================

muteSchema.index({ muterId: 1, mutedId: 1 }, { unique: true });
muteSchema.index({ muterId: 1, muteType: 1 });
muteSchema.index({ muteUntil: 1 }, { expireAfterSeconds: 0, sparse: true }); // Auto-remove expired mutes

// ==================== MUTE STATIC METHODS ====================

/**
 * Check if user A has muted user B
 */
muteSchema.statics.isMuted = async function (
  muterId: string,
  mutedId: string,
  muteType?: 'all' | 'posts' | 'stories' | 'notifications'
): Promise<boolean> {
  const query: Record<string, any> = { muterId, mutedId };
  
  if (muteType && muteType !== 'all') {
    query.$or = [{ muteType: 'all' }, { muteType }];
  }

  // Check if mute is still active
  query.$or = [
    { muteUntil: null },
    { muteUntil: { $gt: new Date() } },
  ];

  const mute = await this.findOne(query);
  return !!mute;
};

/**
 * Create or update mute
 */
muteSchema.statics.createMute = function (
  muterId: string,
  mutedId: string,
  muteType: 'all' | 'posts' | 'stories' | 'notifications' = 'all',
  duration?: number // Duration in hours, undefined for indefinite
) {
  const muteUntil = duration ? new Date(Date.now() + duration * 60 * 60 * 1000) : undefined;

  return this.findOneAndUpdate(
    { muterId, mutedId },
    { $set: { muteType, muteUntil } },
    { upsert: true, new: true }
  );
};

/**
 * Remove mute
 */
muteSchema.statics.removeMute = function (muterId: string, mutedId: string) {
  return this.deleteOne({ muterId, mutedId });
};

/**
 * Get all muted users
 */
muteSchema.statics.getMutedUsers = function (
  userId: string,
  muteType?: 'all' | 'posts' | 'stories' | 'notifications'
) {
  const query: Record<string, any> = {
    muterId: userId,
    $or: [{ muteUntil: null }, { muteUntil: { $gt: new Date() } }],
  };

  if (muteType) {
    query.muteType = muteType;
  }

  return this.find(query)
    .sort({ createdAt: -1 })
    .populate('mutedId', 'username displayName avatar');
};

/**
 * Get all muted user IDs
 */
muteSchema.statics.getMutedIds = async function (
  userId: string,
  muteType?: 'all' | 'posts' | 'stories' | 'notifications'
): Promise<string[]> {
  const query: Record<string, any> = {
    muterId: userId,
    $or: [{ muteUntil: null }, { muteUntil: { $gt: new Date() } }],
  };

  if (muteType && muteType !== 'all') {
    query.$or = [{ muteType: 'all' }, { muteType }];
  }

  const mutes = await this.find(query, { mutedId: 1 });
  return mutes.map((m: MuteDocument) => m.mutedId.toString());
};

// ==================== MODELS ====================

export const Block = mongoose.model<BlockDocument>('Block', blockSchema);
export const Mute = mongoose.model<MuteDocument>('Mute', muteSchema);
