// backend/src/modules/social/hashtags/hashtags.service.ts

/**
 * Hashtags Service
 * Business logic for hashtag management
 */

import { FastifyInstance } from 'fastify';
import { Hashtag } from './hashtags.model.js';

// ==================== TYPES ====================

interface HashtagInfo {
  name: string;
  postsCount: number;
}

// ==================== SERVICE CLASS ====================

export class HashtagsService {
  constructor(private fastify: FastifyInstance) {}

  /**
   * Get top hashtags
   */
  async getTopHashtags(limit = 10): Promise<HashtagInfo[]> {
    // Try cache first
    const cacheKey = `trending:hashtags:${limit}`;
    const cached = await this.fastify.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    const hashtags = await (Hashtag as any).getTopHashtags(limit);
    const result = hashtags.map((h: any) => ({
      name: h.name,
      postsCount: h.postsCount,
    }));

    // Cache for 5 minutes
    await this.fastify.redis.setex(cacheKey, 300, JSON.stringify(result));

    return result;
  }

  /**
   * Search hashtags by prefix
   */
  async searchHashtags(query: string, limit = 10): Promise<HashtagInfo[]> {
    const hashtags = await (Hashtag as any).searchHashtags(query, limit);
    return hashtags.map((h: any) => ({
      name: h.name,
      postsCount: h.postsCount,
    }));
  }

  /**
   * Get hashtag info
   */
  async getHashtagInfo(name: string): Promise<HashtagInfo | null> {
    const normalizedName = name.toLowerCase().replace(/^#/, '');
    const hashtag = await Hashtag.findOne({ name: normalizedName });
    
    if (!hashtag) {
      return null;
    }

    return {
      name: hashtag.name,
      postsCount: hashtag.postsCount,
    };
  }

  /**
   * Update hashtag counts (called from posts service)
   */
  async updateHashtagCounts(hashtags: string[], increment: number): Promise<void> {
    const bulkOps = hashtags.map((tag) => {
      const normalizedTag = tag.toLowerCase().replace(/^#/, '');
      return {
        updateOne: {
          filter: { name: normalizedTag },
          update: {
            $inc: {
              postsCount: increment,
              dailyPostsCount: increment,
              weeklyPostsCount: increment,
            },
            $set: { lastUsedAt: new Date() },
            $setOnInsert: { name: normalizedTag },
          },
          upsert: true,
        },
      };
    });

    await Hashtag.bulkWrite(bulkOps);
  }

  /**
   * Reset daily counts (called by cron job)
   */
  async resetDailyCounts(): Promise<void> {
    await Hashtag.updateMany({}, { $set: { dailyPostsCount: 0 } });
  }

  /**
   * Reset weekly counts (called by cron job)
   */
  async resetWeeklyCounts(): Promise<void> {
    await Hashtag.updateMany({}, { $set: { weeklyPostsCount: 0 } });
  }
}
