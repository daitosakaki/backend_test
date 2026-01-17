// backend/test/helpers/auth.ts

/**
 * Authentication Test Helpers
 * Utilities for authentication in tests
 */

import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { Types } from 'mongoose';

// ==================== CONSTANTS ====================

const JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key-at-least-32-chars';
const ADMIN_JWT_SECRET = process.env.ADMIN_JWT_SECRET || 'test-admin-jwt-secret-key-32-chars';
const JWT_ACCESS_EXPIRES = process.env.JWT_ACCESS_EXPIRES || '15m';

// ==================== TYPES ====================

export interface TokenPayload {
  userId: string;
  deviceId?: string;
  type: 'access' | 'refresh';
}

export interface AdminTokenPayload {
  adminId: string;
  email: string;
  role: string;
  type: 'admin_access';
}

export interface AuthenticatedUser {
  userId: string;
  accessToken: string;
  refreshToken: string;
}

// ==================== TOKEN GENERATION ====================

/**
 * Generate access token for user
 */
export function generateAccessToken(
  userId: string | Types.ObjectId,
  deviceId?: string
): string {
  const payload: TokenPayload = {
    userId: userId.toString(),
    deviceId: deviceId || 'test-device',
    type: 'access',
  };

  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: JWT_ACCESS_EXPIRES,
  });
}

/**
 * Generate refresh token for user
 */
export function generateRefreshToken(
  userId: string | Types.ObjectId,
  deviceId?: string
): string {
  const payload: TokenPayload = {
    userId: userId.toString(),
    deviceId: deviceId || 'test-device',
    type: 'refresh',
  };

  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: '7d',
  });
}

/**
 * Generate both access and refresh tokens
 */
export function generateTokenPair(
  userId: string | Types.ObjectId,
  deviceId?: string
): { accessToken: string; refreshToken: string } {
  return {
    accessToken: generateAccessToken(userId, deviceId),
    refreshToken: generateRefreshToken(userId, deviceId),
  };
}

/**
 * Generate admin access token
 */
export function generateAdminToken(
  adminId: string | Types.ObjectId,
  email: string,
  role: string = 'admin'
): string {
  const payload: AdminTokenPayload = {
    adminId: adminId.toString(),
    email,
    role,
    type: 'admin_access',
  };

  return jwt.sign(payload, ADMIN_JWT_SECRET, {
    expiresIn: '8h',
  });
}

/**
 * Generate expired token (for testing expiration)
 */
export function generateExpiredToken(userId: string | Types.ObjectId): string {
  const payload: TokenPayload = {
    userId: userId.toString(),
    type: 'access',
  };

  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: '-1s', // Already expired
  });
}

/**
 * Generate token with invalid signature
 */
export function generateInvalidToken(userId: string | Types.ObjectId): string {
  const payload: TokenPayload = {
    userId: userId.toString(),
    type: 'access',
  };

  return jwt.sign(payload, 'wrong-secret-key-invalid-signature');
}

// ==================== TOKEN VERIFICATION ====================

/**
 * Verify access token
 */
export function verifyAccessToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as TokenPayload;
  } catch {
    return null;
  }
}

/**
 * Verify admin token
 */
export function verifyAdminToken(token: string): AdminTokenPayload | null {
  try {
    return jwt.verify(token, ADMIN_JWT_SECRET) as AdminTokenPayload;
  } catch {
    return null;
  }
}

/**
 * Decode token without verification
 */
export function decodeToken(token: string): TokenPayload | null {
  try {
    return jwt.decode(token) as TokenPayload;
  } catch {
    return null;
  }
}

// ==================== PASSWORD HELPERS ====================

/**
 * Hash password
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

/**
 * Compare password with hash
 */
export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/**
 * Generate test password
 */
export function generateTestPassword(): string {
  return 'TestPassword123!';
}

/**
 * Generate weak password (for validation testing)
 */
export function generateWeakPassword(): string {
  return 'weak';
}

// ==================== HEADER HELPERS ====================

/**
 * Create authorization header
 */
export function createAuthHeader(token: string): { authorization: string } {
  return {
    authorization: `Bearer ${token}`,
  };
}

/**
 * Create headers with authentication
 */
export function createAuthenticatedHeaders(
  token: string,
  additionalHeaders?: Record<string, string>
): Record<string, string> {
  return {
    authorization: `Bearer ${token}`,
    'content-type': 'application/json',
    ...additionalHeaders,
  };
}

// ==================== REQUEST HELPERS ====================

/**
 * Create authenticated request options for Fastify inject
 */
export function createAuthenticatedRequest(
  method: string,
  url: string,
  token: string,
  payload?: unknown
): {
  method: string;
  url: string;
  headers: Record<string, string>;
  payload?: unknown;
} {
  return {
    method,
    url,
    headers: createAuthenticatedHeaders(token),
    ...(payload && { payload }),
  };
}

/**
 * Create unauthenticated request options
 */
export function createRequest(
  method: string,
  url: string,
  payload?: unknown
): {
  method: string;
  url: string;
  headers: Record<string, string>;
  payload?: unknown;
} {
  return {
    method,
    url,
    headers: { 'content-type': 'application/json' },
    ...(payload && { payload }),
  };
}

// ==================== TEST USER CREATION ====================

/**
 * Create test user data
 */
export function createTestUserData(overrides?: Partial<{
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
  const uniqueId = Date.now().toString(36);
  
  return {
    email: overrides?.email || `test-${uniqueId}@example.com`,
    username: overrides?.username || `testuser${uniqueId}`,
    displayName: overrides?.displayName || `Test User ${uniqueId}`,
    password: overrides?.password || 'TestPassword123!',
  };
}

/**
 * Create test admin data
 */
export function createTestAdminData(overrides?: Partial<{
  email: string;
  name: string;
  password: string;
  role: string;
}>): {
  email: string;
  name: string;
  password: string;
  role: string;
} {
  const uniqueId = Date.now().toString(36);

  return {
    email: overrides?.email || `admin-${uniqueId}@example.com`,
    name: overrides?.name || `Admin ${uniqueId}`,
    password: overrides?.password || 'AdminPassword123!',
    role: overrides?.role || 'admin',
  };
}

// ==================== ASSERTION HELPERS ====================

/**
 * Assert token is valid
 */
export function assertValidToken(token: string): void {
  const payload = verifyAccessToken(token);
  if (!payload) {
    throw new Error('Token is invalid or expired');
  }
}

/**
 * Assert token is expired
 */
export function assertExpiredToken(token: string): void {
  const payload = verifyAccessToken(token);
  if (payload) {
    throw new Error('Token should be expired');
  }
}
