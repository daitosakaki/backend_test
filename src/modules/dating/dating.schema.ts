// backend/src/modules/dating/dating.schema.ts

/**
 * Dating Module Validation Schemas
 * Zod schemas for request validation
 */

import { z } from 'zod';
import { Types } from 'mongoose';
import {
  MAX_PHOTOS,
  MAX_PROMPTS,
  MAX_INTERESTS,
  MAX_BIO_LENGTH,
  MAX_PROMPT_ANSWER_LENGTH,
  MIN_AGE,
  MAX_AGE,
} from './dating.types.js';

// ==================== HELPERS ====================

const objectIdSchema = z.string().refine(
  (val) => Types.ObjectId.isValid(val),
  { message: 'Invalid ObjectId format' }
);

// ==================== ENUMS ====================

export const swipeActionSchema = z.enum(['like', 'pass', 'superlike']);

export const educationSchema = z.enum([
  'high_school',
  'bachelors',
  'masters',
  'phd',
  'other',
]);

export const frequencyOptionSchema = z.enum(['never', 'sometimes', 'regularly']);

export const petOptionSchema = z.enum(['none', 'cat', 'dog', 'both', 'other']);

export const childrenOptionSchema = z.enum(['none', 'have', 'want', 'dont_want']);

export const genderPreferenceSchema = z.enum(['male', 'female', 'other']);

// ==================== PHOTO SCHEMA ====================

export const datingPhotoSchema = z.object({
  url: z.string().url(),
  order: z.number().min(0).max(MAX_PHOTOS - 1),
  isMain: z.boolean().default(false),
});

// ==================== PROMPT SCHEMA ====================

export const datingPromptSchema = z.object({
  question: z.string().max(200),
  answer: z.string().max(MAX_PROMPT_ANSWER_LENGTH),
});

// ==================== BASICS SCHEMA ====================

export const datingBasicsSchema = z.object({
  height: z.number().min(100).max(250).optional(),
  zodiac: z.string().max(50).optional(),
  education: educationSchema.optional(),
  work: z.string().max(100).optional(),
  company: z.string().max(100).optional(),
  livingIn: z.string().max(100).optional(),
  languages: z.array(z.string().max(50)).max(5).optional(),
  religion: z.string().max(50).optional(),
});

// ==================== LIFESTYLE SCHEMA ====================

export const datingLifestyleSchema = z.object({
  smoking: frequencyOptionSchema.optional(),
  drinking: frequencyOptionSchema.optional(),
  workout: frequencyOptionSchema.optional(),
  pets: petOptionSchema.optional(),
  children: childrenOptionSchema.optional(),
});

// ==================== PREFERENCES SCHEMA ====================

export const datingPreferencesSchema = z.object({
  genderPreference: z.array(genderPreferenceSchema).min(1).max(3).optional(),
  ageRange: z.object({
    min: z.number().min(MIN_AGE).max(MAX_AGE),
    max: z.number().min(MIN_AGE).max(MAX_AGE),
  }).refine(data => data.min <= data.max, {
    message: 'Min age must be less than or equal to max age',
  }).optional(),
  maxDistance: z.number().min(1).max(500).optional(),
  showMe: z.boolean().optional(),
});

// ==================== SETTINGS SCHEMA ====================

export const datingSettingsSchema = z.object({
  hideAge: z.boolean().optional(),
  hideDistance: z.boolean().optional(),
  incognitoMode: z.boolean().optional(),
});

// ==================== PROFILE SCHEMAS ====================

export const createDatingProfileSchema = z.object({
  photos: z.array(datingPhotoSchema).max(MAX_PHOTOS).optional(),
  bio: z.string().max(MAX_BIO_LENGTH).optional(),
  prompts: z.array(datingPromptSchema).max(MAX_PROMPTS).optional(),
  basics: datingBasicsSchema.optional(),
  lifestyle: datingLifestyleSchema.optional(),
  interests: z.array(z.string().max(50)).max(MAX_INTERESTS).optional(),
  preferences: datingPreferencesSchema.optional(),
  settings: datingSettingsSchema.optional(),
});

export const updateDatingProfileSchema = z.object({
  isActive: z.boolean().optional(),
  photos: z.array(datingPhotoSchema).max(MAX_PHOTOS).optional(),
  bio: z.string().max(MAX_BIO_LENGTH).optional(),
  prompts: z.array(datingPromptSchema).max(MAX_PROMPTS).optional(),
  basics: datingBasicsSchema.optional(),
  lifestyle: datingLifestyleSchema.optional(),
  interests: z.array(z.string().max(50)).max(MAX_INTERESTS).optional(),
  preferences: datingPreferencesSchema.optional(),
  settings: datingSettingsSchema.optional(),
});

// ==================== LOCATION SCHEMA ====================

export const updateLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

// ==================== SWIPE SCHEMA ====================

export const swipeSchema = z.object({
  targetId: objectIdSchema,
  action: swipeActionSchema,
});

// ==================== QUERY SCHEMAS ====================

export const discoverQuerySchema = z.object({
  limit: z.coerce.number().min(1).max(20).default(10),
});

export const matchesQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(50).default(20),
});

export const likesQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(50).default(20),
});

// ==================== PARAMS SCHEMAS ====================

export const matchIdParamsSchema = z.object({
  matchId: objectIdSchema,
});

export const userIdParamsSchema = z.object({
  userId: objectIdSchema,
});

// ==================== TYPE EXPORTS ====================

export type CreateDatingProfileInput = z.infer<typeof createDatingProfileSchema>;
export type UpdateDatingProfileInput = z.infer<typeof updateDatingProfileSchema>;
export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;
export type SwipeInput = z.infer<typeof swipeSchema>;
export type DiscoverQueryInput = z.infer<typeof discoverQuerySchema>;
export type MatchesQueryInput = z.infer<typeof matchesQuerySchema>;
export type LikesQueryInput = z.infer<typeof likesQuerySchema>;
