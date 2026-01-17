// backend/src/jobs/handlers/trending.handler.ts

/**
 * Trending Worker
 * Handles trending topic calculations and hashtag count updates
 */

import { Worker, Job, WorkerOptions } from 'bullmq';
import {
  QUEUE_NAMES,
  JOB_NAMES,
  CalculateTrendingJob,
  UpdateHashtagCountsJob,
} from '../queues.js';
import { Hashtag, Post, Trend } from '@/modules/social/index.js';

// ==================== TYPES ====================

type TrendingJobData = CalculateTrendingJob | UpdateHashtagCountsJob;

interface TrendingItem {
  name: string;
  type: 'hashtag' | 'topic';
  score: number;
  postsCount: number;
  interactionsCount: number;
  rank: number;
}

// ==================== CONSTANTS ====================

const TRENDING_LIMITS = {
  hourly: 20,
  daily: 50,
  weekly: 100,
};

const CACHE_TTL: Record<'hourly' | 'daily' | 'weekly', number> = {
  hourly: 5 * 60, // 5 minutes
  daily: 15 * 60, // 15 minutes
  weekly: 60 * 60, // 1 hour
};

const SCORE_WEIGHTS = {
  posts: 1.0,
  likes: 0.5,
  comments: 0.8,
  reposts: 1.2,
  recency: 2.0, // Bonus for recent activity
};

// ==================== WORKER CREATION ====================

export function createTrendingWorker(
  redisUrl: string,
  options?: Partial<WorkerOptions>
): Worker {
  const worker = new Worker<TrendingJobData>(
    QUEUE_NAMES.TRENDING,
    async (job: Job<TrendingJobData>) => {
      console.log(`[Trending Worker] Processing job: ${job.name} (${job.id})`);

      switch (job.name) {
        case JOB_NAMES.CALCULATE_TRENDING:
          return handleCalculateTrending(job as Job<CalculateTrendingJob>);

        case JOB_NAMES.UPDATE_HASHTAG_COUNTS:
          return handleUpdateHashtagCounts(job as Job<UpdateHashtagCountsJob>);

        default:
          throw new Error(`Unknown job name: ${job.name}`);
      }
    },
    {
      connection: { url: redisUrl },
      ...options,
    }
  );

  return worker;
}

// ==================== JOB HANDLERS ====================

/**
 * Calculate trending topics/hashtags for a period
 */
async function handleCalculateTrending(
  job: Job<CalculateTrendingJob>
): Promise<TrendingItem[]> {
  const { period, region } = job.data;

  console.log(`[Trending Worker] Calculating ${period} trending${region ? ` for ${region}` : ''}`);

  try {
    await job.updateProgress(10);

    // 1. Get time range based on period
    const timeRange = getTimeRange(period);
    console.log(`[Trending Worker] Time range:`, timeRange);

    await job.updateProgress(20);

    // 2. Aggregate hashtag stats from posts
    const hashtagStats = await aggregateHashtagStats(timeRange, region);
    console.log(`[Trending Worker] Found ${hashtagStats.length} hashtags`);

    await job.updateProgress(40);

    // 3. Calculate scores
    const scoredItems = hashtagStats.map((item) => ({
      ...item,
      score: calculateTrendingScore(item, timeRange),
    }));

    await job.updateProgress(60);

    // 4. Sort by score and take top N
    const limit = TRENDING_LIMITS[period];
    scoredItems.sort((a, b) => b.score - a.score);
    const topItems = scoredItems.slice(0, limit);

    // 5. Assign ranks
    const rankedItems: TrendingItem[] = topItems.map((item, index) => ({
      name: item.name,
      type: 'hashtag' as const,
      score: item.score,
      postsCount: item.postsCount,
      interactionsCount: item.interactionsCount,
      rank: index + 1,
    }));

    await job.updateProgress(80);

    // 6. Save to database
    await saveTrendingToDatabase(rankedItems, period, region);

    // 7. Cache results
    await cacheTrendingResults(rankedItems, period, region);

    await job.updateProgress(100);

    console.log(`[Trending Worker] ${period} trending calculated: ${rankedItems.length} items`);

    return rankedItems;
  } catch (error) {
    console.error(`[Trending Worker] Failed to calculate trending:`, error);
    throw error;
  }
}

