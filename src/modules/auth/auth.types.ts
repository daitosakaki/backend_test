// backend/src/modules/auth/auth.types.ts

/**
 * Auth Module Types
 * Defines all TypeScript interfaces and types for authentication
 */

// ==================== REQUEST BODIES ====================

export interface RegisterBody {
  email: string;
  password: string;
  username: string;
  displayName: string;
}

export interface LoginBody {
  email: string;
  password: string;
  deviceId?: string;
  deviceName?: string;
  platform?: 'ios' | 'android' | 'web';
}

export interface OAuthBody {
  idToken: string;
  deviceId?: string;
  deviceName?: string;
  platform?: 'ios' | 'android' | 'web';
}

export interface RefreshTokenBody {
  refreshToken: string;
}

export interface LogoutBody {
  refreshToken: string;
}

export interface ForgotPasswordBody {
  email: string;
}

export interface ResetPasswordBody {
  token: string;
  password: string;
}

export interface VerifyEmailBody {
  token: string;
}

export interface ChangePasswordBody {
  currentPassword: string;
  newPassword: string;
}

export interface Enable2FABody {
  password: string;
}

export interface Verify2FABody {
  code: string;
  secret: string;
}

export interface Disable2FABody {
  code: string;
  password: string;
}

// ==================== RESPONSE DATA ====================

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  email: string;
  avatar: string | null;
  isVerified: boolean;
  createdAt: Date;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthResponse {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface SessionInfo {
  id: string;
  deviceId: string;
  deviceName: string;
  platform: 'ios' | 'android' | 'web';
  ipAddress: string;
  userAgent: string;
  lastActiveAt: Date;
  createdAt: Date;
  isCurrent: boolean;
}

export interface TwoFactorSetup {
  secret: string;
  qrCode: string;
  backupCodes: string[];
}

// ==================== JWT PAYLOAD ====================

export interface JWTPayload {
  userId: string;
  deviceId?: string;
  type: 'access' | 'refresh';
  iat?: number;
  exp?: number;
}

export interface JWTAccessPayload extends JWTPayload {
  type: 'access';
}

export interface JWTRefreshPayload extends JWTPayload {
  type: 'refresh';
  sessionId: string;
}

// ==================== OAUTH ====================

export interface GoogleUserInfo {
  sub: string;
  email: string;
  email_verified: boolean;
  name: string;
  given_name?: string;
  family_name?: string;
  picture?: string;
}

export interface AppleUserInfo {
  sub: string;
  email?: string;
  email_verified?: boolean;
  is_private_email?: boolean;
}

export interface OAuthProfile {
  provider: 'google' | 'apple';
  providerId: string;
  email: string;
  name?: string;
  avatar?: string;
  emailVerified: boolean;
}

// ==================== INTERNAL TYPES ====================

export interface CreateSessionOptions {
  userId: string;
  deviceId?: string;
  deviceName?: string;
  platform?: 'ios' | 'android' | 'web';
  ipAddress: string;
  userAgent: string;
}

export interface VerifyTokenResult {
  valid: boolean;
  payload?: JWTPayload;
  error?: string;
}

export interface PasswordValidation {
  isValid: boolean;
  errors: string[];
}

// ==================== EMAIL TEMPLATES ====================

export interface EmailVerificationData {
  username: string;
  verificationUrl: string;
}

export interface PasswordResetData {
  username: string;
  resetUrl: string;
}

export interface LoginAlertData {
  username: string;
  deviceName: string;
  location: string;
  time: string;
}
