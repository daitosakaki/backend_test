// backend/src/modules/auth/auth.routes.ts

/**
 * Auth Routes
 * HTTP endpoint handlers for authentication
 */

import { FastifyPluginAsync } from 'fastify';
import { AuthService } from './auth.service.js';
import { LocalStrategy } from './strategies/local.strategy.js';
import { GoogleStrategy } from './strategies/google.strategy.js';
import { AppleStrategy } from './strategies/apple.strategy.js';
import {
  registerBodySchema,
  loginBodySchema,
  oauthBodySchema,
  refreshTokenBodySchema,
  logoutBodySchema,
  forgotPasswordBodySchema,
  resetPasswordBodySchema,
  verifyEmailBodySchema,
  changePasswordBodySchema,
  RegisterBody,
  LoginBody,
  OAuthBody,
  RefreshTokenBody,
  LogoutBody,
  ForgotPasswordBody,
  ResetPasswordBody,
  VerifyEmailBody,
  ChangePasswordBody,
} from './auth.schema.js';
import {
  registerSchema,
  loginSchema,
  oauthSchema,
  refreshTokenSchema,
  logoutSchema,
  logoutAllSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  resendVerificationSchema,
  getSessionsSchema,
  revokeSessionSchema,
} from './auth.schema.js';

// ==================== ROUTE PLUGIN ====================

