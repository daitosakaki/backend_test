// backend/src/modules/social/posts/posts.model.ts

/**
 * Post Model
 * Main post collection for social content
 */

import mongoose, { Document, Schema, Model, Types } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';

// ==================== INTERFACES ====================

export interface IPostMedia {
  type: 'image' | 'video';
  url: string;
  thumbnailUrl?: string;
  width?: number;
  height?: number;
  duration?: number;
  blurhash?: string;
}

export interface IPollOption {
  id: string;
  text: string;
  votesCount: number;
}

export interface IPostPoll {
  question: string;
  options: IPollOption[];
  totalVotes: number;
  endsAt?: Date;
  allowMultiple: boolean;
}

export interface IPostContent {
  text?: string;
  media?: IPostMedia[];
  poll?: IPostPoll;
}

export interface IPostStats {
  likesCount: number;
  dislikesCount: number;
  commentsCount: number;
  repostsCount: number;
  quotesCount: number;
  viewsCount: number;
  bookmarksCount: number;
}

export interface IPostRepost {
  isRepost: boolean;
  originalPostId?: Types.ObjectId;
  originalAuthorId?: Types.ObjectId;
  isQuote: boolean;
}

export interface IPostLocation {
  type: 'Point';
  coordinates: [number, number];
  name?: string;
}

export interface IPost {
  authorId: Types.ObjectId;
  type: 'text' | 'image' | 'video' | 'poll';
  content: IPostContent;
  visibility: 'public' | 'private' | 'followers';
  stats: IPostStats;
  repost: IPostRepost;
  hashtags: string[];
  mentions: Types.ObjectId[];
  location?: IPostLocation;
  isPinned: boolean;
  commentsDisabled: boolean;
  status: 'active' | 'deleted' | 'hidden';
  createdAt: Date;
  updatedAt: Date;
}

export interface PostDocument extends IPost, Document {
  id: string;
}

export interface PostModel extends Model<PostDocument> {
  findByAuthor(authorId: string, options?: { limit?: number; cursor?: string }): Promise<PostDocument[]>;
  findByHashtag(tag: string, options?: { limit?: number; cursor?: string }): Promise<PostDocument[]>;
  incrementStat(postId: string, stat: keyof IPostStats, value?: number): Promise<void>;
  searchPosts(query: string, options?: { limit?: number; cursor?: string }): Promise<PostDocument[]>;
}

// ==================== SCHEMA ====================

const mediaSchema = new Schema<IPostMedia>(
  {
    type: {
      type: String,
      enum: ['image', 'video'],
      required: true,
    },
    url: { type: String, required: true },
    thumbnailUrl: String,
    width: Number,
    height: Number,
    duration: Number,
    blurhash: String,
  },
  { _id: false }
);

const pollOptionSchema = new Schema<IPollOption>(
  {
    id: { type: String, default: () => uuidv4() },
    text: { type: String, required: true, maxlength: 100 },
    votesCount: { type: Number, default: 0 },
  },
  { _id: false }
);

const pollSchema = new Schema<IPostPoll>(
  {
    question: { type: String, required: true, maxlength: 200 },
    options: [pollOptionSchema],
    totalVotes: { type: Number, default: 0 },
    endsAt: Date,
    allowMultiple: { type: Boolean, default: false },
  },
  { _id: false }
);

const contentSchema = new Schema<IPostContent>(
  {
    text: { type: String, maxlength: 2000 },
    media: [mediaSchema],
    poll: pollSchema,
  },
  { _id: false }
);

const statsSchema = new Schema<IPostStats>(
  {
    likesCount: { type: Number, default: 0 },
    dislikesCount: { type: Number, default: 0 },
    commentsCount: { type: Number, default: 0 },
    repostsCount: { type: Number, default: 0 },
    quotesCount: { type: Number, default: 0 },
    viewsCount: { type: Number, default: 0 },
    bookmarksCount: { type: Number, default: 0 },
  },
  { _id: false }
);

