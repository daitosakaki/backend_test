// backend/src/modules/users/users.types.ts

/**
 * Users Module Types
 * Defines all TypeScript interfaces and types for user management
 */

// ==================== USER ENTITY ====================

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  email: string;
  phone?: string;
  avatar?: string;
  coverImage?: string;
  bio?: string;
  website?: string;
  isPrivate: boolean;
  isVerified: boolean;
  stats: UserStats;
  subscription?: UserSubscription;
  verification?: UserVerification;
  modules?: UserModules;
  createdAt: Date;
}

export interface UserStats {
  postsCount: number;
  followersCount: number;
  followingCount: number;
  likesCount: number;
}

export interface UserSubscription {
  plan: 'free' | 'premium' | 'business';
  expiresAt?: Date;
  subscribedAt?: Date;
}

export interface UserVerification {
  email: boolean;
  phone: boolean;
  identity: boolean;
}

export interface UserModules {
  dating: boolean;
  listings: boolean;
}

export interface PublicUserProfile {
  id: string;
  username: string;
  displayName: string;
  avatar?: string;
  coverImage?: string;
  bio?: string;
  website?: string;
  isPrivate: boolean;
  isVerified: boolean;
  stats: UserStats;
  isFollowing?: boolean;
  isFollowedBy?: boolean;
  isBlocked?: boolean;
  followStatus?: 'following' | 'pending' | 'none';
  createdAt: Date;
}

// ==================== USER SETTINGS ====================

export interface UserSettings {
  privacy: PrivacySettings;
  content: ContentSettings;
  display: DisplaySettings;
  notifications: NotificationPreferences;
  location?: LocationSettings;
}

export interface PrivacySettings {
  whoCanDM: 'everyone' | 'followers' | 'none';
  whoCanTag: 'everyone' | 'followers' | 'none';
  whoCanSeeFollowers: 'everyone' | 'followers' | 'none';
  hideFromSearch: boolean;
  hideFromContacts: boolean;
  twoFactorEnabled: boolean;
}

export interface ContentSettings {
  sensitiveContentFilter: boolean;
  mutedWords: string[];
  contentLanguages: string[];
  autoPlayVideos: 'always' | 'wifi' | 'never';
}

export interface DisplaySettings {
  theme: 'light' | 'dark' | 'system';
  language: string;
  dataSaver: boolean;
  reduceMotion: boolean;
  hapticFeedback: boolean;
}

export interface NotificationPreferences {
  push: boolean;
  email: boolean;
  sms: boolean;
  likes: boolean;
  comments: boolean;
  mentions: boolean;
  follows: boolean;
  messages: boolean;
  quietHours?: {
    enabled: boolean;
    startTime?: string;
    endTime?: string;
  };
}

export interface LocationSettings {
  type: 'Point';
  coordinates: [number, number]; // [longitude, latitude]
  city?: string;
  country?: string;
  updatedAt?: Date;
}

// ==================== REQUEST BODIES ====================

export interface UpdateProfileBody {
  displayName?: string;
  bio?: string;
  website?: string | null;
  avatar?: string;
  coverImage?: string;
  isPrivate?: boolean;
}

export interface UpdateSettingsBody {
  privacy?: Partial<PrivacySettings>;
  content?: Partial<ContentSettings>;
  display?: Partial<DisplaySettings>;
  notifications?: Partial<NotificationPreferences>;
}

export interface UpdateLocationBody {
  latitude: number;
  longitude: number;
  city?: string;
  country?: string;
}

export interface UploadPublicKeyBody {
  publicKey: string;
  deviceId: string;
  deviceName?: string;
  platform?: 'ios' | 'android' | 'web';
}

export interface RegisterFCMTokenBody {
  token: string;
  deviceId: string;
  platform: 'ios' | 'android' | 'web';
}

// ==================== FOLLOW SYSTEM ====================

export interface FollowResult {
  status: 'following' | 'pending';
}

export interface FollowRelationship {
  id: string;
  followerId: string;
  followingId: string;
  status: 'active' | 'pending';
  createdAt: Date;
}

export interface FollowerInfo {
  id: string;
  username: string;
  displayName: string;
  avatar?: string;
  isVerified: boolean;
  isFollowing: boolean;
  isFollowedBy: boolean;
}

export interface FollowRequest {
  id: string;
  user: FollowerInfo;
  createdAt: Date;
}

// ==================== BLOCK SYSTEM ====================

export interface BlockedUserInfo {
  id: string;
  username: string;
  displayName: string;
  avatar?: string;
  blockedAt: Date;
}

export interface MutedUserInfo {
  id: string;
  username: string;
  displayName: string;
  avatar?: string;
  mutedAt: Date;
  muteUntil?: Date;
}

// ==================== PUBLIC KEYS (E2EE) ====================

export interface UserPublicKey {
  id: string;
  publicKey: string;
  deviceId: string;
  deviceName?: string;
  platform?: 'ios' | 'android' | 'web';
  isActive: boolean;
  lastUsedAt?: Date;
  createdAt: Date;
}

// ==================== SEARCH ====================

export interface UserSearchResult {
  id: string;
  username: string;
  displayName: string;
  avatar?: string;
  isVerified: boolean;
  isFollowing?: boolean;
}

export interface SearchUsersParams {
  query: string;
  limit?: number;
  cursor?: string;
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

export interface UserUpdatedEvent {
  userId: string;
  fields?: string[];
}

export interface UserFollowedEvent {
  followerId: string;
  followingId: string;
  status: 'active' | 'pending';
}

export interface UserBlockedEvent {
  blockerId: string;
  blockedId: string;
}

export interface UserUnblockedEvent {
  blockerId: string;
  unblockedId: string;
}
