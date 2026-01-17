// backend/src/modules/auth/auth.service.ts

/**
 * Auth Service
 * Business logic for authentication operations
 */

import { FastifyInstance } from 'fastify';
import { randomBytes, createHash } from 'crypto';
import bcrypt from 'bcrypt';
import { User } from '../users/users.model.js';
import { Session } from '../users/sessions.model.js';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import { emitter } from '../../shared/events/emitter.js';
import {
  RegisterBody,
  LoginBody,
  AuthResponse,
  TokenPair,
  SessionInfo,
  CreateSessionOptions,
  JWTAccessPayload,
  JWTRefreshPayload,
  OAuthProfile,
} from './auth.types.js';

// ==================== CONSTANTS ====================

const BCRYPT_ROUNDS = 12;
const ACCESS_TOKEN_EXPIRY = '15m';
const REFRESH_TOKEN_EXPIRY = '7d';
const ACCESS_TOKEN_EXPIRY_SECONDS = 15 * 60; // 15 minutes
const REFRESH_TOKEN_EXPIRY_SECONDS = 7 * 24 * 60 * 60; // 7 days
const EMAIL_VERIFICATION_EXPIRY = 24 * 60 * 60; // 24 hours
const PASSWORD_RESET_EXPIRY = 60 * 60; // 1 hour

// ==================== SERVICE CLASS ====================

export class AuthService {
  constructor(private fastify: FastifyInstance) {}

  // ==================== REGISTRATION ====================

