// backend/src/modules/social/hashtags/hashtags.model.ts

/**
 * Hashtag Model
 * Tracks hashtag usage and stats
 */

import mongoose, { Document, Schema, Model } from 'mongoose';

// ==================== INTERFACES ====================

export interface IHashtag {
  name: string;
  postsCount: number;
  weeklyPostsCount: number;
  dailyPostsCount: number;
  lastUsedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface HashtagDocument extends IHashtag, Document {
  id: string;
}

export interface HashtagModel extends Model<HashtagDocument> {
  findOrCreate(name: string): Promise<HashtagDocument>;
  incrementCount(name: string): Promise<void>;
  decrementCount(name: string): Promise<void>;
  getTopHashtags(limit?: number): Promise<HashtagDocument[]>;
  searchHashtags(query: string, limit?: number): Promise<HashtagDocument[]>;
}

// ==================== SCHEMA ====================

const hashtagSchema = new Schema<HashtagDocument, HashtagModel>(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    postsCount: {
      type: Number,
      default: 0,
    },
    weeklyPostsCount: {
      type: Number,
      default: 0,
    },
    dailyPostsCount: {
      type: Number,
      default: 0,
    },
    lastUsedAt: {
      type: Date,
      default: Date.now,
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

hashtagSchema.index({ name: 1 }, { unique: true });
hashtagSchema.index({ postsCount: -1 });
hashtagSchema.index({ dailyPostsCount: -1 });
hashtagSchema.index({ weeklyPostsCount: -1 });
hashtagSchema.index({ name: 'text' });

// ==================== STATIC METHODS ====================

hashtagSchema.statics.findOrCreate = async function (name: string): Promise<HashtagDocument> {
  const normalizedName = name.toLowerCase().replace(/^#/, '');
  
  let hashtag = await this.findOne({ name: normalizedName });
  if (!hashtag) {
    hashtag = await this.create({ name: normalizedName });
  }
  return hashtag;
};

hashtagSchema.statics.incrementCount = async function (name: string): Promise<void> {
  const normalizedName = name.toLowerCase().replace(/^#/, '');
  
  await this.updateOne(
    { name: normalizedName },
    {
      $inc: {
        postsCount: 1,
        dailyPostsCount: 1,
        weeklyPostsCount: 1,
      },
      $set: { lastUsedAt: new Date() },
      $setOnInsert: { name: normalizedName },
    },
    { upsert: true }
  );
};

hashtagSchema.statics.decrementCount = async function (name: string): Promise<void> {
  const normalizedName = name.toLowerCase().replace(/^#/, '');
  
  await this.updateOne(
    { name: normalizedName },
    {
      $inc: {
        postsCount: -1,
        dailyPostsCount: -1,
        weeklyPostsCount: -1,
      },
    }
  );
};

hashtagSchema.statics.getTopHashtags = function (limit = 10): Promise<HashtagDocument[]> {
  return this.find({ postsCount: { $gt: 0 } })
    .sort({ postsCount: -1 })
    .limit(limit);
};

hashtagSchema.statics.searchHashtags = function (
  query: string,
  limit = 10
): Promise<HashtagDocument[]> {
  const normalizedQuery = query.toLowerCase().replace(/^#/, '');
  
  return this.find({
    name: { $regex: `^${normalizedQuery}`, $options: 'i' },
    postsCount: { $gt: 0 },
  })
    .sort({ postsCount: -1 })
    .limit(limit);
};

// ==================== MODEL ====================

export const Hashtag = mongoose.model<HashtagDocument, HashtagModel>('Hashtag', hashtagSchema);
