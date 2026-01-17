// backend/src/modules/social/posts/posts.types.ts

/**
 * Posts Module Types
 * Defines all TypeScript interfaces for post management
 */

import { Types } from 'mongoose';

// ==================== POST ENTITY ====================

export type PostType = 'text' | 'image' | 'video' | 'poll';
export type PostVisibility = 'public' | 'private' | 'followers';
export type PostStatus = 'active' | 'deleted' | 'hidden';

export interface PostMedia {
  type: 'image' | 'video';
  url: string;
  thumbnailUrl?: string;
  width?: number;
  height?: number;
  duration?: number; // video duration in seconds
  blurhash?: string;
}

export interface PollOption {
  id: string;
  text: string;
  votesCount: number;
}

export interface PostPoll {
  question: string;
  options: PollOption[];
  totalVotes: number;
  endsAt?: Date;
  allowMultiple: boolean;
}

export interface PostContent {
  text?: string;
  media?: PostMedia[];
  poll?: PostPoll;
}

export interface PostStats {
  likesCount: number;
  dislikesCount: number;
  commentsCount: number;
  repostsCount: number;
  quotesCount: number;
  viewsCount: number;
  bookmarksCount: number;
}

export interface PostRepostInfo {
  isRepost: boolean;
  originalPostId?: string;
  originalAuthorId?: string;
  isQuote: boolean;
}

export interface PostLocation {
  type: 'Point';
  coordinates: [number, number]; // [longitude, latitude]
  name?: string;
}

export interface PostAuthor {
  id: string;
  username: string;
  displayName: string;
  avatar?: string;
  isVerified: boolean;
}

export interface Post {
  id: string;
  authorId: string;
  type: PostType;
  content: PostContent;
  visibility: PostVisibility;
  stats: PostStats;
  repost?: PostRepostInfo;
  hashtags: string[];
  mentions: string[];
  location?: PostLocation;
  isPinned: boolean;
  commentsDisabled: boolean;
  status: PostStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface PostWithAuthor extends Omit<Post, 'authorId'> {
  author: PostAuthor;
  isLiked?: boolean;
  isDisliked?: boolean;
  isReposted?: boolean;
  isBookmarked?: boolean;
  myVote?: string[]; // poll option IDs if voted
  originalPost?: PostWithAuthor; // for reposts/quotes
}

// ==================== REQUEST BODIES ====================

export interface CreatePostBody {
  type: PostType;
  text?: string;
  media?: PostMedia[];
  poll?: {
    question: string;
    options: string[];
    endsAt?: string;
    allowMultiple?: boolean;
  };
  visibility?: PostVisibility;
  location?: {
    latitude: number;
    longitude: number;
    name?: string;
  };
  commentsDisabled?: boolean;
}

export interface UpdatePostBody {
  text?: string;
  visibility?: PostVisibility;
  commentsDisabled?: boolean;
}

export interface CreateQuoteBody {
  text?: string;
  visibility?: PostVisibility;
}

export interface VotePollBody {
  optionIds: string[];
}

// ==================== QUERY PARAMS ====================

export interface GetPostsQuery {
  authorId?: string;
  type?: PostType;
  visibility?: PostVisibility;
  cursor?: string;
  limit?: number;
}

export interface SearchPostsQuery {
  q: string;
  cursor?: string;
  limit?: number;
}

// ==================== PAGINATION ====================

export interface PaginationParams {
  cursor?: string;
  limit?: number;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    hasMore: boolean;
    nextCursor: string | null;
  };
}

// ==================== EVENTS ====================

export interface PostCreatedEvent {
  post: Post;
  authorId: string;
}

export interface PostDeletedEvent {
  postId: string;
  authorId: string;
}

export interface PostLikedEvent {
  postId: string;
  userId: string;
  authorId: string;
}

export interface PostCommentedEvent {
  postId: string;
  commentId: string;
  userId: string;
  authorId: string;
}