export const authRoutes: FastifyPluginAsync = async (fastify) => {
  const authService = new AuthService(fastify);
  const localStrategy = new LocalStrategy();
  const googleStrategy = new GoogleStrategy(fastify);
  const appleStrategy = new AppleStrategy(fastify);

  // ==================== PUBLIC ROUTES ====================

  /**
   * POST /auth/register
   * Register a new user
   */
  fastify.post<{ Body: RegisterBody }>(
    '/register',
    {
      schema: registerSchema,
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '15 minutes',
        },
      },
    },
    async (request, reply) => {
      // Validate with Zod
      const body = registerBodySchema.parse(request.body);

      // Get client info
      const ip = request.ip;
      const userAgent = request.headers['user-agent'] || '';

      // Register user
      const result = await authService.register(body, ip, userAgent);

      return reply.code(201).send({
        success: true,
        data: result,
      });
    }
  );

  /**
   * POST /auth/login
   * Login with email and password
   */
  fastify.post<{ Body: LoginBody }>(
    '/login',
    {
      schema: loginSchema,
      config: {
        rateLimit: {
          max: 10,
          timeWindow: '1 minute',
        },
      },
    },
    async (request, reply) => {
      // Validate with Zod
      const body = loginBodySchema.parse(request.body);

      // Get client info
      const ip = request.ip;
      const userAgent = request.headers['user-agent'] || '';

      // Login
      const result = await authService.login(body, ip, userAgent);

      return reply.send({
        success: true,
        data: result,
      });
    }
  );

  /**
   * POST /auth/oauth/google
   * Login with Google OAuth
   */
  fastify.post<{ Body: OAuthBody }>(
    '/oauth/google',
    {
      schema: oauthSchema,
      config: {
        rateLimit: {
          max: 10,
          timeWindow: '1 minute',
        },
      },
    },
    async (request, reply) => {
      // Validate with Zod
      const body = oauthBodySchema.parse(request.body);

      // Verify Google token
      const profile = await googleStrategy.verify(body.idToken);

      // Get client info
      const ip = request.ip;
      const userAgent = request.headers['user-agent'] || '';

      // Login or register
      const result = await authService.oauthLogin(
        profile,
        ip,
        userAgent,
        body.deviceId,
        body.deviceName,
        body.platform
      );

      return reply.send({
        success: true,
        data: result,
      });
    }
  );

  /**
   * POST /auth/oauth/apple
   * Login with Apple OAuth
   */
  fastify.post<{ Body: OAuthBody }>(
    '/oauth/apple',
    {
      schema: oauthSchema,
      config: {
        rateLimit: {
          max: 10,
          timeWindow: '1 minute',
        },
      },
    },
    async (request, reply) => {
      // Validate with Zod
      const body = oauthBodySchema.parse(request.body);

      // Verify Apple token
      const profile = await appleStrategy.verify(body.idToken);

      // Get client info
      const ip = request.ip;
      const userAgent = request.headers['user-agent'] || '';

      // Login or register
      const result = await authService.oauthLogin(
        profile,
        ip,
        userAgent,
        body.deviceId,
        body.deviceName,
        body.platform
      );

      return reply.send({
        success: true,
        data: result,
      });
    }
  );

  /**
   * POST /auth/refresh
   * Refresh access token
   */
  fastify.post<{ Body: RefreshTokenBody }>(
    '/refresh',
    {
      schema: refreshTokenSchema,
      config: {
        rateLimit: {
          max: 30,
          timeWindow: '1 minute',
        },
      },
    },
    async (request, reply) => {
      // Validate with Zod
      const body = refreshTokenBodySchema.parse(request.body);

      // Refresh token
      const result = await authService.refreshToken(body.refreshToken);

      return reply.send({
        success: true,
        data: result,
      });
    }
  );

  /**
   * POST /auth/logout
   * Logout current session
   */
  fastify.post<{ Body: LogoutBody }>(
    '/logout',
    {
      schema: logoutSchema,
    },
    async (request, reply) => {
      // Validate with Zod
      const body = logoutBodySchema.parse(request.body);

      // Logout
      await authService.logout(body.refreshToken);

      return reply.send({
        success: true,
      });
    }
  );

  /**
   * POST /auth/forgot-password
   * Request password reset email
   */
  fastify.post<{ Body: ForgotPasswordBody }>(
    '/forgot-password',
    {
      schema: forgotPasswordSchema,
      config: {
        rateLimit: {
          max: 3,
          timeWindow: '15 minutes',
        },
      },
    },
    async (request, reply) => {
      // Validate with Zod
      const body = forgotPasswordBodySchema.parse(request.body);

      // Send reset email
      await authService.forgotPassword(body.email);

      return reply.send({
        success: true,
        message: 'Password reset email sent',
      });
    }
  );

  /**
   * POST /auth/reset-password
   * Reset password with token
   */
  fastify.post<{ Body: ResetPasswordBody }>(
    '/reset-password',
    {
      schema: resetPasswordSchema,
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '15 minutes',
        },
      },
    },
    async (request, reply) => {
      // Validate with Zod
      const body = resetPasswordBodySchema.parse(request.body);

      // Reset password
      await authService.resetPassword(body.token, body.password);

      return reply.send({
        success: true,
        message: 'Password updated successfully',
      });
    }
  );

  /**
   * POST /auth/verify-email
   * Verify email with token
   */
  fastify.post<{ Body: VerifyEmailBody }>(
    '/verify-email',
    {
      schema: verifyEmailSchema,
    },
    async (request, reply) => {
      // Validate with Zod
      const body = verifyEmailBodySchema.parse(request.body);

      // Verify email
      await authService.verifyEmail(body.token);

      return reply.send({
        success: true,
        message: 'Email verified successfully',
      });
    }
  );

  // ==================== PROTECTED ROUTES ====================

  /**
   * POST /auth/logout-all
   * Logout from all devices
   */
  fastify.post(
    '/logout-all',
    {
      onRequest: [fastify.authenticate],
      schema: logoutAllSchema,
    },
    async (request, reply) => {
      const sessionsRevoked = await authService.logoutAll(request.user.userId);

      return reply.send({
        success: true,
        data: {
          sessionsRevoked,
        },
      });
    }
  );

  /**
   * POST /auth/resend-verification
   * Resend email verification
   */
  fastify.post(
    '/resend-verification',
    {
      onRequest: [fastify.authenticate],
      schema: resendVerificationSchema,
      config: {
        rateLimit: {
          max: 3,
          timeWindow: '15 minutes',
        },
      },
    },
    async (request, reply) => {
      await authService.sendVerificationEmail(request.user.userId);

      return reply.send({
        success: true,
        message: 'Verification email sent',
      });
    }
  );

  /**
   * POST /auth/change-password
   * Change password (authenticated)
   */
  fastify.post<{ Body: ChangePasswordBody }>(
    '/change-password',
    {
      onRequest: [fastify.authenticate],
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '15 minutes',
        },
      },
    },
    async (request, reply) => {
      // Validate with Zod
      const body = changePasswordBodySchema.parse(request.body);

      // Change password
      await authService.changePassword(
        request.user.userId,
        body.currentPassword,
        body.newPassword
      );

      return reply.send({
        success: true,
        message: 'Password changed successfully',
      });
    }
  );

  /**
   * GET /auth/sessions
   * Get all active sessions
   */
  fastify.get(
    '/sessions',
    {
      onRequest: [fastify.authenticate],
      schema: getSessionsSchema,
    },
    async (request, reply) => {
      // Get session ID from token if available
      const sessionId = (request.user as any).sessionId;

      const sessions = await authService.getSessions(request.user.userId, sessionId);

      return reply.send({
        success: true,
        data: sessions,
      });
    }
  );

  /**
   * DELETE /auth/sessions/:sessionId
   * Revoke a specific session
   */
  fastify.delete<{ Params: { sessionId: string } }>(
    '/sessions/:sessionId',
    {
      onRequest: [fastify.authenticate],
      schema: revokeSessionSchema,
    },
    async (request, reply) => {
      await authService.revokeSession(request.user.userId, request.params.sessionId);

      return reply.send({
        success: true,
      });
    }
  );
};
