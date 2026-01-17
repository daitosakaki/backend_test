// backend/src/modules/social/comments/comments.model.ts

/**
 * Comment Model
 * Threaded comments for posts
 */

import mongoose, { Document, Schema, Types, Model } from 'mongoose';

// ==================== INTERFACES ====================

export interface ICommentStats {
  likesCount: number;
  repliesCount: number;
}

export interface IComment {
  postId: Types.ObjectId;
  authorId: Types.ObjectId;
  parentId?: Types.ObjectId;
  content: string;
  mentions: Types.ObjectId[];
  stats: ICommentStats;
  status: 'active' | 'deleted' | 'hidden';
  createdAt: Date;
  updatedAt: Date;
}

export interface CommentDocument extends IComment, Document {
  id: string;
}

export interface CommentModel extends Model<CommentDocument> {
  findByPost(
    postId: string,
    options?: { limit?: number; cursor?: string; parentId?: string | null }
  ): Promise<CommentDocument[]>;
  findReplies(
    parentId: string,
    options?: { limit?: number; cursor?: string }
  ): Promise<CommentDocument[]>;
  countByPost(postId: string): Promise<number>;
  countReplies(parentId: string): Promise<number>;
}

// ==================== SCHEMA ====================

const statsSchema = new Schema<ICommentStats>(
  {
    likesCount: { type: Number, default: 0 },
    repliesCount: { type: Number, default: 0 },
  },
  { _id: false }
);

const commentSchema = new Schema<CommentDocument, CommentModel>(
  {
    postId: {
      type: Schema.Types.ObjectId,
      ref: 'Post',
      required: true,
    },
    authorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    parentId: {
      type: Schema.Types.ObjectId,
      ref: 'Comment',
      default: null,
    },
    content: {
      type: String,
      required: true,
      maxlength: 500,
    },
    mentions: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    stats: {
      type: statsSchema,
      default: () => ({}),
    },
    status: {
      type: String,
      enum: ['active', 'deleted', 'hidden'],
      default: 'active',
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

commentSchema.index({ postId: 1, createdAt: -1 });
commentSchema.index({ postId: 1, parentId: 1, createdAt: 1 });
commentSchema.index({ authorId: 1, createdAt: -1 });
commentSchema.index({ parentId: 1 });

// ==================== STATIC METHODS ====================

commentSchema.statics.findByPost = function (
  postId: string,
  options: { limit?: number; cursor?: string; parentId?: string | null } = {}
) {
  const { limit = 20, cursor, parentId = null } = options;

  const query: Record<string, any> = {
    postId,
    status: 'active',
    parentId: parentId || null,
  };

  if (cursor) {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    query.createdAt = { $gt: new Date(decoded.createdAt) };
  }

  return this.find(query)
    .sort({ createdAt: 1 })
    .limit(limit + 1)
    .populate('authorId', 'username displayName avatar isVerified');
};

commentSchema.statics.findReplies = function (
  parentId: string,
  options: { limit?: number; cursor?: string } = {}
) {
  const { limit = 10, cursor } = options;

  const query: Record<string, any> = {
    parentId,
    status: 'active',
  };

  if (cursor) {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    query.createdAt = { $gt: new Date(decoded.createdAt) };
  }

  return this.find(query)
    .sort({ createdAt: 1 })
    .limit(limit + 1)
    .populate('authorId', 'username displayName avatar isVerified');
};

commentSchema.statics.countByPost = function (postId: string) {
  return this.countDocuments({ postId, status: 'active', parentId: null });
};

commentSchema.statics.countReplies = function (parentId: string) {
  return this.countDocuments({ parentId, status: 'active' });
};

// ==================== MODEL ====================

export const Comment = mongoose.model<CommentDocument, CommentModel>(
  'Comment',
  commentSchema
);
