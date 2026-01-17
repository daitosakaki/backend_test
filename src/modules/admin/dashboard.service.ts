// backend/src/modules/admin/dashboard.service.ts

/**
 * Dashboard Service
 * Statistics and analytics for admin dashboard
 */

import mongoose from 'mongoose';
import { Report } from './reports/reports.model.js';
import { CacheService } from '../../shared/cache/cache.service.js';
import { DashboardStats, SystemHealth } from './admin.types.js';

// ==================== SERVICE ====================

export class DashboardService {
  private cacheService?: CacheService;
  private cacheKeyPrefix = 'admin:dashboard:';
  private cacheTTL = 300; // 5 minutes

  constructor(cacheService?: CacheService) {
    this.cacheService = cacheService;
  }

  // ==================== DASHBOARD STATS ====================

  /**
   * Get comprehensive dashboard statistics
   */
  async getStats(): Promise<DashboardStats> {
    // Try cache first
    if (this.cacheService) {
      const cached = await this.cacheService.get<DashboardStats>(
        `${this.cacheKeyPrefix}stats`
      );
      if (cached) return cached;
    }

    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const lastWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    // Get User model dynamically to avoid circular dependencies
    const User = mongoose.model('User');
    const Post = mongoose.models.Post;
    const Interaction = mongoose.models.Interaction;
    const Message = mongoose.models.Message;
    const Conversation = mongoose.models.Conversation;

    // Execute all queries in parallel
    const [
      // User stats
      totalUsers,
      activeUsers,
      newUsers24h,
      newUsers7d,
      premiumUsers,
      bannedUsers,

      // Post stats
      totalPosts,
      newPosts24h,
      newPosts7d,

      // Interaction stats (last 24h)
      likes24h,
      comments24h,
      reposts24h,

      // Report stats
      reportStats,

      // Message stats (if available)
      messages24h,
      conversations24h,

      // Weekly growth
      weeklyUserGrowth,
      weeklyPostGrowth,
    ] = await Promise.all([
      // Users
      User.countDocuments(),
      User.countDocuments({ status: 'active' }),
      User.countDocuments({ createdAt: { $gte: yesterday } }),
      User.countDocuments({ createdAt: { $gte: lastWeek } }),
      User.countDocuments({ 'subscription.plan': { $in: ['premium', 'business'] } }),
      User.countDocuments({ status: 'banned' }),

      // Posts
      Post ? Post.countDocuments() : Promise.resolve(0),
      Post ? Post.countDocuments({ createdAt: { $gte: yesterday } }) : Promise.resolve(0),
      Post ? Post.countDocuments({ createdAt: { $gte: lastWeek } }) : Promise.resolve(0),

      // Interactions
      Interaction
        ? Interaction.countDocuments({ type: 'like', createdAt: { $gte: yesterday } })
        : Promise.resolve(0),
      Interaction
        ? Interaction.countDocuments({ type: 'comment', createdAt: { $gte: yesterday } })
        : Promise.resolve(0),
      Interaction
        ? Interaction.countDocuments({ type: 'repost', createdAt: { $gte: yesterday } })
        : Promise.resolve(0),

      // Reports
      Report.getStats(),

      // Messages
      Message
        ? Message.countDocuments({ createdAt: { $gte: yesterday } })
        : Promise.resolve(0),
      Conversation
        ? Conversation.countDocuments({ createdAt: { $gte: yesterday } })
        : Promise.resolve(0),

      // Weekly growth (users created each day for last 7 days)
      this.getWeeklyGrowth(User, 7),
      Post ? this.getWeeklyGrowth(Post, 7) : Promise.resolve([0, 0, 0, 0, 0, 0, 0]),
    ]);

    const stats: DashboardStats = {
      users: {
        total: totalUsers,
        active: activeUsers,
        new24h: newUsers24h,
        new7d: newUsers7d,
        premium: premiumUsers,
        banned: bannedUsers,
      },
      posts: {
        total: totalPosts,
        new24h: newPosts24h,
        new7d: newPosts7d,
      },
      interactions: {
        likes24h,
        comments24h,
        reposts24h,
      },
      reports: {
        pending: reportStats.pending + reportStats.reviewing,
        resolved24h: 0, // Would need additional query
        total: reportStats.pending + reportStats.reviewing + reportStats.resolved + reportStats.dismissed,
      },
      messages: {
        total24h: messages24h,
        conversations24h,
      },
      growth: {
        usersWeekly: weeklyUserGrowth,
        postsWeekly: weeklyPostGrowth,
      },
    };

    // Cache results
    if (this.cacheService) {
      await this.cacheService.set(`${this.cacheKeyPrefix}stats`, stats, this.cacheTTL);
    }

    return stats;
  }

