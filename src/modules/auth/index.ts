// backend/src/modules/auth/index.ts

/**
 * Auth Module
 * Fastify plugin that handles all authentication functionality
 *
 * Features:
 * - Email/password registration and login
 * - Google OAuth
 * - Apple OAuth
 * - JWT access/refresh token management
 * - Password reset
 * - Email verification
 * - Session management
 * - Multi-device support
 */

import { FastifyPluginAsync } from 'fastify';
import { authRoutes } from './auth.routes.js';

// ==================== MODULE PLUGIN ====================

export const authModule: FastifyPluginAsync = async (fastify) => {
  // Register auth routes
  await fastify.register(authRoutes);

  // Log module registration
  fastify.log.info('Auth module registered');
};

// ==================== RE-EXPORTS ====================

// Service
export { AuthService } from './auth.service.js';

// Schemas (Zod schemas and inferred types)
export {
  registerBodySchema,
  loginBodySchema,
  oauthBodySchema,
  refreshTokenBodySchema,
  logoutBodySchema,
  forgotPasswordBodySchema,
  resetPasswordBodySchema,
  verifyEmailBodySchema,
  changePasswordBodySchema,
  enable2FABodySchema,
  verify2FABodySchema,
  disable2FABodySchema,
  type RegisterBody,
  type LoginBody,
  type OAuthBody,
  type RefreshTokenBody,
  type LogoutBody,
  type ForgotPasswordBody,
  type ResetPasswordBody,
  type VerifyEmailBody,
  type ChangePasswordBody,
  type Enable2FABody,
  type Verify2FABody,
  type Disable2FABody,
} from './auth.schema.js';

// Additional types (excluding duplicates from schema)
export type {
  AuthUser,
  TokenPair,
  AuthResponse,
  SessionInfo,
  TwoFactorSetup,
  JWTPayload,
  JWTAccessPayload,
  JWTRefreshPayload,
  GoogleUserInfo,
  AppleUserInfo,
  OAuthProfile,
  CreateSessionOptions,
  VerifyTokenResult,
  PasswordValidation,
  EmailVerificationData,
  PasswordResetData,
  LoginAlertData,
} from './auth.types.js';

// Strategies
export { LocalStrategy } from './strategies/local.strategy.js';
export { GoogleStrategy } from './strategies/google.strategy.js';
export { AppleStrategy } from './strategies/apple.strategy.js';

// Guards
export { authGuard, optionalAuthGuard, adminGuard } from './guards/auth.guard.js';
