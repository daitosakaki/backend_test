// backend/src/shared/utils/token.ts

/**
 * Token Utilities
 * Functions for generating various tokens and codes
 */

import crypto from 'crypto';

// ==================== RANDOM TOKENS ====================

/**
 * Generate a cryptographically secure random token
 */
export function generateToken(length = 32): string {
  return crypto.randomBytes(length).toString('hex');
}

/**
 * Generate a URL-safe random token (base64url)
 */
export function generateUrlSafeToken(length = 32): string {
  return crypto.randomBytes(length).toString('base64url');
}

/**
 * Generate a random alphanumeric string
 */
export function generateAlphanumeric(length = 16): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  const randomBytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i++) {
    result += chars[randomBytes[i] % chars.length];
  }
  return result;
}

// ==================== VERIFICATION CODES ====================

/**
 * Generate a numeric verification code (e.g., for SMS/email)
 */
export function generateVerificationCode(digits = 6): string {
  const max = Math.pow(10, digits) - 1;
  const min = Math.pow(10, digits - 1);
  const randomNumber = crypto.randomInt(min, max + 1);
  return randomNumber.toString();
}

/**
 * Generate a 4-digit PIN
 */
export function generatePin(): string {
  return generateVerificationCode(4);
}

/**
 * Generate a 6-digit OTP
 */
export function generateOtp(): string {
  return generateVerificationCode(6);
}

// ==================== DEVICE & SESSION IDS ====================

/**
 * Generate a unique device ID
 */
export function generateDeviceId(): string {
  return `device_${crypto.randomUUID()}`;
}

/**
 * Generate a session ID
 */
export function generateSessionId(): string {
  return crypto.randomUUID();
}

// ==================== HASH FUNCTIONS ====================

/**
 * Hash a string using SHA-256
 */
export function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

/**
 * Hash a string using SHA-512
 */
export function sha512(input: string): string {
  return crypto.createHash('sha512').update(input).digest('hex');
}

/**
 * Create HMAC signature
 */
export function hmacSign(data: string, secret: string, algorithm = 'sha256'): string {
  return crypto.createHmac(algorithm, secret).update(data).digest('hex');
}

/**
 * Verify HMAC signature
 */
export function hmacVerify(data: string, signature: string, secret: string, algorithm = 'sha256'): boolean {
  const expected = hmacSign(data, secret, algorithm);
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

// ==================== TOKEN HASHING ====================

/**
 * Hash a token for secure storage (e.g., refresh tokens)
 */
export function hashToken(token: string): string {
  return sha256(token);
}

/**
 * Verify a token against its hash
 */
export function verifyTokenHash(token: string, hash: string): boolean {
  const tokenHash = sha256(token);
  try {
    return crypto.timingSafeEqual(Buffer.from(tokenHash), Buffer.from(hash));
  } catch {
    return false;
  }
}

// ==================== EXPIRY UTILITIES ====================

/**
 * Generate expiry date from duration string
 * @param duration - e.g., '15m', '1h', '7d', '30d'
 */
export function getExpiryDate(duration: string): Date {
  const match = duration.match(/^(\d+)([smhd])$/);
  if (!match) {
    throw new Error(`Invalid duration format: ${duration}`);
  }

  const value = parseInt(match[1], 10);
  const unit = match[2];

  const now = new Date();
  switch (unit) {
    case 's':
      return new Date(now.getTime() + value * 1000);
    case 'm':
      return new Date(now.getTime() + value * 60 * 1000);
    case 'h':
      return new Date(now.getTime() + value * 60 * 60 * 1000);
    case 'd':
      return new Date(now.getTime() + value * 24 * 60 * 60 * 1000);
    default:
      throw new Error(`Invalid duration unit: ${unit}`);
  }
}

/**
 * Check if a date has expired
 */
export function isExpired(date: Date): boolean {
  return date.getTime() < Date.now();
}

/**
 * Get remaining time in milliseconds
 */
export function getRemainingTime(expiryDate: Date): number {
  return Math.max(0, expiryDate.getTime() - Date.now());
}
