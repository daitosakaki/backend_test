// backend/src/shared/utils/sanitize.ts

/**
 * Sanitization Utilities
 * Functions for input sanitization and validation
 */

// ==================== STRING SANITIZATION ====================

/**
 * Remove HTML tags from a string
 */
export function stripHtml(input: string): string {
  return input.replace(/<[^>]*>/g, '');
}

/**
 * Escape HTML special characters
 */
export function escapeHtml(input: string): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  };
  return input.replace(/[&<>"']/g, (char) => map[char]);
}

/**
 * Remove control characters from a string
 */
export function stripControlChars(input: string): string {
  // eslint-disable-next-line no-control-regex
  return input.replace(/[\x00-\x1F\x7F]/g, '');
}

/**
 * Normalize whitespace (multiple spaces to single, trim)
 */
export function normalizeWhitespace(input: string): string {
  return input.replace(/\s+/g, ' ').trim();
}

/**
 * Sanitize string for safe storage
 * Combines multiple sanitization steps
 */
export function sanitizeString(input: string): string {
  return normalizeWhitespace(stripControlChars(input));
}

/**
 * Sanitize username
 * - Lowercase
 * - Remove invalid characters
 * - Trim
 */
export function sanitizeUsername(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 20);
}

/**
 * Sanitize email
 * - Lowercase
 * - Trim
 */
export function sanitizeEmail(input: string): string {
  return input.toLowerCase().trim();
}

/**
 * Sanitize display name
 * - Trim
 * - Normalize whitespace
 * - Remove control characters
 */
export function sanitizeDisplayName(input: string): string {
  return normalizeWhitespace(stripControlChars(input)).slice(0, 50);
}

/**
 * Sanitize bio/description
 */
export function sanitizeBio(input: string): string {
  return normalizeWhitespace(stripControlChars(input)).slice(0, 500);
}

// ==================== URL SANITIZATION ====================

/**
 * Validate and sanitize URL
 */
export function sanitizeUrl(input: string): string | null {
  try {
    const url = new URL(input.trim());
    // Only allow http and https protocols
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Check if URL is valid
 */
export function isValidUrl(input: string): boolean {
  return sanitizeUrl(input) !== null;
}

// ==================== PHONE SANITIZATION ====================

/**
 * Sanitize phone number (keep only digits and +)
 */
export function sanitizePhone(input: string): string {
  return input.replace(/[^\d+]/g, '');
}

/**
 * Format phone number for display
 */
export function formatPhone(phone: string, countryCode = '+90'): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('0')) {
    return `${countryCode}${digits.slice(1)}`;
  }
  if (!phone.startsWith('+')) {
    return `${countryCode}${digits}`;
  }
  return phone;
}

// ==================== OBJECT SANITIZATION ====================

/**
 * Remove null and undefined values from an object
 */
export function removeNullish<T extends Record<string, unknown>>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([_, v]) => v != null)
  ) as Partial<T>;
}

/**
 * Remove empty strings from an object
 */
export function removeEmptyStrings<T extends Record<string, unknown>>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([_, v]) => v !== '')
  ) as Partial<T>;
}

/**
 * Pick only specified keys from an object
 */
export function pick<T extends Record<string, unknown>, K extends keyof T>(
  obj: T,
  keys: K[]
): Pick<T, K> {
  return keys.reduce((acc, key) => {
    if (key in obj) {
      acc[key] = obj[key];
    }
    return acc;
  }, {} as Pick<T, K>);
}

/**
 * Omit specified keys from an object
 */
export function omit<T extends Record<string, unknown>, K extends keyof T>(
  obj: T,
  keys: K[]
): Omit<T, K> {
  const result = { ...obj };
  keys.forEach((key) => delete result[key]);
  return result;
}

// ==================== ARRAY SANITIZATION ====================

/**
 * Remove duplicates from an array
 */
export function unique<T>(arr: T[]): T[] {
  return [...new Set(arr)];
}

/**
 * Remove falsy values from an array
 */
export function compact<T>(arr: (T | null | undefined | false | '' | 0)[]): T[] {
  return arr.filter(Boolean) as T[];
}

// ==================== HASHTAG & MENTION EXTRACTION ====================

/**
 * Extract hashtags from text
 */
export function extractHashtags(text: string): string[] {
  const matches = text.match(/#(\w+)/g);
  if (!matches) return [];
  return unique(matches.map((tag) => tag.slice(1).toLowerCase()));
}

/**
 * Extract mentions from text
 */
export function extractMentions(text: string): string[] {
  const matches = text.match(/@(\w+)/g);
  if (!matches) return [];
  return unique(matches.map((mention) => mention.slice(1).toLowerCase()));
}
