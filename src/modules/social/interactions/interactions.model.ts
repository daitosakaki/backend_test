// backend/src/modules/social/interactions/interactions.model.ts

/**
 * Interaction Model
 * Tracks likes, dislikes, reposts, and poll votes
 */

import mongoose, { Document, Schema, Types, Model } from 'mongoose';

// ==================== INTERFACES ====================

export type InteractionType = 'like' | 'dislike' | 'poll_vote';
export type TargetType = 'post' | 'comment';

export interface IInteraction {
  userId: Types.ObjectId;
  targetId: Types.ObjectId;
  targetType: TargetType;
  type: InteractionType;
  metadata?: {
    optionIds?: string[]; // For poll votes
  };
  createdAt: Date;
}

export interface InteractionDocument extends IInteraction, Document {
  id: string;
}

export interface InteractionModel extends Model<InteractionDocument> {
  findInteraction(
    userId: string,
    targetId: string,
    targetType: TargetType,
    type: InteractionType
  ): Promise<InteractionDocument | null>;
  hasInteraction(
    userId: string,
    targetId: string,
    targetType: TargetType,
    type: InteractionType
  ): Promise<boolean>;
  getInteractionsByTarget(
    targetId: string,
    targetType: TargetType,
    type: InteractionType,
    options?: { limit?: number; cursor?: string }
  ): Promise<InteractionDocument[]>;
  countInteractions(
    targetId: string,
    targetType: TargetType,
    type: InteractionType
  ): Promise<number>;
}

// ==================== SCHEMA ====================

const interactionSchema = new Schema<InteractionDocument, InteractionModel>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    targetId: {
      type: Schema.Types.ObjectId,
      required: true,
      refPath: 'targetType',
    },
    targetType: {
      type: String,
      enum: ['post', 'comment'],
      required: true,
    },
    type: {
      type: String,
      enum: ['like', 'dislike', 'poll_vote'],
      required: true,
    },
    metadata: {
      optionIds: [String],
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

// ==================== INDEXES ====================

// Unique constraint: one interaction per user per target per type
interactionSchema.index(
  { userId: 1, targetId: 1, targetType: 1, type: 1 },
  { unique: true }
);

// Query indexes
interactionSchema.index({ targetId: 1, targetType: 1, type: 1, createdAt: -1 });
interactionSchema.index({ userId: 1, type: 1, createdAt: -1 });

// ==================== STATIC METHODS ====================

interactionSchema.statics.findInteraction = function (
  userId: string,
  targetId: string,
  targetType: TargetType,
  type: InteractionType
) {
  return this.findOne({ userId, targetId, targetType, type });
};

interactionSchema.statics.hasInteraction = async function (
  userId: string,
  targetId: string,
  targetType: TargetType,
  type: InteractionType
): Promise<boolean> {
  const interaction = await this.findOne({ userId, targetId, targetType, type });
  return !!interaction;
};

interactionSchema.statics.getInteractionsByTarget = function (
  targetId: string,
  targetType: TargetType,
  type: InteractionType,
  options: { limit?: number; cursor?: string } = {}
) {
  const { limit = 20, cursor } = options;

  const query: Record<string, any> = { targetId, targetType, type };

  if (cursor) {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    query.createdAt = { $lt: new Date(decoded.createdAt) };
  }

  return this.find(query)
    .sort({ createdAt: -1 })
    .limit(limit + 1)
    .populate('userId', 'username displayName avatar isVerified');
};

interactionSchema.statics.countInteractions = function (
  targetId: string,
  targetType: TargetType,
  type: InteractionType
) {
  return this.countDocuments({ targetId, targetType, type });
};

// ==================== MODEL ====================

export const Interaction = mongoose.model<InteractionDocument, InteractionModel>(
  'Interaction',
  interactionSchema
);