  /**
   * Register a new user with email and password
   */
  async register(data: RegisterBody, ip: string, userAgent: string): Promise<AuthResponse> {
    const { email, password, username, displayName } = data;

    // Check if email already exists
    const existingEmail = await User.findOne({ email: email.toLowerCase() });
    if (existingEmail) {
      throw AppError.conflict('Email already in use', ERROR_CODES.EMAIL_TAKEN);
    }

    // Check if username already exists
    const existingUsername = await User.findOne({ username: username.toLowerCase() });
    if (existingUsername) {
      throw AppError.conflict('Username already in use', ERROR_CODES.USERNAME_TAKEN);
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    // Create user
    const user = await User.create({
      email: email.toLowerCase(),
      username: username.toLowerCase(),
      displayName,
      passwordHash,
      status: 'active',
      verification: {
        email: false,
        phone: false,
        identity: false,
      },
    });

    // Create session and generate tokens
    const tokens = await this.createSession({
      userId: user.id,
      ipAddress: ip,
      userAgent,
    });

    // Generate email verification token and send email
    await this.sendVerificationEmail(user.id);

    // Emit event
    emitter.emit('user.registered', { userId: user.id, email: user.email, username: user.username });

    return {
      user: this.formatUser(user),
      ...tokens,
    };
  }

  // ==================== LOGIN ====================

  /**
   * Login with email and password
   */
  async login(data: LoginBody, ip: string, userAgent: string): Promise<AuthResponse> {
    const { email, password, deviceId, deviceName, platform } = data;

    // Find user with password
    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');

    if (!user) {
      throw AppError.unauthorized('Invalid email or password', ERROR_CODES.INVALID_CREDENTIALS);
    }

    // Check if user is active
    if (user.status !== 'active') {
      if (user.status === 'banned') {
        throw AppError.forbidden('Account has been banned', ERROR_CODES.ACCOUNT_BANNED);
      }
      if (user.status === 'suspended') {
        throw AppError.forbidden('Account is suspended', ERROR_CODES.ACCOUNT_SUSPENDED);
      }
      throw AppError.forbidden('Account is not active', ERROR_CODES.ACCOUNT_INACTIVE);
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash!);
    if (!isPasswordValid) {
      throw AppError.unauthorized('Invalid email or password', ERROR_CODES.INVALID_CREDENTIALS);
    }

    // Create session and generate tokens
    const tokens = await this.createSession({
      userId: user.id,
      deviceId,
      deviceName,
      platform,
      ipAddress: ip,
      userAgent,
    });

    // Update last seen
    await User.updateOne({ _id: user._id }, { lastSeenAt: new Date() });

    // Emit event
    emitter.emit('user.loggedIn', { userId: user.id, deviceId, platform });

    return {
      user: this.formatUser(user),
      ...tokens,
    };
  }

  /**
   * Login or register with OAuth provider
   */
  async oauthLogin(
    profile: OAuthProfile,
    ip: string,
    userAgent: string,
    deviceId?: string,
    deviceName?: string,
    platform?: 'ios' | 'android' | 'web'
  ): Promise<AuthResponse> {
    const { provider, providerId, email, name, avatar, emailVerified } = profile;

    // Find existing user by OAuth ID or email
    let user = await User.findOne({
      $or: [{ [`oauth.${provider}`]: providerId }, { email: email.toLowerCase() }],
    });

    if (user) {
      // Link OAuth if not already linked
      if (!user.oauth?.[provider as keyof typeof user.oauth]) {
        await User.updateOne(
          { _id: user._id },
          { [`oauth.${provider}`]: providerId }
        );
      }

      // Check if user is active
      if (user.status !== 'active') {
        throw AppError.forbidden('Account is not active', ERROR_CODES.ACCOUNT_INACTIVE);
      }
    } else {
      // Create new user
      const username = await this.generateUniqueUsername(email.split('@')[0]);

      user = await User.create({
        email: email.toLowerCase(),
        username,
        displayName: name || username,
        avatar,
        passwordHash: randomBytes(32).toString('hex'), // Random password for OAuth users
        oauth: { [provider]: providerId },
        status: 'active',
        verification: {
          email: emailVerified,
          phone: false,
          identity: false,
        },
      });

      // Emit event
      emitter.emit('user.registered', { userId: user.id, email: user.email, username: user.username });
    }

    // Create session and generate tokens
    const tokens = await this.createSession({
      userId: user.id,
      deviceId,
      deviceName,
      platform,
      ipAddress: ip,
      userAgent,
    });

    // Update last seen
    await User.updateOne({ _id: user._id }, { lastSeenAt: new Date() });

    return {
      user: this.formatUser(user),
      ...tokens,
    };
  }

  // ==================== TOKEN MANAGEMENT ====================

  /**
   * Refresh access token using refresh token
   */
  async refreshToken(refreshToken: string): Promise<TokenPair> {
    // Verify refresh token
    let payload: JWTRefreshPayload;
    try {
      payload = this.fastify.jwt.verify<JWTRefreshPayload>(refreshToken);
    } catch {
      throw AppError.unauthorized('Invalid or expired refresh token', ERROR_CODES.TOKEN_INVALID);
    }

    if (payload.type !== 'refresh') {
      throw AppError.unauthorized('Invalid token type', ERROR_CODES.TOKEN_INVALID);
    }

    // Find session
    const session = await Session.findById(payload.sessionId);
    if (!session || session.userId.toString() !== payload.userId) {
      throw AppError.unauthorized('Session not found or invalid', ERROR_CODES.SESSION_NOT_FOUND);
    }

    // Check if session is revoked
    if (session.revokedAt) {
      throw AppError.unauthorized('Session has been revoked', ERROR_CODES.SESSION_REVOKED);
    }

    // Check token hash matches
    const tokenHash = this.hashToken(refreshToken);
    if (session.refreshTokenHash !== tokenHash) {
      // Possible token reuse attack - revoke session
      await Session.updateOne({ _id: session._id }, { revokedAt: new Date() });
      throw AppError.unauthorized('Invalid refresh token', ERROR_CODES.TOKEN_INVALID);
    }

    // Generate new tokens (token rotation)
    const newAccessToken = this.generateAccessToken(payload.userId, session.deviceId);
    const newRefreshToken = this.generateRefreshToken(payload.userId, session.id, session.deviceId);

    // Update session with new refresh token hash
    await Session.updateOne(
      { _id: session._id },
      {
        refreshTokenHash: this.hashToken(newRefreshToken),
        lastActiveAt: new Date(),
      }
    );

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      expiresIn: ACCESS_TOKEN_EXPIRY_SECONDS,
    };
  }

