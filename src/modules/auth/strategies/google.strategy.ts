// backend/src/modules/auth/strategies/google.strategy.ts

/**
 * Google OAuth Strategy
 * Handles Google Sign-In token verification
 */

import { FastifyInstance } from 'fastify';
import { OAuth2Client, TokenPayload } from 'google-auth-library';
import { AppError } from '../../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../../shared/errors/error-codes.js';
import { OAuthProfile, GoogleUserInfo } from '../auth.types.js';
import { env } from '../../../config/env.js';

// ==================== STRATEGY CLASS ====================

export class GoogleStrategy {
  private client: OAuth2Client;

  constructor(private fastify: FastifyInstance) {
    // Initialize Google OAuth client
    this.client = new OAuth2Client({
      clientId: env.GOOGLE_CLIENT_ID,
    });
  }

  /**
   * Verify Google ID token and extract user profile
   */
  async verify(idToken: string): Promise<OAuthProfile> {
    try {
      // Verify the ID token
      const ticket = await this.client.verifyIdToken({
        idToken,
        audience: env.GOOGLE_CLIENT_ID,
      });

      const payload = ticket.getPayload();

      if (!payload) {
        throw AppError.unauthorized('Invalid Google token', ERROR_CODES.OAUTH_INVALID_TOKEN);
      }

      // Validate required fields
      if (!payload.sub) {
        throw AppError.unauthorized('Google token missing user ID', ERROR_CODES.OAUTH_INVALID_TOKEN);
      }

      if (!payload.email) {
        throw AppError.unauthorized('Google token missing email', ERROR_CODES.OAUTH_INVALID_TOKEN);
      }

      // Extract user info
      const userInfo: GoogleUserInfo = {
        sub: payload.sub,
        email: payload.email,
        email_verified: payload.email_verified ?? false,
        name: payload.name ?? '',
        given_name: payload.given_name,
        family_name: payload.family_name,
        picture: payload.picture,
      };

      // Log for debugging (remove in production)
      this.fastify.log.debug({ userInfo }, 'Google OAuth user info');

      // Return OAuth profile
      return {
        provider: 'google',
        providerId: userInfo.sub,
        email: userInfo.email,
        name: this.buildDisplayName(userInfo),
        avatar: userInfo.picture,
        emailVerified: userInfo.email_verified,
      };
    } catch (error) {
      // Handle specific Google OAuth errors
      if (error instanceof AppError) {
        throw error;
      }

      const message = error instanceof Error ? error.message : 'Unknown error';

      this.fastify.log.error({ error: message }, 'Google token verification failed');

      // Check for specific error types
      if (message.includes('Token used too late')) {
        throw AppError.unauthorized('Google token has expired', ERROR_CODES.OAUTH_TOKEN_EXPIRED);
      }

      if (message.includes('Invalid token signature')) {
        throw AppError.unauthorized('Invalid Google token signature', ERROR_CODES.OAUTH_INVALID_TOKEN);
      }

      if (message.includes('Wrong number of segments')) {
        throw AppError.unauthorized('Malformed Google token', ERROR_CODES.OAUTH_INVALID_TOKEN);
      }

      throw AppError.unauthorized('Failed to verify Google token', ERROR_CODES.OAUTH_VERIFICATION_FAILED);
    }
  }

  /**
   * Build display name from Google user info
   */
  private buildDisplayName(userInfo: GoogleUserInfo): string {
    // Prefer full name
    if (userInfo.name) {
      return userInfo.name;
    }

    // Fall back to given + family name
    if (userInfo.given_name && userInfo.family_name) {
      return `${userInfo.given_name} ${userInfo.family_name}`;
    }

    // Fall back to given name only
    if (userInfo.given_name) {
      return userInfo.given_name;
    }

    // Fall back to email username
    return userInfo.email.split('@')[0];
  }

  /**
   * Get Google user info from access token (alternative method)
   * Use this if you need additional user data beyond what's in the ID token
   */
  async getUserInfo(accessToken: string): Promise<GoogleUserInfo> {
    try {
      const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) {
        throw new Error(`Google API error: ${response.status}`);
      }

      const data = await response.json();

      return {
        sub: data.sub,
        email: data.email,
        email_verified: data.email_verified,
        name: data.name,
        given_name: data.given_name,
        family_name: data.family_name,
        picture: data.picture,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.fastify.log.error({ error: message }, 'Failed to get Google user info');
      throw AppError.unauthorized('Failed to get Google user info', ERROR_CODES.OAUTH_VERIFICATION_FAILED);
    }
  }

  /**
   * Exchange authorization code for tokens (server-side OAuth flow)
   * Use this for web-based OAuth flow
   */
  async exchangeCode(
    code: string,
    redirectUri: string
  ): Promise<{ accessToken: string; idToken: string; refreshToken?: string }> {
    try {
      const { tokens } = await this.client.getToken({
        code,
        redirect_uri: redirectUri,
      });

      if (!tokens.access_token || !tokens.id_token) {
        throw new Error('Missing tokens in response');
      }

      return {
        accessToken: tokens.access_token,
        idToken: tokens.id_token,
        refreshToken: tokens.refresh_token ?? undefined,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.fastify.log.error({ error: message }, 'Failed to exchange Google auth code');
      throw AppError.unauthorized('Failed to exchange authorization code', ERROR_CODES.OAUTH_VERIFICATION_FAILED);
    }
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshAccessToken(
    refreshToken: string
  ): Promise<{ accessToken: string; idToken?: string }> {
    try {
      this.client.setCredentials({ refresh_token: refreshToken });
      const { credentials } = await this.client.refreshAccessToken();

      if (!credentials.access_token) {
        throw new Error('Missing access token in response');
      }

      return {
        accessToken: credentials.access_token,
        idToken: credentials.id_token ?? undefined,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.fastify.log.error({ error: message }, 'Failed to refresh Google access token');
      throw AppError.unauthorized('Failed to refresh access token', ERROR_CODES.OAUTH_TOKEN_EXPIRED);
    }
  }

  /**
   * Revoke access for the user
   */
  async revokeAccess(token: string): Promise<void> {
    try {
      await this.client.revokeToken(token);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.fastify.log.error({ error: message }, 'Failed to revoke Google access');
      // Don't throw - revocation failure shouldn't block logout
    }
  }
}