const repostSchema = new Schema<IPostRepost>(
  {
    isRepost: { type: Boolean, default: false },
    originalPostId: { type: Schema.Types.ObjectId, ref: 'Post' },
    originalAuthorId: { type: Schema.Types.ObjectId, ref: 'User' },
    isQuote: { type: Boolean, default: false },
  },
  { _id: false }
);

const locationSchema = new Schema<IPostLocation>(
  {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point',
    },
    coordinates: {
      type: [Number],
      index: '2dsphere',
    },
    name: String,
  },
  { _id: false }
);

const postSchema = new Schema<PostDocument, PostModel>(
  {
    authorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: ['text', 'image', 'video', 'poll'],
      required: true,
    },
    content: {
      type: contentSchema,
      default: () => ({}),
    },
    visibility: {
      type: String,
      enum: ['public', 'private', 'followers'],
      default: 'public',
    },
    stats: {
      type: statsSchema,
      default: () => ({}),
    },
    repost: {
      type: repostSchema,
      default: () => ({ isRepost: false, isQuote: false }),
    },
    hashtags: [{ type: String, lowercase: true }],
    mentions: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    location: locationSchema,
    isPinned: { type: Boolean, default: false },
    commentsDisabled: { type: Boolean, default: false },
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

postSchema.index({ authorId: 1, createdAt: -1 });
postSchema.index({ authorId: 1, isPinned: -1, createdAt: -1 });
postSchema.index({ hashtags: 1, createdAt: -1 });
postSchema.index({ createdAt: -1 });
postSchema.index({ status: 1, visibility: 1, createdAt: -1 });
postSchema.index({ 'stats.likesCount': -1, createdAt: -1 });
postSchema.index({ location: '2dsphere' });
postSchema.index({ 'content.text': 'text' });
postSchema.index({ 'repost.originalPostId': 1 });

// ==================== STATIC METHODS ====================

postSchema.statics.findByAuthor = function (
  authorId: string,
  options: { limit?: number; cursor?: string } = {}
) {
  const { limit = 20, cursor } = options;

  const query: Record<string, any> = {
    authorId,
    status: 'active',
  };

  if (cursor) {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    query.createdAt = { $lt: new Date(decoded.createdAt) };
  }

  return this.find(query)
    .sort({ isPinned: -1, createdAt: -1 })
    .limit(limit + 1);
};

postSchema.statics.findByHashtag = function (
  tag: string,
  options: { limit?: number; cursor?: string } = {}
) {
  const { limit = 20, cursor } = options;

  const query: Record<string, any> = {
    hashtags: tag.toLowerCase(),
    status: 'active',
    visibility: 'public',
  };

  if (cursor) {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    query.createdAt = { $lt: new Date(decoded.createdAt) };
  }

  return this.find(query).sort({ createdAt: -1 }).limit(limit + 1);
};

postSchema.statics.incrementStat = function (
  postId: string,
  stat: keyof IPostStats,
  value = 1
) {
  return this.updateOne(
    { _id: postId },
    { $inc: { [`stats.${stat}`]: value } }
  );
};

postSchema.statics.searchPosts = function (
  query: string,
  options: { limit?: number; cursor?: string } = {}
) {
  const { limit = 20, cursor } = options;

  const mongoQuery: Record<string, any> = {
    $text: { $search: query },
    status: 'active',
    visibility: 'public',
  };

  if (cursor) {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    mongoQuery.createdAt = { $lt: new Date(decoded.createdAt) };
  }

  return this.find(mongoQuery, { score: { $meta: 'textScore' } })
    .sort({ score: { $meta: 'textScore' }, createdAt: -1 })
    .limit(limit + 1);
};

// ==================== HOOKS ====================

postSchema.pre('save', function (next) {
  // Extract hashtags from text
  if (this.content?.text) {
    const hashtagRegex = /#(\w+)/g;
    const matches = this.content.text.match(hashtagRegex);
    if (matches) {
      this.hashtags = [...new Set(matches.map((tag) => tag.slice(1).toLowerCase()))];
    }
  }
  next();
});

// ==================== MODEL ====================

export const Post = mongoose.model<PostDocument, PostModel>('Post', postSchema);