  /**
   * Logout - revoke refresh token
   */
  async logout(refreshToken: string): Promise<void> {
    let payload: JWTRefreshPayload;
    try {
      payload = this.fastify.jwt.verify<JWTRefreshPayload>(refreshToken);
    } catch {
      // Token already invalid, just return
      return;
    }

    // Revoke session
    await Session.updateOne({ _id: payload.sessionId }, { revokedAt: new Date() });
  }

  /**
   * Logout from all devices - revoke all sessions
   */
  async logoutAll(userId: string): Promise<number> {
    const result = await Session.updateMany(
      { userId, revokedAt: null },
      { revokedAt: new Date() }
    );

    // Set user blacklist in Redis to invalidate all access tokens
    const blacklistKey = `blacklist:user:${userId}`;
    await this.fastify.redis.setex(blacklistKey, ACCESS_TOKEN_EXPIRY_SECONDS, '1');

    return result.modifiedCount;
  }

  // ==================== PASSWORD MANAGEMENT ====================

  /**
   * Request password reset email
   */
  async forgotPassword(email: string): Promise<void> {
    const user = await User.findOne({ email: email.toLowerCase() });

    // Always return success to prevent email enumeration
    if (!user) {
      return;
    }

    // Generate reset token
    const resetToken = randomBytes(32).toString('hex');
    const resetTokenHash = this.hashToken(resetToken);

    // Store reset token in Redis
    const resetKey = `password_reset:${resetTokenHash}`;
    await this.fastify.redis.setex(resetKey, PASSWORD_RESET_EXPIRY, user.id);

    // Send email (async, don't wait)
    emitter.emit('email.passwordReset', {
      userId: user.id,
      email: user.email,
      username: user.displayName,
      resetToken,
    });
  }

  /**
   * Reset password using token
   */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    const tokenHash = this.hashToken(token);
    const resetKey = `password_reset:${tokenHash}`;

    // Get user ID from Redis
    const userId = await this.fastify.redis.get(resetKey);
    if (!userId) {
      throw AppError.badRequest('Invalid or expired reset token', ERROR_CODES.TOKEN_INVALID);
    }

    // Hash new password
    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

    // Update password
    await User.updateOne({ _id: userId }, { passwordHash });

    // Delete reset token
    await this.fastify.redis.del(resetKey);

    // Revoke all sessions
    await this.logoutAll(userId);

