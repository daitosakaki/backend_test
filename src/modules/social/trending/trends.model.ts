// backend/src/modules/social/trending/trends.model.ts

/**
 * Trends Model
 * Tracks trending topics and hashtags
 */

import mongoose, { Document, Schema, Model } from 'mongoose';

// ==================== INTERFACES ====================

export type TrendType = 'hashtag' | 'topic';
export type TrendPeriod = 'hourly' | 'daily' | 'weekly';

export interface ITrendStats {
  postsCount: number;
  interactionsCount: number;
  score: number;
}

export interface ITrend {
  type: TrendType;
  name: string;
  stats: ITrendStats;
  region: string;
  period: TrendPeriod;
  rank: number;
  expiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface TrendDocument extends ITrend, Document {
  id: string;
}

export interface TrendModel extends Model<TrendDocument> {
  getTrending(options?: {
    region?: string;
    period?: TrendPeriod;
    limit?: number;
  }): Promise<TrendDocument[]>;
  updateTrend(
    name: string,
    type: TrendType,
    region: string,
    period: TrendPeriod,
    stats: Partial<ITrendStats>
  ): Promise<TrendDocument>;
  calculateAndUpdateRanks(region: string, period: TrendPeriod): Promise<void>;
}

// ==================== SCHEMA ====================

const statsSchema = new Schema<ITrendStats>(
  {
    postsCount: { type: Number, default: 0 },
    interactionsCount: { type: Number, default: 0 },
    score: { type: Number, default: 0 },
  },
  { _id: false }
);

const trendSchema = new Schema<TrendDocument, TrendModel>(
  {
    type: {
      type: String,
      enum: ['hashtag', 'topic'],
      required: true,
    },
    name: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    stats: {
      type: statsSchema,
      default: () => ({}),
    },
    region: {
      type: String,
      default: 'TR',
    },
    period: {
      type: String,
      enum: ['hourly', 'daily', 'weekly'],
      required: true,
    },
    rank: {
      type: Number,
      default: 0,
    },
    expiresAt: {
      type: Date,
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

trendSchema.index({ region: 1, period: 1, rank: 1 });
trendSchema.index({ name: 1, region: 1, period: 1 }, { unique: true });
trendSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
trendSchema.index({ 'stats.score': -1 });

// ==================== STATIC METHODS ====================

trendSchema.statics.getTrending = function (
  options: { region?: string; period?: TrendPeriod; limit?: number } = {}
): Promise<TrendDocument[]> {
  const { region = 'TR', period = 'daily', limit = 10 } = options;

  return this.find({
    region,
    period,
    rank: { $gt: 0, $lte: limit },
  })
    .sort({ rank: 1 })
    .limit(limit);
};

trendSchema.statics.updateTrend = async function (
  name: string,
  type: TrendType,
  region: string,
  period: TrendPeriod,
  stats: Partial<ITrendStats>
): Promise<TrendDocument> {
  const normalizedName = name.toLowerCase().replace(/^#/, '');

  // Calculate score: weighted combination of posts and interactions
  const score =
    (stats.postsCount || 0) * 1 + (stats.interactionsCount || 0) * 0.5;

  const trend = await this.findOneAndUpdate(
    { name: normalizedName, region, period },
    {
      $set: {
        type,
        'stats.score': score,
      },
      $inc: {
        'stats.postsCount': stats.postsCount || 0,
        'stats.interactionsCount': stats.interactionsCount || 0,
      },
      $setOnInsert: {
        name: normalizedName,
        region,
        period,
      },
    },
    { upsert: true, new: true }
  );

  return trend;
};

trendSchema.statics.calculateAndUpdateRanks = async function (
  region: string,
  period: TrendPeriod
): Promise<void> {
  // Get top trends by score
  const trends = await this.find({ region, period })
    .sort({ 'stats.score': -1 })
    .limit(50);

  // Update ranks
  const bulkOps = trends.map((trend, index) => ({
    updateOne: {
      filter: { _id: trend._id },
      update: { $set: { rank: index + 1 } },
    },
  }));

  if (bulkOps.length > 0) {
    await this.bulkWrite(bulkOps);
  }

  // Reset ranks for trends outside top 50
  await this.updateMany(
    {
      region,
      period,
      _id: { $nin: trends.map((t) => t._id) },
    },
    { $set: { rank: 0 } }
  );
};

// ==================== MODEL ====================

export const Trend = mongoose.model<TrendDocument, TrendModel>('Trend', trendSchema);
