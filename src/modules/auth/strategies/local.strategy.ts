// backend/src/modules/auth/strategies/local.strategy.ts

/**
 * Local Strategy
 * Email/password authentication strategy
 */

import { PasswordValidation } from '../auth.types.js';

// ==================== CONSTANTS ====================

const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;

// Common weak passwords to reject
const WEAK_PASSWORDS = new Set([
  'password',
  '12345678',
  'qwerty',
  'password123',
  'admin123',
  'letmein',
  'welcome',
  'monkey',
  'dragon',
  'master',
  'login',
  'abc123',
  'iloveyou',
  'trustno1',
  '123456789',
  'qwerty123',
]);

// ==================== STRATEGY CLASS ====================

export class LocalStrategy {
  /**
   * Validate password strength
   * Returns validation result with detailed errors
   */
  validatePassword(password: string): PasswordValidation {
    const errors: string[] = [];

    // Length check
    if (password.length < PASSWORD_MIN_LENGTH) {
      errors.push(`Password must be at least ${PASSWORD_MIN_LENGTH} characters`);
    }

    if (password.length > PASSWORD_MAX_LENGTH) {
      errors.push(`Password cannot exceed ${PASSWORD_MAX_LENGTH} characters`);
    }

    // Complexity checks
    if (!/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter');
    }

    if (!/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter');
    }

    if (!/[0-9]/.test(password)) {
      errors.push('Password must contain at least one number');
    }

    if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
      errors.push('Password must contain at least one special character');
    }

    // Check for common weak passwords
    if (WEAK_PASSWORDS.has(password.toLowerCase())) {
      errors.push('Password is too common, please choose a stronger password');
    }

    // Check for sequential characters
    if (this.hasSequentialChars(password)) {
      errors.push('Password should not contain sequential characters (e.g., 123, abc)');
    }

    // Check for repeated characters
    if (this.hasRepeatedChars(password)) {
      errors.push('Password should not contain more than 3 repeated characters');
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  /**
   * Validate email format
   */
  validateEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  /**
   * Validate username format
   */
  validateUsername(username: string): boolean {
    // 3-20 characters, lowercase letters, numbers, and underscores only
    const usernameRegex = /^[a-z0-9_]{3,20}$/;
    return usernameRegex.test(username);
  }

  /**
   * Check if password contains sequential characters
   */
  private hasSequentialChars(password: string): boolean {
    const sequences = [
      '0123456789',
      'abcdefghijklmnopqrstuvwxyz',
      'qwertyuiop',
      'asdfghjkl',
      'zxcvbnm',
    ];

    const lower = password.toLowerCase();

    for (const sequence of sequences) {
      for (let i = 0; i <= sequence.length - 4; i++) {
        const substr = sequence.substring(i, i + 4);
        const reverseSubstr = substr.split('').reverse().join('');

        if (lower.includes(substr) || lower.includes(reverseSubstr)) {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Check if password has too many repeated characters
   */
  private hasRepeatedChars(password: string): boolean {
    const maxRepeats = 3;

    for (let i = 0; i <= password.length - maxRepeats; i++) {
      const char = password[i];
      let count = 1;

      for (let j = i + 1; j < password.length && password[j] === char; j++) {
        count++;
      }

      if (count > maxRepeats) {
        return true;
      }
    }

    return false;
  }

  /**
   * Generate a secure random password
   * Useful for OAuth users or temporary passwords
   */
  generateSecurePassword(length = 16): string {
    const uppercase = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const lowercase = 'abcdefghijklmnopqrstuvwxyz';
    const numbers = '0123456789';
    const special = '!@#$%^&*(),.?":{}|<>';
    const all = uppercase + lowercase + numbers + special;

    let password = '';

    // Ensure at least one of each type
    password += uppercase[Math.floor(Math.random() * uppercase.length)];
    password += lowercase[Math.floor(Math.random() * lowercase.length)];
    password += numbers[Math.floor(Math.random() * numbers.length)];
    password += special[Math.floor(Math.random() * special.length)];

    // Fill the rest randomly
    for (let i = password.length; i < length; i++) {
      password += all[Math.floor(Math.random() * all.length)];
    }

    // Shuffle the password
    return password
      .split('')
      .sort(() => Math.random() - 0.5)
      .join('');
  }

  /**
   * Calculate password entropy
   * Higher entropy = stronger password
   */
  calculatePasswordEntropy(password: string): number {
    let charsetSize = 0;

    if (/[a-z]/.test(password)) charsetSize += 26;
    if (/[A-Z]/.test(password)) charsetSize += 26;
    if (/[0-9]/.test(password)) charsetSize += 10;
    if (/[!@#$%^&*(),.?":{}|<>]/.test(password)) charsetSize += 32;
    if (/[^a-zA-Z0-9!@#$%^&*(),.?":{}|<>]/.test(password)) charsetSize += 32;

    const entropy = password.length * Math.log2(charsetSize);
    return Math.round(entropy * 100) / 100;
  }

  /**
   * Get password strength label
   */
  getPasswordStrength(password: string): 'weak' | 'fair' | 'good' | 'strong' | 'very_strong' {
    const entropy = this.calculatePasswordEntropy(password);

    if (entropy < 40) return 'weak';
    if (entropy < 60) return 'fair';
    if (entropy < 80) return 'good';
    if (entropy < 100) return 'strong';
    return 'very_strong';
  }
}
