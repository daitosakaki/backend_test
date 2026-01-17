// backend/src/modules/social/posts/posts.schema.ts

/**
 * Posts Module Schemas
 * Zod validation and Fastify JSON Schema definitions
 */

import { z } from 'zod';

// ==================== CONSTANTS ====================

export const POST_LIMITS = {
  TEXT_MAX: 2000,
  MEDIA_MAX: 10,
  POLL_QUESTION_MAX: 200,
  POLL_OPTION_MAX: 100,
  POLL_OPTIONS_MIN: 2,
  POLL_OPTIONS_MAX: 6,
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 50,
};

// ==================== ZOD SCHEMAS ====================

// Media schema
const mediaSchema = z.object({
  type: z.enum(['image', 'video']),
  url: z.string().url(),
  thumbnailUrl: z.string().url().optional(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
  duration: z.number().positive().optional(),
  blurhash: z.string().optional(),
});

// Poll creation schema
const pollCreateSchema = z.object({
  question: z.string().min(1).max(POST_LIMITS.POLL_QUESTION_MAX),
  options: z
    .array(z.string().min(1).max(POST_LIMITS.POLL_OPTION_MAX))
    .min(POST_LIMITS.POLL_OPTIONS_MIN)
    .max(POST_LIMITS.POLL_OPTIONS_MAX),
  endsAt: z.string().datetime().optional(),
  allowMultiple: z.boolean().default(false),
});

// Location schema
const locationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  name: z.string().max(200).optional(),
});

// Create post
export const createPostBodySchema = z
  .object({
    type: z.enum(['text', 'image', 'video', 'poll']),
    text: z.string().max(POST_LIMITS.TEXT_MAX).optional(),
    media: z.array(mediaSchema).max(POST_LIMITS.MEDIA_MAX).optional(),
    poll: pollCreateSchema.optional(),
    visibility: z.enum(['public', 'private', 'followers']).default('public'),
    location: locationSchema.optional(),
    commentsDisabled: z.boolean().default(false),
  })
  .refine(
    (data) => {
      // Text or poll posts must have text or poll
      if (data.type === 'text' && !data.text) return false;
      if (data.type === 'poll' && !data.poll) return false;
      // Image/video posts must have media
      if ((data.type === 'image' || data.type === 'video') && (!data.media || data.media.length === 0)) return false;
      return true;
    },
    { message: 'Content is required for the specified post type' }
  );

// Update post
export const updatePostBodySchema = z.object({
  text: z.string().max(POST_LIMITS.TEXT_MAX).optional(),
  visibility: z.enum(['public', 'private', 'followers']).optional(),
  commentsDisabled: z.boolean().optional(),
});

// Create quote
export const createQuoteBodySchema = z.object({
  text: z.string().max(POST_LIMITS.TEXT_MAX).optional(),
  visibility: z.enum(['public', 'private', 'followers']).default('public'),
});

// Vote poll
export const votePollBodySchema = z.object({
  optionIds: z.array(z.string()).min(1),
});

// Search posts
export const searchPostsQuerySchema = z.object({
  q: z.string().min(1).max(100),
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(POST_LIMITS.MAX_PAGE_SIZE).default(POST_LIMITS.DEFAULT_PAGE_SIZE),
});

// Pagination
export const paginationQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(POST_LIMITS.MAX_PAGE_SIZE).default(POST_LIMITS.DEFAULT_PAGE_SIZE),
});

// ==================== TYPE EXPORTS ====================

export type CreatePostBody = z.infer<typeof createPostBodySchema>;
export type UpdatePostBody = z.infer<typeof updatePostBodySchema>;
export type CreateQuoteBody = z.infer<typeof createQuoteBodySchema>;
export type VotePollBody = z.infer<typeof votePollBodySchema>;
export type SearchPostsQuery = z.infer<typeof searchPostsQuerySchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

// ==================== FASTIFY JSON SCHEMAS ====================

// Author schema (reusable)
const authorSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    username: { type: 'string' },
    displayName: { type: 'string' },
    avatar: { type: 'string', nullable: true },
    isVerified: { type: 'boolean' },
  },
};

