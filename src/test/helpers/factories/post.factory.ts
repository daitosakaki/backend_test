// backend/test/helpers/factories/post.factory.ts

/**
 * Post Factory
 * Factory for generating test post data
 */

import { Types } from 'mongoose';

// ==================== TYPES ====================

export type PostType = 'text' | 'image' | 'video' | 'poll';
export type PostVisibility = 'public' | 'followers' | 'mentioned';

export interface MediaItem {
  url: string;
  type: 'image' | 'video';
  width?: number;
  height?: number;
  duration?: number;
  thumbnail?: string;
  blurhash?: string;
}

export interface PollOption {
  id: string;
  text: string;
  votesCount: number;
}

export interface PostData {
  _id?: Types.ObjectId;
  authorId: Types.ObjectId;
  type: PostType;
  content?: string;
  media?: MediaItem[];
  poll?: {
    question: string;
    options: PollOption[];
    endsAt: Date;
    allowMultiple: boolean;
    totalVotes: number;
  };
  hashtags: string[];
  mentions: Types.ObjectId[];
  visibility: PostVisibility;
  replySettings: 'everyone' | 'followers' | 'mentioned' | 'none';
  stats: {
    likesCount: number;
    dislikesCount: number;
    commentsCount: number;
    repostsCount: number;
    viewsCount: number;
  };
  isEdited: boolean;
  isPinned: boolean;
  isHidden: boolean;
  quotedPostId?: Types.ObjectId;
  replyToId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreatePostOptions {
  withId?: boolean;
  authorId?: Types.ObjectId | string;
  type?: PostType;
  content?: string;
  withMedia?: boolean;
  mediaCount?: number;
  withPoll?: boolean;
  hashtags?: string[];
  mentions?: Types.ObjectId[];
  visibility?: PostVisibility;
  likesCount?: number;
  commentsCount?: number;
  repostsCount?: number;
  isPinned?: boolean;
  isHidden?: boolean;
  isReply?: boolean;
  replyToId?: Types.ObjectId;
  isQuote?: boolean;
  quotedPostId?: Types.ObjectId;
}

// ==================== COUNTER ====================

let postCounter = 0;

function getNextCounter(): number {
  return ++postCounter;
}

export function resetPostCounter(): void {
  postCounter = 0;
}

// ==================== HELPERS ====================

/**
 * Generate random hashtags
 */
function generateHashtags(count = 2): string[] {
  const tags = ['test', 'coding', 'dev', 'tech', 'news', 'trending', 'viral'];
  const result: string[] = [];

  for (let i = 0; i < count; i++) {
    result.push(tags[i % tags.length] + postCounter);
  }

  return result;
}

/**
 * Generate media items
 */
function generateMedia(count = 1, type: 'image' | 'video' = 'image'): MediaItem[] {
  const media: MediaItem[] = [];

  for (let i = 0; i < count; i++) {
    if (type === 'image') {
      media.push({
        url: `https://storage.example.com/images/test-image-${postCounter}-${i}.jpg`,
        type: 'image',
        width: 1080,
        height: 1080,
        blurhash: 'LEHV6nWB2yk8pyo0adR*.7kCMdnj',
      });
    } else {
      media.push({
        url: `https://storage.example.com/videos/test-video-${postCounter}-${i}.mp4`,
        type: 'video',
        width: 1920,
        height: 1080,
        duration: 30,
        thumbnail: `https://storage.example.com/thumbnails/test-thumb-${postCounter}-${i}.jpg`,
        blurhash: 'LEHV6nWB2yk8pyo0adR*.7kCMdnj',
      });
    }
  }

  return media;
}

/**
 * Generate poll options
 */
function generatePollOptions(count = 4): PollOption[] {
  const options: PollOption[] = [];

  for (let i = 0; i < count; i++) {
    options.push({
      id: new Types.ObjectId().toString(),
      text: `Option ${i + 1}`,
      votesCount: 0,
    });
  }

  return options;
}

// ==================== FACTORY ====================

/**
 * Create post data
 */
export function createPostData(options: CreatePostOptions = {}): PostData {
  const counter = getNextCounter();
  const authorId = options.authorId
    ? new Types.ObjectId(options.authorId.toString())
    : new Types.ObjectId();

  const type = options.type || 'text';

  const post: PostData = {
    authorId,
    type,
    content: options.content || `This is test post #${counter}`,
    hashtags: options.hashtags || generateHashtags(2),
    mentions: options.mentions || [],
    visibility: options.visibility || 'public',
    replySettings: 'everyone',
    stats: {
      likesCount: options.likesCount || 0,
      dislikesCount: 0,
      commentsCount: options.commentsCount || 0,
      repostsCount: options.repostsCount || 0,
      viewsCount: 0,
    },
    isEdited: false,
    isPinned: options.isPinned || false,
    isHidden: options.isHidden || false,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  if (options.withId) {
    post._id = new Types.ObjectId();
  }

  // Add media for image/video posts
  if (options.withMedia || type === 'image') {
    post.media = generateMedia(options.mediaCount || 1, 'image');
  }

  if (type === 'video') {
    post.media = generateMedia(1, 'video');
  }

  // Add poll for poll posts
  if (options.withPoll || type === 'poll') {
    post.poll = {
      question: `Poll question #${counter}`,
      options: generatePollOptions(4),
      endsAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
      allowMultiple: false,
      totalVotes: 0,
    };
  }

  // Reply to another post
  if (options.isReply && options.replyToId) {
    post.replyToId = options.replyToId;
  }

  // Quote post
  if (options.isQuote && options.quotedPostId) {
    post.quotedPostId = options.quotedPostId;
  }

  return post;
}

/**
 * Create multiple posts
 */
export function createPostsData(
  count: number,
  options: CreatePostOptions = {}
): PostData[] {
  const posts: PostData[] = [];

  for (let i = 0; i < count; i++) {
    posts.push(createPostData(options));
  }

  return posts;
}

// ==================== PRESET FACTORIES ====================

/**
 * Create text post
 */
export function createTextPost(
  authorId: Types.ObjectId | string,
  content?: string
): PostData {
  return createPostData({
    withId: true,
    authorId,
    type: 'text',
    content,
  });
}

/**
 * Create image post
 */
export function createImagePost(
  authorId: Types.ObjectId | string,
  imageCount = 1
): PostData {
  return createPostData({
    withId: true,
    authorId,
    type: 'image',
    withMedia: true,
    mediaCount: imageCount,
  });
}

/**
 * Create video post
 */
export function createVideoPost(authorId: Types.ObjectId | string): PostData {
  return createPostData({
    withId: true,
    authorId,
    type: 'video',
  });
}

/**
 * Create poll post
 */
export function createPollPost(authorId: Types.ObjectId | string): PostData {
  return createPostData({
    withId: true,
    authorId,
    type: 'poll',
    withPoll: true,
  });
}

/**
 * Create popular post with interactions
 */
export function createPopularPost(
  authorId: Types.ObjectId | string,
  likesCount = 1000
): PostData {
  return createPostData({
    withId: true,
    authorId,
    likesCount,
    commentsCount: Math.floor(likesCount / 10),
    repostsCount: Math.floor(likesCount / 20),
  });
}

/**
 * Create reply post
 */
export function createReplyPost(
  authorId: Types.ObjectId | string,
  replyToId: Types.ObjectId | string
): PostData {
  return createPostData({
    withId: true,
    authorId,
    isReply: true,
    replyToId: new Types.ObjectId(replyToId.toString()),
    content: 'This is a reply',
  });
}

/**
 * Create quote post
 */
export function createQuotePost(
  authorId: Types.ObjectId | string,
  quotedPostId: Types.ObjectId | string
): PostData {
  return createPostData({
    withId: true,
    authorId,
    isQuote: true,
    quotedPostId: new Types.ObjectId(quotedPostId.toString()),
    content: 'Quoting this post',
  });
}

// ==================== INPUT DATA ====================

/**
 * Create post creation input
 */
export function createPostInput(overrides?: Partial<{
  type: PostType;
  content: string;
  mediaUrls: string[];
  visibility: PostVisibility;
  hashtags: string[];
}>): Record<string, unknown> {
  const counter = getNextCounter();

  return {
    type: overrides?.type || 'text',
    content: overrides?.content || `New post content #${counter}`,
    mediaUrls: overrides?.mediaUrls,
    visibility: overrides?.visibility || 'public',
    hashtags: overrides?.hashtags,
  };
}

/**
 * Create poll creation input
 */
export function createPollInput(overrides?: Partial<{
  question: string;
  options: string[];
  duration: number;
  allowMultiple: boolean;
}>): Record<string, unknown> {
  return {
    type: 'poll',
    poll: {
      question: overrides?.question || 'What do you prefer?',
      options: overrides?.options || ['Option A', 'Option B', 'Option C'],
      duration: overrides?.duration || 86400, // 24 hours in seconds
      allowMultiple: overrides?.allowMultiple || false,
    },
  };
}