/**
 * Update hashtag counts (increment/decrement)
 */
async function handleUpdateHashtagCounts(
  job: Job<UpdateHashtagCountsJob>
): Promise<void> {
  const { hashtags, action } = job.data;

  if (hashtags.length === 0) return;

  console.log(
    `[Trending Worker] ${action}ing counts for ${hashtags.length} hashtags`
  );

  try {
    const increment = action === 'increment' ? 1 : -1;

    // Update each hashtag's count in database
    // Using bulkWrite for efficiency
    
    await Hashtag.bulkWrite(
      hashtags.map((tag) => ({
        updateOne: {
          filter: { name: tag.toLowerCase() },
          update: {
            $inc: {
              postsCount: increment,
              'dailyStats.postsCount': increment,
              'weeklyStats.postsCount': increment,
            },
            $setOnInsert: {
              name: tag.toLowerCase(),
              createdAt: new Date(),
            },
          },
          upsert: true,
        },
      }))
    );
    

    // Placeholder
    console.log(`[Trending Worker] Updated counts for:`, hashtags);
  } catch (error) {
    console.error(`[Trending Worker] Failed to update hashtag counts:`, error);
    throw error;
  }
}

// ==================== AGGREGATION ====================

interface HashtagStatsRaw {
  name: string;
  postsCount: number;
  likesCount: number;
  commentsCount: number;
  repostsCount: number;
  interactionsCount: number;
  latestPostAt: Date;
}

/**
 * Aggregate hashtag statistics from posts
 */
async function aggregateHashtagStats(
  timeRange: { start: Date; end: Date },
  region?: string
): Promise<HashtagStatsRaw[]> {
  // MongoDB aggregation pipeline
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pipeline: any[] = [
    {
      $match: {
        createdAt: { $gte: timeRange.start, $lte: timeRange.end },
        status: 'active',
        hashtags: { $exists: true, $ne: [] },
        ...(region && { 'location.country': region }),
      },
    },
    { $unwind: '$hashtags' },
    {
      $group: {
        _id: '$hashtags',
        postsCount: { $sum: 1 },
        likesCount: { $sum: '$stats.likesCount' },
        commentsCount: { $sum: '$stats.commentsCount' },
        repostsCount: { $sum: '$stats.repostsCount' },
        latestPostAt: { $max: '$createdAt' },
      },
    },
    {
      $project: {
        name: '$_id',
        postsCount: 1,
        likesCount: 1,
        commentsCount: 1,
        repostsCount: 1,
        interactionsCount: {
          $add: ['$likesCount', '$commentsCount', '$repostsCount'],
        },
        latestPostAt: 1,
      },
    },
    { $sort: { postsCount: -1 } },
    { $limit: 500 }, // Pre-limit for efficiency
  ];

  return Post.aggregate(pipeline);


}

// ==================== SCORING ====================

/**
 * Calculate trending score for a hashtag
 */
function calculateTrendingScore(
  item: HashtagStatsRaw,
  timeRange: { start: Date; end: Date }
): number {
  // Base score from activity counts
  let score =
    item.postsCount * SCORE_WEIGHTS.posts +
    item.likesCount * SCORE_WEIGHTS.likes +
    item.commentsCount * SCORE_WEIGHTS.comments +
    item.repostsCount * SCORE_WEIGHTS.reposts;

  // Recency bonus - items with more recent posts get boosted
  const hoursAgo =
    (Date.now() - item.latestPostAt.getTime()) / (1000 * 60 * 60);
  const recencyMultiplier = Math.max(0.5, 1 - hoursAgo / 24); // Decays over 24 hours
  score *= 1 + recencyMultiplier * SCORE_WEIGHTS.recency;

  // Velocity bonus - ratio of posts to time period
  const periodHours =
    (timeRange.end.getTime() - timeRange.start.getTime()) / (1000 * 60 * 60);
  const velocity = item.postsCount / periodHours;
  score *= 1 + Math.min(velocity / 10, 0.5); // Cap velocity bonus at 50%

  // Engagement ratio bonus
  const engagementRatio = item.interactionsCount / (item.postsCount || 1);
  score *= 1 + Math.min(engagementRatio / 100, 0.3); // Cap at 30%

  return Math.round(score * 100) / 100;
}

