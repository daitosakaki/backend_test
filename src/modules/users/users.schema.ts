// backend/src/modules/users/users.schema.ts

/**
 * Users Module Schemas
 * Zod validation schemas and Fastify JSON Schema definitions
 */

import { z } from 'zod';

// ==================== CONSTANTS ====================

export const LIMITS = {
  USERNAME_MIN: 3,
  USERNAME_MAX: 20,
  DISPLAY_NAME_MAX: 50,
  BIO_MAX: 500,
  WEBSITE_MAX: 200,
  MUTED_WORDS_MAX: 100,
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 50,
};

// ==================== ZOD SCHEMAS ====================

// Username validation
export const usernameSchema = z
  .string()
  .min(LIMITS.USERNAME_MIN)
  .max(LIMITS.USERNAME_MAX)
  .regex(/^[a-z0-9_]+$/, 'Username can only contain lowercase letters, numbers, and underscores');

// Profile update
export const updateProfileBodySchema = z.object({
  displayName: z.string().min(1).max(LIMITS.DISPLAY_NAME_MAX).optional(),
  bio: z.string().max(LIMITS.BIO_MAX).optional(),
  website: z.string().url().max(LIMITS.WEBSITE_MAX).optional().nullable(),
  avatar: z.string().url().optional(),
  coverImage: z.string().url().optional(),
  isPrivate: z.boolean().optional(),
});

// Settings update
export const updateSettingsBodySchema = z.object({
  privacy: z
    .object({
      whoCanDM: z.enum(['everyone', 'followers', 'none']).optional(),
      whoCanTag: z.enum(['everyone', 'followers', 'none']).optional(),
      whoCanSeeFollowers: z.enum(['everyone', 'followers', 'none']).optional(),
      hideFromSearch: z.boolean().optional(),
      hideFromContacts: z.boolean().optional(),
    })
    .optional(),
  content: z
    .object({
      sensitiveContentFilter: z.boolean().optional(),
      mutedWords: z.array(z.string()).max(LIMITS.MUTED_WORDS_MAX).optional(),
      contentLanguages: z.array(z.string()).optional(),
      autoPlayVideos: z.enum(['always', 'wifi', 'never']).optional(),
    })
    .optional(),
  display: z
    .object({
      theme: z.enum(['light', 'dark', 'system']).optional(),
      language: z.string().max(10).optional(),
      dataSaver: z.boolean().optional(),
      reduceMotion: z.boolean().optional(),
      hapticFeedback: z.boolean().optional(),
    })
    .optional(),
  notifications: z
    .object({
      push: z.boolean().optional(),
      email: z.boolean().optional(),
      sms: z.boolean().optional(),
      likes: z.boolean().optional(),
      comments: z.boolean().optional(),
      mentions: z.boolean().optional(),
      follows: z.boolean().optional(),
      messages: z.boolean().optional(),
      quietHours: z
        .object({
          enabled: z.boolean().optional(),
          startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
          endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
        })
        .optional(),
    })
    .optional(),
});

// Location update
export const updateLocationBodySchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  city: z.string().max(100).optional(),
  country: z.string().max(100).optional(),
});

// Public key upload
export const uploadPublicKeyBodySchema = z.object({
  publicKey: z.string().min(1).max(1000),
  deviceId: z.string().uuid(),
  deviceName: z.string().max(100).optional(),
  platform: z.enum(['ios', 'android', 'web']).optional(),
});

// FCM token registration
export const registerFCMTokenBodySchema = z.object({
  token: z.string().min(1).max(500),
  deviceId: z.string().uuid(),
  platform: z.enum(['ios', 'android', 'web']),
});

// Search params
export const searchUsersParamsSchema = z.object({
  q: z.string().min(1).max(100),
  limit: z.coerce.number().min(1).max(LIMITS.MAX_PAGE_SIZE).default(LIMITS.DEFAULT_PAGE_SIZE),
  cursor: z.string().optional(),
});

// Pagination params
export const paginationParamsSchema = z.object({
  limit: z.coerce.number().min(1).max(LIMITS.MAX_PAGE_SIZE).default(LIMITS.DEFAULT_PAGE_SIZE),
  cursor: z.string().optional(),
});

// ==================== TYPE EXPORTS ====================

export type UpdateProfileBody = z.infer<typeof updateProfileBodySchema>;
export type UpdateSettingsBody = z.infer<typeof updateSettingsBodySchema>;
export type UpdateLocationBody = z.infer<typeof updateLocationBodySchema>;
export type UploadPublicKeyBody = z.infer<typeof uploadPublicKeyBodySchema>;
export type RegisterFCMTokenBody = z.infer<typeof registerFCMTokenBodySchema>;
export type SearchUsersParams = z.infer<typeof searchUsersParamsSchema>;
export type PaginationParams = z.infer<typeof paginationParamsSchema>;

