// backend/src/modules/social/feed/feed.types.ts

/**
 * Feed Module Types
 */

import { PostWithAuthor } from '../posts/posts.types.js';

// ==================== FEED TYPES ====================

export type FeedType = 'home' | 'explore' | 'user' | 'hashtag';

export interface FeedQuery {
  cursor?: string;
  limit?: number;
}

export interface HomeFeedQuery extends FeedQuery {
  // Include reposts from following
  includeReposts?: boolean;
}

export interface ExploreFeedQuery extends FeedQuery {
  // Category/interest filter
  category?: string;
}

export interface UserFeedQuery extends FeedQuery {
  userId: string;
  // Include pinned posts first
  includePinned?: boolean;
}

export interface HashtagFeedQuery extends FeedQuery {
  tag: string;
}

export interface FeedResult {
  data: PostWithAuthor[];
  pagination: {
    hasMore: boolean;
    nextCursor: string | null;
  };
}

// ==================== TRENDING TYPES ====================

export interface TrendingHashtag {
  tag: string;
  postsCount: number;
  rank: number;
}

export interface TrendingResult {
  hashtags: TrendingHashtag[];
  period: 'hourly' | 'daily' | 'weekly';
  region: string;
  updatedAt: Date;
}

export interface TrendingQuery {
  region?: string;
  period?: 'hourly' | 'daily' | 'weekly';
  limit?: number;
}