// Post stats schema
const statsSchema = {
  type: 'object',
  properties: {
    likesCount: { type: 'number' },
    dislikesCount: { type: 'number' },
    commentsCount: { type: 'number' },
    repostsCount: { type: 'number' },
    quotesCount: { type: 'number' },
    viewsCount: { type: 'number' },
    bookmarksCount: { type: 'number' },
  },
};

// Media schema
const mediaJsonSchema = {
  type: 'object',
  properties: {
    type: { type: 'string', enum: ['image', 'video'] },
    url: { type: 'string' },
    thumbnailUrl: { type: 'string', nullable: true },
    width: { type: 'number', nullable: true },
    height: { type: 'number', nullable: true },
    duration: { type: 'number', nullable: true },
    blurhash: { type: 'string', nullable: true },
  },
};

// Poll schema
const pollJsonSchema = {
  type: 'object',
  properties: {
    question: { type: 'string' },
    options: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          text: { type: 'string' },
          votesCount: { type: 'number' },
        },
      },
    },
    totalVotes: { type: 'number' },
    endsAt: { type: 'string', format: 'date-time', nullable: true },
    allowMultiple: { type: 'boolean' },
  },
};

// Full post schema
const postSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    author: authorSchema,
    type: { type: 'string', enum: ['text', 'image', 'video', 'poll'] },
    content: {
      type: 'object',
      properties: {
        text: { type: 'string', nullable: true },
        media: { type: 'array', items: mediaJsonSchema, nullable: true },
        poll: { ...pollJsonSchema, nullable: true },
      },
    },
    visibility: { type: 'string', enum: ['public', 'private', 'followers'] },
    stats: statsSchema,
    hashtags: { type: 'array', items: { type: 'string' } },
    isPinned: { type: 'boolean' },
    commentsDisabled: { type: 'boolean' },
    isLiked: { type: 'boolean' },
    isDisliked: { type: 'boolean' },
    isReposted: { type: 'boolean' },
    isBookmarked: { type: 'boolean' },
    createdAt: { type: 'string', format: 'date-time' },
  },
};

// Get post schema
export const getPostSchema = {
  params: {
    type: 'object',
    required: ['id'],
    properties: {
      id: { type: 'string' },
    },
  },
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: postSchema,
      },
    },
  },
};

// Get posts list schema
export const getPostsSchema = {
  querystring: {
    type: 'object',
    properties: {
      cursor: { type: 'string' },
      limit: { type: 'number', minimum: 1, maximum: POST_LIMITS.MAX_PAGE_SIZE },
      authorId: { type: 'string' },
    },
  },
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: { type: 'array', items: postSchema },
        pagination: {
          type: 'object',
          properties: {
            hasMore: { type: 'boolean' },
            nextCursor: { type: 'string', nullable: true },
          },
        },
      },
    },
  },
};

// Create post schema
export const createPostSchema = {
  body: {
    type: 'object',
    required: ['type'],
    properties: {
      type: { type: 'string', enum: ['text', 'image', 'video', 'poll'] },
      text: { type: 'string', maxLength: POST_LIMITS.TEXT_MAX },
      media: { type: 'array', items: mediaJsonSchema, maxItems: POST_LIMITS.MEDIA_MAX },
      poll: {
        type: 'object',
        properties: {
          question: { type: 'string', maxLength: POST_LIMITS.POLL_QUESTION_MAX },
          options: { type: 'array', items: { type: 'string' } },
          endsAt: { type: 'string', format: 'date-time' },
          allowMultiple: { type: 'boolean' },
        },
      },
      visibility: { type: 'string', enum: ['public', 'private', 'followers'] },
      commentsDisabled: { type: 'boolean' },
    },
  },
  response: {
    201: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: postSchema,
      },
    },
  },
};

// Delete post schema
export const deletePostSchema = {
  params: {
    type: 'object',
    required: ['id'],
    properties: {
      id: { type: 'string' },
    },
  },
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
      },
    },
  },
};

// Interaction response schema
export const interactionResponseSchema = {
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: {
          type: 'object',
          properties: {
            likesCount: { type: 'number' },
            dislikesCount: { type: 'number' },
            repostsCount: { type: 'number' },
          },
        },
      },
    },
  },
};
