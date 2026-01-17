// backend/src/modules/auth/auth.schema.ts

/**
 * Auth Module Schemas
 * Zod validation schemas and Fastify JSON Schema definitions
 */

import { z } from 'zod';

// ==================== CONSTANTS ====================

const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;
const USERNAME_MIN_LENGTH = 3;
const USERNAME_MAX_LENGTH = 20;
const DISPLAY_NAME_MAX_LENGTH = 50;

// ==================== ZOD SCHEMAS ====================

// Password validation with security requirements
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Password cannot exceed ${PASSWORD_MAX_LENGTH} characters`)
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number')
  .regex(/[!@#$%^&*(),.?":{}|<>]/, 'Password must contain at least one special character');

// Username validation
export const usernameSchema = z
  .string()
  .min(USERNAME_MIN_LENGTH, `Username must be at least ${USERNAME_MIN_LENGTH} characters`)
  .max(USERNAME_MAX_LENGTH, `Username cannot exceed ${USERNAME_MAX_LENGTH} characters`)
  .regex(/^[a-z0-9_]+$/, 'Username can only contain lowercase letters, numbers, and underscores')
  .transform((val) => val.toLowerCase());

// Email validation
export const emailSchema = z
  .string()
  .email('Invalid email format')
  .max(255, 'Email cannot exceed 255 characters')
  .transform((val) => val.toLowerCase().trim());

// ==================== REQUEST BODY SCHEMAS ====================

export const registerBodySchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  username: usernameSchema,
  displayName: z
    .string()
    .min(1, 'Display name is required')
    .max(DISPLAY_NAME_MAX_LENGTH, `Display name cannot exceed ${DISPLAY_NAME_MAX_LENGTH} characters`)
    .trim(),
});

export const loginBodySchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
  deviceId: z.string().uuid().optional(),
  deviceName: z.string().max(100).optional(),
  platform: z.enum(['ios', 'android', 'web']).optional(),
});

export const oauthBodySchema = z.object({
  idToken: z.string().min(1, 'ID token is required'),
  deviceId: z.string().uuid().optional(),
  deviceName: z.string().max(100).optional(),
  platform: z.enum(['ios', 'android', 'web']).optional(),
});

export const refreshTokenBodySchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

export const logoutBodySchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

export const forgotPasswordBodySchema = z.object({
  email: emailSchema,
});

export const resetPasswordBodySchema = z.object({
  token: z.string().min(1, 'Reset token is required'),
  password: passwordSchema,
});

export const verifyEmailBodySchema = z.object({
  token: z.string().min(1, 'Verification token is required'),
});

export const changePasswordBodySchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordSchema,
});

export const enable2FABodySchema = z.object({
  password: z.string().min(1, 'Password is required'),
});

export const verify2FABodySchema = z.object({
  code: z.string().length(6, 'Code must be 6 digits').regex(/^\d+$/, 'Code must contain only digits'),
  secret: z.string().min(1, 'Secret is required'),
});

export const disable2FABodySchema = z.object({
  code: z.string().length(6, 'Code must be 6 digits').regex(/^\d+$/, 'Code must contain only digits'),
  password: z.string().min(1, 'Password is required'),
});

// ==================== TYPE EXPORTS ====================

export type RegisterBody = z.infer<typeof registerBodySchema>;
export type LoginBody = z.infer<typeof loginBodySchema>;
export type OAuthBody = z.infer<typeof oauthBodySchema>;
export type RefreshTokenBody = z.infer<typeof refreshTokenBodySchema>;
export type LogoutBody = z.infer<typeof logoutBodySchema>;
export type ForgotPasswordBody = z.infer<typeof forgotPasswordBodySchema>;
export type ResetPasswordBody = z.infer<typeof resetPasswordBodySchema>;
export type VerifyEmailBody = z.infer<typeof verifyEmailBodySchema>;
export type ChangePasswordBody = z.infer<typeof changePasswordBodySchema>;
export type Enable2FABody = z.infer<typeof enable2FABodySchema>;
export type Verify2FABody = z.infer<typeof verify2FABodySchema>;
export type Disable2FABody = z.infer<typeof disable2FABodySchema>;

// ==================== FASTIFY JSON SCHEMAS ====================

// Shared response schemas
const userResponseSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    username: { type: 'string' },
    displayName: { type: 'string' },
    email: { type: 'string' },
    avatar: { type: 'string', nullable: true },
    isVerified: { type: 'boolean' },
    createdAt: { type: 'string', format: 'date-time' },
  },
};

const authResponseData = {
  type: 'object',
  properties: {
    user: userResponseSchema,
    accessToken: { type: 'string' },
    refreshToken: { type: 'string' },
    expiresIn: { type: 'number' },
  },
};

const successResponse = {
  type: 'object',
  properties: {
    success: { type: 'boolean' },
    data: authResponseData,
  },
};

const messageResponse = {
  type: 'object',
  properties: {
    success: { type: 'boolean' },
    message: { type: 'string' },
  },
};

// Register Schema
export const registerSchema = {
  body: {
    type: 'object',
    required: ['email', 'password', 'username', 'displayName'],
    properties: {
      email: { type: 'string', format: 'email' },
      password: { type: 'string', minLength: PASSWORD_MIN_LENGTH },
      username: { type: 'string', minLength: USERNAME_MIN_LENGTH, maxLength: USERNAME_MAX_LENGTH },
      displayName: { type: 'string', minLength: 1, maxLength: DISPLAY_NAME_MAX_LENGTH },
    },
  },
  response: {
    201: successResponse,
  },
};

// Login Schema
export const loginSchema = {
  body: {
    type: 'object',
    required: ['email', 'password'],
    properties: {
      email: { type: 'string', format: 'email' },
      password: { type: 'string' },
      deviceId: { type: 'string', format: 'uuid' },
      deviceName: { type: 'string', maxLength: 100 },
      platform: { type: 'string', enum: ['ios', 'android', 'web'] },
    },
  },
  response: {
    200: successResponse,
  },
};

// OAuth Schema
export const oauthSchema = {
  body: {
    type: 'object',
    required: ['idToken'],
    properties: {
      idToken: { type: 'string' },
      deviceId: { type: 'string', format: 'uuid' },
      deviceName: { type: 'string', maxLength: 100 },
      platform: { type: 'string', enum: ['ios', 'android', 'web'] },
    },
  },
  response: {
    200: successResponse,
  },
};

// Refresh Token Schema
export const refreshTokenSchema = {
  body: {
    type: 'object',
    required: ['refreshToken'],
    properties: {
      refreshToken: { type: 'string' },
    },
  },
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: {
          type: 'object',
          properties: {
            accessToken: { type: 'string' },
            refreshToken: { type: 'string' },
            expiresIn: { type: 'number' },
          },
        },
      },
    },
  },
};

// Logout Schema
export const logoutSchema = {
  body: {
    type: 'object',
    required: ['refreshToken'],
    properties: {
      refreshToken: { type: 'string' },
    },
  },
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
      },
    },
  },
};

// Logout All Schema
export const logoutAllSchema = {
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: {
          type: 'object',
          properties: {
            sessionsRevoked: { type: 'number' },
          },
        },
      },
    },
  },
};

// Forgot Password Schema
export const forgotPasswordSchema = {
  body: {
    type: 'object',
    required: ['email'],
    properties: {
      email: { type: 'string', format: 'email' },
    },
  },
  response: {
    200: messageResponse,
  },
};

// Reset Password Schema
export const resetPasswordSchema = {
  body: {
    type: 'object',
    required: ['token', 'password'],
    properties: {
      token: { type: 'string' },
      password: { type: 'string', minLength: PASSWORD_MIN_LENGTH },
    },
  },
  response: {
    200: messageResponse,
  },
};

// Verify Email Schema
export const verifyEmailSchema = {
  body: {
    type: 'object',
    required: ['token'],
    properties: {
      token: { type: 'string' },
    },
  },
  response: {
    200: messageResponse,
  },
};

// Resend Verification Schema
export const resendVerificationSchema = {
  response: {
    200: messageResponse,
  },
};

// Get Sessions Schema
export const getSessionsSchema = {
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              deviceId: { type: 'string' },
              deviceName: { type: 'string' },
              platform: { type: 'string' },
              ipAddress: { type: 'string' },
              userAgent: { type: 'string' },
              lastActiveAt: { type: 'string', format: 'date-time' },
              createdAt: { type: 'string', format: 'date-time' },
              isCurrent: { type: 'boolean' },
            },
          },
        },
      },
    },
  },
};

// Revoke Session Schema
export const revokeSessionSchema = {
  params: {
    type: 'object',
    required: ['sessionId'],
    properties: {
      sessionId: { type: 'string' },
    },
  },
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
      },
    },
  },
};