  /**
   * Get weekly growth data
   */
  private async getWeeklyGrowth(model: any, days: number): Promise<number[]> {
    const now = new Date();
    const results: number[] = [];

    for (let i = days - 1; i >= 0; i--) {
      const dayStart = new Date(now);
      dayStart.setDate(dayStart.getDate() - i);
      dayStart.setHours(0, 0, 0, 0);

      const dayEnd = new Date(dayStart);
      dayEnd.setHours(23, 59, 59, 999);

      const count = await model.countDocuments({
        createdAt: { $gte: dayStart, $lte: dayEnd },
      });

      results.push(count);
    }

    return results;
  }

  // ==================== SYSTEM HEALTH ====================

  /**
   * Get system health status
   */
  async getSystemHealth(): Promise<SystemHealth> {
    const [dbHealth, cacheHealth] = await Promise.all([
      this.checkDatabaseHealth(),
      this.checkCacheHealth(),
    ]);

    return {
      database: dbHealth,
      cache: cacheHealth,
      api: {
        requestsPerMinute: 0, // Would need request tracking
        errorRate: 0, // Would need error tracking
        avgResponseTime: 0, // Would need response time tracking
      },
    };
  }

  /**
   * Check database health
   */
  private async checkDatabaseHealth(): Promise<{
    status: 'healthy' | 'degraded' | 'down';
    latency: number;
  }> {
    try {
      const start = Date.now();
      await mongoose.connection.db?.admin().ping();
      const latency = Date.now() - start;

      return {
        status: latency < 100 ? 'healthy' : 'degraded',
        latency,
      };
    } catch {
      return {
        status: 'down',
        latency: -1,
      };
    }
  }

  /**
   * Check cache health
   */
  private async checkCacheHealth(): Promise<{
    status: 'healthy' | 'degraded' | 'down';
    latency: number;
    hitRate: number;
  }> {
    if (!this.cacheService) {
      return {
        status: 'down',
        latency: -1,
        hitRate: 0,
      };
    }

    try {
      const start = Date.now();
      await this.cacheService.set('health_check', 'ok', { ttl: 1 });
      await this.cacheService.get('health_check');
      const latency = Date.now() - start;

      return {
        status: latency < 50 ? 'healthy' : 'degraded',
        latency,
        hitRate: 0, // Would need cache stats
      };
    } catch {
      return {
        status: 'down',
        latency: -1,
        hitRate: 0,
      };
    }
  }

  // ==================== ACTIVITY STATS ====================

  /**
   * Get recent activity for dashboard feed
   */
  async getRecentActivity(limit = 20): Promise<Array<{
    type: string;
    description: string;
    timestamp: Date;
    metadata?: Record<string, unknown>;
  }>> {
    // Get recent reports
    const reports = await Report.find()
      .sort({ createdAt: -1 })
      .limit(limit)
      .select('reason target status createdAt')
      .lean();

    return reports.map((report) => ({
      type: 'report',
      description: `New ${report.reason} report on ${report.target.type}`,
      timestamp: report.createdAt,
      metadata: {
        reportId: report._id.toString(),
        targetType: report.target.type,
        status: report.status,
      },
    }));
  }

  // ==================== CACHE MANAGEMENT ====================

  /**
   * Invalidate dashboard cache
   */
  async invalidateCache(): Promise<void> {
    if (this.cacheService) {
      await this.cacheService.del(`${this.cacheKeyPrefix}stats`);
    }
  }
}

// ==================== SINGLETON ====================

export const dashboardService = new DashboardService();
