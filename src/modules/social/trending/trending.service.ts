// backend/src/modules/social/trending/trending.service.ts

/**
 * Trending Service
 * Business logic for trending topics and hashtags
 */

import { FastifyInstance } from 'fastify';
import { Trend, TrendPeriod, TrendType } from './trends.model.js';
import { Hashtag } from '../hashtags/hashtags.model.js';

// ==================== TYPES ====================

export interface TrendingItem {
  tag: string;
  postsCount: number;
  rank: number;
}

export interface TrendingResult {
  hashtags: TrendingItem[];
  period: TrendPeriod;
  region: string;
  updatedAt: Date;
}

export interface TrendingQuery {
  region?: string;
  period?: TrendPeriod;
  limit?: number;
}

// ==================== CONSTANTS ====================

const CACHE_TTL = {
  TRENDING: 300, // 5 minutes
};

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

// ==================== SERVICE CLASS ====================

export class TrendingService {
  constructor(private fastify: FastifyInstance) {}

  /**
   * Get trending hashtags/topics
   */
  async getTrending(options: TrendingQuery = {}): Promise<TrendingResult> {
    const { region = 'TR', period = 'daily', limit = DEFAULT_LIMIT } = options;
    const actualLimit = Math.min(limit, MAX_LIMIT);

    // Try cache first
    const cacheKey = `trending:${region}:${period}:${actualLimit}`;
    const cached = await this.fastify.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    // Get from database
    const trends = await (Trend as any).getTrending({ region, period, limit: actualLimit });

    const result: TrendingResult = {
      hashtags: trends.map((t: any) => ({
        tag: t.name,
        postsCount: t.stats.postsCount,
        rank: t.rank,
      })),
      period,
      region,
      updatedAt: new Date(),
    };

    // Cache for 5 minutes
    await this.fastify.redis.setex(cacheKey, CACHE_TTL.TRENDING, JSON.stringify(result));

    return result;
  }

  /**
   * Calculate trending scores (called by cron job)
   * This runs periodically to update trending rankings
   */
  async calculateTrending(
    region: string = 'TR',
    period: TrendPeriod = 'daily'
  ): Promise<void> {
    this.fastify.log.info(`Calculating trending for ${region}/${period}`);

    // Get hashtags with activity
    let sortField: string;
    switch (period) {
      case 'hourly':
        sortField = 'dailyPostsCount'; // Use daily for hourly (approximate)
        break;
      case 'daily':
        sortField = 'dailyPostsCount';
        break;
      case 'weekly':
        sortField = 'weeklyPostsCount';
        break;
      default:
        sortField = 'dailyPostsCount';
    }

    const hashtags = await Hashtag.find({ [sortField]: { $gt: 0 } })
      .sort({ [sortField]: -1 })
      .limit(100);

    // Update trends
    for (const hashtag of hashtags) {
      const count =
        period === 'weekly'
          ? hashtag.weeklyPostsCount
          : hashtag.dailyPostsCount;

      await (Trend as any).updateTrend(
        hashtag.name,
        'hashtag',
        region,
        period,
        { postsCount: count }
      );
    }

    // Calculate and update ranks
    await (Trend as any).calculateAndUpdateRanks(region, period);

    // Invalidate cache
    const patterns = [
      `trending:${region}:${period}:*`,
    ];
    for (const pattern of patterns) {
      const keys = await this.fastify.redis.keys(pattern);
      if (keys.length > 0) {
        await this.fastify.redis.del(...keys);
      }
    }

    this.fastify.log.info(`Trending calculation complete for ${region}/${period}`);
  }

  /**
   * Record trending activity (called when post is created)
   */
  async recordActivity(
    name: string,
    type: TrendType,
    region: string = 'TR',
    activityType: 'post' | 'interaction' = 'post'
  ): Promise<void> {
    const stats =
      activityType === 'post'
        ? { postsCount: 1 }
        : { interactionsCount: 1 };

    // Update all periods
    const periods: TrendPeriod[] = ['hourly', 'daily', 'weekly'];
    
    await Promise.all(
      periods.map((period) =>
        (Trend as any).updateTrend(name, type, region, period, stats)
      )
    );
  }

  /**
   * Reset period counts (called by cron job)
   */
  async resetPeriodCounts(period: TrendPeriod): Promise<void> {
    this.fastify.log.info(`Resetting ${period} counts`);

    switch (period) {
      case 'hourly':
        // For hourly, we just recalculate
        break;
      case 'daily':
        // Reset daily stats
        await Trend.updateMany(
          { period: 'daily' },
          {
            $set: {
              'stats.postsCount': 0,
              'stats.interactionsCount': 0,
              'stats.score': 0,
            },
          }
        );
        break;
      case 'weekly':
        // Reset weekly stats
        await Trend.updateMany(
          { period: 'weekly' },
          {
            $set: {
              'stats.postsCount': 0,
              'stats.interactionsCount': 0,
              'stats.score': 0,
            },
          }
        );
        break;
    }
  }

  /**
   * Search trending topics
   */
  async searchTrending(
    query: string,
    options: { region?: string; limit?: number } = {}
  ): Promise<TrendingItem[]> {
    const { region = 'TR', limit = 10 } = options;
    const normalizedQuery = query.toLowerCase().replace(/^#/, '');

    const trends = await Trend.find({
      name: { $regex: `^${normalizedQuery}`, $options: 'i' },
      region,
      period: 'daily',
      'stats.postsCount': { $gt: 0 },
    })
      .sort({ 'stats.score': -1 })
      .limit(limit);

    return trends.map((t) => ({
      tag: t.name,
      postsCount: t.stats.postsCount,
      rank: t.rank,
    }));
  }
}