// ==================== FASTIFY JSON SCHEMAS ====================

// User response schema
const userResponseSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    username: { type: 'string' },
    displayName: { type: 'string' },
    email: { type: 'string' },
    avatar: { type: 'string', nullable: true },
    coverImage: { type: 'string', nullable: true },
    bio: { type: 'string', nullable: true },
    website: { type: 'string', nullable: true },
    isPrivate: { type: 'boolean' },
    isVerified: { type: 'boolean' },
    stats: {
      type: 'object',
      properties: {
        postsCount: { type: 'number' },
        followersCount: { type: 'number' },
        followingCount: { type: 'number' },
      },
    },
    createdAt: { type: 'string', format: 'date-time' },
  },
};

// Public user response (for other users)
const publicUserResponseSchema = {
  type: 'object',
  properties: {
    ...userResponseSchema.properties,
    isFollowing: { type: 'boolean' },
    isFollowedBy: { type: 'boolean' },
    isBlocked: { type: 'boolean' },
    followStatus: { type: 'string', enum: ['following', 'pending', 'none'] },
  },
};

// Get current user schema
export const getMeSchema = {
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: userResponseSchema,
      },
    },
  },
};

// Get user by ID/username schema
export const getUserSchema = {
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
        data: publicUserResponseSchema,
      },
    },
  },
};

// Update profile schema
export const updateProfileSchema = {
  body: {
    type: 'object',
    properties: {
      displayName: { type: 'string', maxLength: LIMITS.DISPLAY_NAME_MAX },
      bio: { type: 'string', maxLength: LIMITS.BIO_MAX },
      website: { type: 'string', format: 'uri', nullable: true },
      avatar: { type: 'string', format: 'uri' },
      coverImage: { type: 'string', format: 'uri' },
      isPrivate: { type: 'boolean' },
    },
  },
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: userResponseSchema,
      },
    },
  },
};

// Get settings schema
export const getSettingsSchema = {
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: {
          type: 'object',
          properties: {
            privacy: {
              type: 'object',
              properties: {
                whoCanDM: { type: 'string' },
                whoCanTag: { type: 'string' },
                whoCanSeeFollowers: { type: 'string' },
                hideFromSearch: { type: 'boolean' },
                hideFromContacts: { type: 'boolean' },
                twoFactorEnabled: { type: 'boolean' },
              },
            },
            content: {
              type: 'object',
              properties: {
                sensitiveContentFilter: { type: 'boolean' },
                mutedWords: { type: 'array', items: { type: 'string' } },
                autoPlayVideos: { type: 'string' },
              },
            },
            display: {
              type: 'object',
              properties: {
                theme: { type: 'string' },
                language: { type: 'string' },
                dataSaver: { type: 'boolean' },
              },
            },
          },
        },
      },
    },
  },
};

// Followers/Following list schema
export const getFollowListSchema = {
  params: {
    type: 'object',
    required: ['id'],
    properties: {
      id: { type: 'string' },
    },
  },
  querystring: {
    type: 'object',
    properties: {
      cursor: { type: 'string' },
      limit: { type: 'number', minimum: 1, maximum: LIMITS.MAX_PAGE_SIZE },
    },
  },
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              username: { type: 'string' },
              displayName: { type: 'string' },
              avatar: { type: 'string', nullable: true },
              isVerified: { type: 'boolean' },
              isFollowing: { type: 'boolean' },
              isFollowedBy: { type: 'boolean' },
            },
          },
        },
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

// Follow user schema
export const followUserSchema = {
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
        data: {
          type: 'object',
          properties: {
            status: { type: 'string', enum: ['following', 'pending'] },
          },
        },
      },
    },
  },
};

// Search users schema
export const searchUsersSchema = {
  querystring: {
    type: 'object',
    required: ['q'],
    properties: {
      q: { type: 'string', minLength: 1 },
      limit: { type: 'number', minimum: 1, maximum: LIMITS.MAX_PAGE_SIZE },
    },
  },
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              username: { type: 'string' },
              displayName: { type: 'string' },
              avatar: { type: 'string', nullable: true },
              isVerified: { type: 'boolean' },
              isFollowing: { type: 'boolean' },
            },
          },
        },
      },
    },
  },
};

// Public keys schema
export const getPublicKeysSchema = {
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
        data: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              publicKey: { type: 'string' },
              deviceId: { type: 'string' },
              deviceName: { type: 'string' },
              isActive: { type: 'boolean' },
            },
          },
        },
      },
    },
  },
};

// Blocked users schema
export const getBlockedUsersSchema = {
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              username: { type: 'string' },
              displayName: { type: 'string' },
              avatar: { type: 'string', nullable: true },
              blockedAt: { type: 'string', format: 'date-time' },
            },
          },
        },
      },
    },
  },
};