    // Emit event
    emitter.emit('user.passwordChanged', { userId });
  }

  /**
   * Change password (authenticated)
   */
  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    const user = await User.findById(userId).select('+passwordHash');
    if (!user) {
      throw AppError.notFound('User not found', ERROR_CODES.USER_NOT_FOUND);
    }

    // Verify current password
    const isPasswordValid = await bcrypt.compare(currentPassword, user.passwordHash!);
    if (!isPasswordValid) {
      throw AppError.unauthorized('Current password is incorrect', ERROR_CODES.INVALID_CREDENTIALS);
    }

    // Hash new password
    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

    // Update password
    await User.updateOne({ _id: userId }, { passwordHash });

    // Revoke all sessions except current
    await this.logoutAll(userId);

    // Emit event
    emitter.emit('user.passwordChanged', { userId });
  }

  // ==================== EMAIL VERIFICATION ====================

  /**
   * Send email verification
   */
  async sendVerificationEmail(userId: string): Promise<void> {
    const user = await User.findById(userId);
    if (!user) {
      throw AppError.notFound('User not found', ERROR_CODES.USER_NOT_FOUND);
    }

    if (user.verification?.email) {
      throw AppError.badRequest('Email already verified', ERROR_CODES.EMAIL_ALREADY_VERIFIED);
    }

    // Generate verification token
    const verificationToken = randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(verificationToken);

    // Store in Redis
    const verifyKey = `email_verify:${tokenHash}`;
    await this.fastify.redis.setex(verifyKey, EMAIL_VERIFICATION_EXPIRY, userId);

    // Send email
    emitter.emit('email.verification', {
      userId: user.id,
      email: user.email,
      token: verificationToken,
    });
  }

  /**
   * Verify email with token
   */
  async verifyEmail(token: string): Promise<void> {
    const tokenHash = this.hashToken(token);
    const verifyKey = `email_verify:${tokenHash}`;

    // Get user ID from Redis
    const userId = await this.fastify.redis.get(verifyKey);
    if (!userId) {
      throw AppError.badRequest('Invalid or expired verification token', ERROR_CODES.TOKEN_INVALID);
    }

    // Get user email for event
    const user = await User.findById(userId).select('email');

    // Update user verification status
    await User.updateOne(
      { _id: userId },
      { 'verification.email': true }
    );

    // Delete verification token
    await this.fastify.redis.del(verifyKey);

    // Emit event
    emitter.emit('user.emailVerified', { userId, email: user?.email || '' });
  }

  // ==================== SESSION MANAGEMENT ====================

  /**
   * Get all active sessions for a user
   */
  async getSessions(userId: string, currentSessionId?: string): Promise<SessionInfo[]> {
    const sessions = await Session.find({
      userId,
      revokedAt: null,
    }).sort({ lastActiveAt: -1 });

    return sessions.map((session) => ({
      id: session.id,
      deviceId: session.deviceId || '',
      deviceName: session.deviceName || 'Unknown Device',
      platform: session.platform || 'web',
      ipAddress: session.ipAddress,
      userAgent: session.userAgent,
      lastActiveAt: session.lastActiveAt,
      createdAt: session.createdAt,
      isCurrent: session.id === currentSessionId,
    }));
  }

  /**
   * Revoke a specific session
   */
  async revokeSession(userId: string, sessionId: string): Promise<void> {
    const session = await Session.findOne({ _id: sessionId, userId });

    if (!session) {
      throw AppError.notFound('Session not found', ERROR_CODES.SESSION_NOT_FOUND);
    }

    await Session.updateOne({ _id: sessionId }, { revokedAt: new Date() });
  }

  // ==================== HELPER METHODS ====================

  /**
   * Create a new session and generate tokens
   */
  private async createSession(options: CreateSessionOptions): Promise<TokenPair> {
    const { userId, deviceId, deviceName, platform, ipAddress, userAgent } = options;

    // Generate tokens
    const accessToken = this.generateAccessToken(userId, deviceId);
    
    // Create session first to get ID
    const session = await Session.create({
      userId,
      deviceId,
      deviceName,
      platform,
      ipAddress,
      userAgent,
      refreshTokenHash: '', // Will be updated
      lastActiveAt: new Date(),
    });

    const refreshToken = this.generateRefreshToken(userId, session.id, deviceId);

    // Update session with refresh token hash
    await Session.updateOne(
      { _id: session._id },
      { refreshTokenHash: this.hashToken(refreshToken) }
    );

    return {
      accessToken,
      refreshToken,
      expiresIn: ACCESS_TOKEN_EXPIRY_SECONDS,
    };
  }

  /**
   * Generate access token
   */
  private generateAccessToken(userId: string, deviceId?: string): string {
    const payload: JWTAccessPayload = {
      userId,
      deviceId,
      type: 'access',
    };

    return this.fastify.jwt.sign(payload, { expiresIn: ACCESS_TOKEN_EXPIRY });
  }

  /**
   * Generate refresh token
   */
  private generateRefreshToken(userId: string, sessionId: string, deviceId?: string): string {
    const payload: JWTRefreshPayload = {
      userId,
      sessionId,
      deviceId,
      type: 'refresh',
    };

    return this.fastify.jwt.sign(payload, { expiresIn: REFRESH_TOKEN_EXPIRY });
  }

  /**
   * Hash a token for storage
   */
  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  /**
   * Generate a unique username from base string
   */
  private async generateUniqueUsername(base: string): Promise<string> {
    // Clean base string
    let username = base
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '')
      .substring(0, 15);

    if (username.length < 3) {
      username = 'user';
    }

    // Check if username exists
    let candidate = username;
    let counter = 1;

    while (await User.exists({ username: candidate })) {
      candidate = `${username}${counter}`;
      counter++;
    }

    return candidate;
  }

  /**
   * Format user for response
   */
  private formatUser(user: any) {
    return {
      id: user.id || user._id.toString(),
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      avatar: user.avatar || null,
      isVerified: user.isVerified || false,
      createdAt: user.createdAt,
    };
  }
}
