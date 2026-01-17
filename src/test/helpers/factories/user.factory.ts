// backend/test/helpers/factories/user.factory.ts

/**
 * User Factory
 * Factory for generating test user data
 */

import { Types } from 'mongoose';
import { hashPassword } from '../auth.js';

// ==================== TYPES ====================

export interface UserData {
  _id?: Types.ObjectId;
  username: string;
  email: string;
  passwordHash: string;
  displayName: string;
  avatar?: string;
  coverImage?: string;
  bio?: string;
  website?: string;
  birthDate?: Date;
  gender?: 'male' | 'female' | 'other' | 'prefer_not_to_say';
  isPrivate: boolean;
  isVerified: boolean;
  stats: {
    postsCount: number;
    followersCount: number;
    followingCount: number;
    likesCount: number;
  };
  subscription: {
    plan: 'free' | 'premium' | 'business';
    expiresAt?: Date;
    subscribedAt?: Date;
  };
  status: 'active' | 'suspended' | 'banned' | 'deleted';
  banReason?: string;
  suspendedUntil?: Date;
  verification: {
    email: boolean;
    phone: boolean;
    identity: boolean;
  };
  modules: {
    dating: boolean;
    listings: boolean;
  };
  fcmTokens: Array<{
    token: string;
    deviceId: string;
    platform: 'ios' | 'android' | 'web';
    createdAt: Date;
  }>;
  createdAt: Date;
  updatedAt: Date;
  lastSeenAt?: Date;
}

export interface CreateUserOptions {
  withId?: boolean;
  withPassword?: string;
  premium?: boolean;
  verified?: boolean;
  banned?: boolean;
  suspended?: boolean;
  withDating?: boolean;
  withListings?: boolean;
  followersCount?: number;
  followingCount?: number;
  postsCount?: number;
}

// ==================== COUNTER ====================

let userCounter = 0;

function getNextCounter(): number {
  return ++userCounter;
}

export function resetUserCounter(): void {
  userCounter = 0;
}

// ==================== FACTORY ====================

/**
 * Create user data
 */
export async function createUserData(options: CreateUserOptions = {}): Promise<UserData> {
  const counter = getNextCounter();
  const timestamp = Date.now();

  const password = options.withPassword || 'TestPassword123!';
  const passwordHash = await hashPassword(password);

  const user: UserData = {
    username: `testuser${counter}`,
    email: `testuser${counter}@example.com`,
    passwordHash,
    displayName: `Test User ${counter}`,
    isPrivate: false,
    isVerified: options.verified || false,
    stats: {
      postsCount: options.postsCount || 0,
      followersCount: options.followersCount || 0,
      followingCount: options.followingCount || 0,
      likesCount: 0,
    },
    subscription: {
      plan: options.premium ? 'premium' : 'free',
      ...(options.premium && {
        expiresAt: new Date(timestamp + 30 * 24 * 60 * 60 * 1000), // 30 days
        subscribedAt: new Date(),
      }),
    },
    status: options.banned ? 'banned' : options.suspended ? 'suspended' : 'active',
    verification: {
      email: true,
      phone: false,
      identity: options.verified || false,
    },
    modules: {
      dating: options.withDating || false,
      listings: options.withListings || false,
    },
    fcmTokens: [],
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  if (options.withId) {
    user._id = new Types.ObjectId();
  }

  if (options.banned) {
    user.banReason = 'Test ban reason';
  }

  if (options.suspended) {
    user.suspendedUntil = new Date(timestamp + 24 * 60 * 60 * 1000); // 24 hours
  }

  return user;
}

/**
 * Create multiple users
 */
export async function createUsersData(
  count: number,
  options: CreateUserOptions = {}
): Promise<UserData[]> {
  const users: UserData[] = [];

  for (let i = 0; i < count; i++) {
    users.push(await createUserData(options));
  }

  return users;
}

/**
 * Create user with specific username/email
 */
export async function createNamedUserData(
  username: string,
  email: string,
  options: CreateUserOptions = {}
): Promise<UserData> {
  const user = await createUserData(options);
  user.username = username;
  user.email = email;
  user.displayName = username.charAt(0).toUpperCase() + username.slice(1);
  return user;
}

// ==================== PRESET FACTORIES ====================

/**
 * Create regular active user
 */
export async function createActiveUser(): Promise<UserData> {
  return createUserData({ withId: true });
}

/**
 * Create premium user
 */
export async function createPremiumUser(): Promise<UserData> {
  return createUserData({ withId: true, premium: true });
}

/**
 * Create verified user
 */
export async function createVerifiedUser(): Promise<UserData> {
  return createUserData({ withId: true, verified: true });
}

/**
 * Create banned user
 */
export async function createBannedUser(): Promise<UserData> {
  return createUserData({ withId: true, banned: true });
}

/**
 * Create suspended user
 */
export async function createSuspendedUser(): Promise<UserData> {
  return createUserData({ withId: true, suspended: true });
}

/**
 * Create user with dating module enabled
 */
export async function createDatingUser(): Promise<UserData> {
  return createUserData({ withId: true, withDating: true });
}

/**
 * Create user with followers
 */
export async function createPopularUser(followersCount = 1000): Promise<UserData> {
  return createUserData({
    withId: true,
    verified: true,
    followersCount,
    postsCount: 100,
  });
}

// ==================== MINIMAL DATA ====================

/**
 * Create minimal user data for registration
 */
export function createRegistrationData(overrides?: Partial<{
  email: string;
  username: string;
  displayName: string;
  password: string;
}>): {
  email: string;
  username: string;
  displayName: string;
  password: string;
} {
  const counter = getNextCounter();

  return {
    email: overrides?.email || `newuser${counter}@example.com`,
    username: overrides?.username || `newuser${counter}`,
    displayName: overrides?.displayName || `New User ${counter}`,
    password: overrides?.password || 'TestPassword123!',
  };
}

/**
 * Create login credentials
 */
export function createLoginData(
  email: string,
  password = 'TestPassword123!'
): { email: string; password: string } {
  return { email, password };
}

// ==================== PROFILE UPDATE DATA ====================

/**
 * Create profile update data
 */
export function createProfileUpdateData(overrides?: Partial<{
  displayName: string;
  bio: string;
  website: string;
  avatar: string;
}>): Record<string, unknown> {
  return {
    displayName: overrides?.displayName,
    bio: overrides?.bio,
    website: overrides?.website,
    avatar: overrides?.avatar,
  };
}