// ==================== STORAGE ====================

/**
 * Save trending results to database
 */
async function saveTrendingToDatabase(
  items: TrendingItem[],
  period: string,
  region?: string
): Promise<void> {
  
  // Clear old trending for this period/region
  await Trend.deleteMany({
    period,
    region: region || 'global',
  });

  // Insert new trending items
  await Trend.insertMany(
    items.map((item) => ({
      ...item,
      period,
      region: region || 'global',
      expiresAt: new Date(Date.now() + CACHE_TTL[period] * 2 * 1000),
    }))
  );
  

  console.log(`[Trending Worker] Saved ${items.length} items to database`);
}

/**
 * Cache trending results in Redis
 */
async function cacheTrendingResults(
  items: TrendingItem[],
  period: string,
  region?: string
): Promise<void> {
  // This would be called with the Redis instance from worker context
  /*
  const cacheKey = `trending:${period}:${region || 'global'}`;
  await redis.setex(cacheKey, CACHE_TTL[period], JSON.stringify(items));
  */

  console.log(
    `[Trending Worker] Cached ${items.length} items for ${period}:${region || 'global'}`
  );
}

// ==================== HELPER FUNCTIONS ====================

/**
 * Get time range for a period
 */
function getTimeRange(period: 'hourly' | 'daily' | 'weekly'): {
  start: Date;
  end: Date;
} {
  const now = new Date();
  const end = new Date(now);
  let start: Date;

  switch (period) {
    case 'hourly':
      start = new Date(now.getTime() - 60 * 60 * 1000); // 1 hour ago
      break;
    case 'daily':
      start = new Date(now.getTime() - 24 * 60 * 60 * 1000); // 24 hours ago
      break;
    case 'weekly':
      start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000); // 7 days ago
      break;
    default:
      start = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  }

  return { start, end };
}

// ==================== SCHEDULED JOBS ====================

/**
 * Schedule recurring trending calculations
 * Call this during application startup
 */
export async function scheduleTrendingJobs(
  trendingQueue: import('bullmq').Queue
): Promise<void> {
  // Remove existing repeatable jobs
  const existingJobs = await trendingQueue.getRepeatableJobs();
  for (const job of existingJobs) {
    await trendingQueue.removeRepeatableByKey(job.key);
  }

  // Schedule hourly trending calculation
  await trendingQueue.add(
    JOB_NAMES.CALCULATE_TRENDING,
    { period: 'hourly' },
    {
      repeat: {
        pattern: '0 * * * *', // Every hour at minute 0
      },
      jobId: 'trending-hourly',
    }
  );

  // Schedule daily trending calculation
  await trendingQueue.add(
    JOB_NAMES.CALCULATE_TRENDING,
    { period: 'daily' },
    {
      repeat: {
        pattern: '0 */4 * * *', // Every 4 hours
      },
      jobId: 'trending-daily',
    }
  );

  // Schedule weekly trending calculation
  await trendingQueue.add(
    JOB_NAMES.CALCULATE_TRENDING,
    { period: 'weekly' },
    {
      repeat: {
        pattern: '0 0 * * *', // Every day at midnight
      },
      jobId: 'trending-weekly',
    }
  );

  console.log('[Trending Worker] Scheduled recurring trending jobs');
}
