// backend/src/modules/dating/dating.types.ts

/**
 * Dating Module Types
 * Type definitions for dating profiles, swipes, and matches
 */

import { Types } from 'mongoose';

// ==================== ENUMS ====================

export type SwipeAction = 'like' | 'pass' | 'superlike';

export type MatchStatus = 'active' | 'unmatched';

export type Education = 'high_school' | 'bachelors' | 'masters' | 'phd' | 'other';

export type FrequencyOption = 'never' | 'sometimes' | 'regularly';

export type PetOption = 'none' | 'cat' | 'dog' | 'both' | 'other';

export type ChildrenOption = 'none' | 'have' | 'want' | 'dont_want';

export type GenderPreference = 'male' | 'female' | 'other';

// ==================== DATING PROFILE INTERFACES ====================

export interface DatingPhoto {
  url: string;
  order: number;
  isMain: boolean;
}

export interface DatingPrompt {
  question: string;
  answer: string;
}

export interface DatingBasics {
  height?: number; // cm
  zodiac?: string;
  education?: Education;
  work?: string;
  company?: string;
  livingIn?: string;
  languages?: string[];
  religion?: string;
}

export interface DatingLifestyle {
  smoking?: FrequencyOption;
  drinking?: FrequencyOption;
  workout?: FrequencyOption;
  pets?: PetOption;
  children?: ChildrenOption;
}

export interface DatingPreferences {
  genderPreference: GenderPreference[];
  ageRange: {
    min: number;
    max: number;
  };
  maxDistance: number; // km
  showMe: boolean;
}

export interface DatingSettings {
  hideAge: boolean;
  hideDistance: boolean;
  incognitoMode: boolean;
}

export interface DatingLocation {
  type: 'Point';
  coordinates: [number, number]; // [longitude, latitude]
  updatedAt?: Date;
}

export interface DatingStats {
  likesReceived: number;
  likesSent: number;
  matchesCount: number;
  superLikesReceived: number;
}

export interface DatingBoost {
  isActive: boolean;
  expiresAt?: Date;
}

export interface IDatingProfile {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  isActive: boolean;
  photos: DatingPhoto[];
  bio?: string;
  prompts: DatingPrompt[];
  basics: DatingBasics;
  lifestyle: DatingLifestyle;
  interests: string[];
  preferences: DatingPreferences;
  settings: DatingSettings;
  location?: DatingLocation;
  stats: DatingStats;
  boost: DatingBoost;
  photoVerified: boolean;
  lastActiveAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== SWIPE INTERFACES ====================

export interface ISwipe {
  _id: Types.ObjectId;
  swiperId: Types.ObjectId;
  targetId: Types.ObjectId;
  action: SwipeAction;
  createdAt: Date;
}

// ==================== MATCH INTERFACES ====================

export interface IMatch {
  _id: Types.ObjectId;
  users: [Types.ObjectId, Types.ObjectId]; // Sorted: smaller ID first
  conversationId?: Types.ObjectId;
  status: MatchStatus;
  unmatchedBy?: Types.ObjectId;
  matchedAt: Date;
  createdAt: Date;
}

// ==================== DTO TYPES ====================

export interface CreateDatingProfileDto {
  photos?: DatingPhoto[];
  bio?: string;
  prompts?: DatingPrompt[];
  basics?: DatingBasics;
  lifestyle?: DatingLifestyle;
  interests?: string[];
  preferences?: Partial<DatingPreferences>;
  settings?: Partial<DatingSettings>;
}

export interface UpdateDatingProfileDto {
  isActive?: boolean;
  photos?: DatingPhoto[];
  bio?: string;
  prompts?: DatingPrompt[];
  basics?: Partial<DatingBasics>;
  lifestyle?: Partial<DatingLifestyle>;
  interests?: string[];
  preferences?: Partial<DatingPreferences>;
  settings?: Partial<DatingSettings>;
}

export interface UpdateLocationDto {
  latitude: number;
  longitude: number;
}

export interface SwipeDto {
  targetId: string;
  action: SwipeAction;
}

export interface DiscoverQuery {
  limit?: number;
}

// ==================== RESPONSE TYPES ====================

export interface DatingProfileResponse {
  id: string;
  userId: string;
  isActive: boolean;
  photos: DatingPhoto[];
  bio?: string;
  prompts: DatingPrompt[];
  basics: DatingBasics;
  lifestyle: DatingLifestyle;
  interests: string[];
  preferences: DatingPreferences;
  settings: DatingSettings;
  stats: DatingStats;
  photoVerified: boolean;
  lastActiveAt: string;
}

export interface DiscoverProfileResponse {
  id: string;
  userId: string;
  displayName: string;
  age: number;
  photos: DatingPhoto[];
  bio?: string;
  prompts: DatingPrompt[];
  basics: DatingBasics;
  lifestyle: DatingLifestyle;
  interests: string[];
  distance?: number; // km
  photoVerified: boolean;
  isBoosted: boolean;
}

export interface SwipeResponse {
  match: boolean;
  matchId?: string;
  conversationId?: string;
}

export interface MatchResponse {
  id: string;
  user: {
    id: string;
    displayName: string;
    avatar?: string;
    age: number;
  };
  conversationId?: string;
  matchedAt: string;
}

export interface LikeReceivedResponse {
  id: string;
  user: {
    id: string;
    displayName: string;
    avatar?: string;
    age: number;
  };
  isSuperLike: boolean;
  createdAt: string;
}

// ==================== DAILY LIMITS ====================

export interface DailyLimits {
  likes: number;
  superLikes: number;
  rewinds: number;
}

export const FREE_DAILY_LIMITS: DailyLimits = {
  likes: 50,
  superLikes: 1,
  rewinds: 0,
};

export const PREMIUM_DAILY_LIMITS: DailyLimits = {
  likes: Infinity,
  superLikes: 5,
  rewinds: Infinity,
};

// ==================== CONSTANTS ====================

export const MAX_PHOTOS = 6;
export const MAX_PROMPTS = 3;
export const MAX_INTERESTS = 10;
export const MAX_BIO_LENGTH = 500;
export const MAX_PROMPT_ANSWER_LENGTH = 200;

export const MIN_AGE = 18;
export const MAX_AGE = 100;
export const DEFAULT_MIN_AGE = 18;
export const DEFAULT_MAX_AGE = 50;
export const DEFAULT_MAX_DISTANCE = 50; // km

export const BOOST_DURATION_MINUTES = 30;

export const PROMPT_QUESTIONS = [
  "I'm looking for...",
  "My ideal first date...",
  "Two truths and a lie...",
  "My simple pleasures...",
  "A life goal of mine...",
  "I'm convinced that...",
  "Dating me is like...",
  "My love language is...",
  "I get along best with people who...",
  "The key to my heart is...",
  "Together, we could...",
  "I want someone who...",
];
