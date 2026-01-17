// backend/src/modules/auth/strategies/apple.strategy.ts

/**
 * Apple OAuth Strategy
 * Handles Sign in with Apple token verification
 */

import { FastifyInstance } from 'fastify';
import jwt, { JwtHeader, SigningKeyCallback } from 'jsonwebtoken';
import jwksClient, { SigningKey } from 'jwks-rsa';
import { AppError } from '../../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../../shared/errors/error-codes.js';
import { OAuthProfile, AppleUserInfo } from '../auth.types.js';
import { env } from '../../../config/env.js';

// ==================== CONSTANTS ====================

const APPLE_JWKS_URI = 'https://appleid.apple.com/auth/keys';
const APPLE_ISSUER = 'https://appleid.apple.com';
const APPLE_TOKEN_ENDPOINT = 'https://appleid.apple.com/auth/token';

// ==================== INTERFACES ====================

interface AppleTokenPayload {
  iss: string;
  aud: string;
  exp: number;
  iat: number;
  sub: string;
  at_hash?: string;
  email?: string;
  email_verified?: string | boolean;
  is_private_email?: string | boolean;
  auth_time?: number;
  nonce_supported?: boolean;
  real_user_status?: number;
  transfer_sub?: string;
}

// ==================== STRATEGY CLASS ====================

export class AppleStrategy {
  private jwksClient: jwksClient.JwksClient;

  constructor(private fastify: FastifyInstance) {
    // Initialize JWKS client for fetching Apple's public keys
    this.jwksClient = jwksClient({
      jwksUri: APPLE_JWKS_URI,
      cache: true,
      cacheMaxAge: 86400000, // 24 hours
      rateLimit: true,
      jwksRequestsPerMinute: 10,
    });
  }

  /**
   * Verify Apple ID token and extract user profile
   */
  async verify(idToken: string): Promise<OAuthProfile> {
    try {
      // Decode token header to get key ID
      const decodedHeader = jwt.decode(idToken, { complete: true });

      if (!decodedHeader || !decodedHeader.header.kid) {
        throw AppError.unauthorized('Invalid Apple token format', ERROR_CODES.OAUTH_INVALID_TOKEN);
      }

      // Get the signing key from Apple's JWKS
      const signingKey = await this.getSigningKey(decodedHeader.header.kid);

      // Verify the token
      const payload = await this.verifyToken(idToken, signingKey);

      // Validate the payload
      this.validatePayload(payload);

      // Extract user info
      const userInfo: AppleUserInfo = {
        sub: payload.sub,
        email: payload.email,
        email_verified: this.parseBoolean(payload.email_verified),
        is_private_email: this.parseBoolean(payload.is_private_email),
      };

      // Log for debugging
      this.fastify.log.debug({ userInfo }, 'Apple OAuth user info');

      // Return OAuth profile
      return {
        provider: 'apple',
        providerId: userInfo.sub,
        email: userInfo.email ?? `${userInfo.sub}@privaterelay.appleid.com`,
        name: undefined, // Apple doesn't provide name in ID token (only on first auth)
        avatar: undefined, // Apple doesn't provide avatar
        emailVerified: userInfo.email_verified ?? false,
      };
    } catch (error) {
      // Handle specific errors
      if (error instanceof AppError) {
        throw error;
      }

      const message = error instanceof Error ? error.message : 'Unknown error';
      this.fastify.log.error({ error: message }, 'Apple token verification failed');

      // Check for specific JWT errors
      if (message.includes('jwt expired')) {
        throw AppError.unauthorized('Apple token has expired', ERROR_CODES.OAUTH_TOKEN_EXPIRED);
      }

      if (message.includes('invalid signature')) {
        throw AppError.unauthorized('Invalid Apple token signature', ERROR_CODES.OAUTH_INVALID_TOKEN);
      }

      throw AppError.unauthorized('Failed to verify Apple token', ERROR_CODES.OAUTH_VERIFICATION_FAILED);
    }
  }

  /**
   * Get signing key from Apple's JWKS
   */
  private async getSigningKey(kid: string): Promise<string> {
    return new Promise((resolve, reject) => {
      this.jwksClient.getSigningKey(kid, (err: Error | null, key?: SigningKey) => {
        if (err) {
          this.fastify.log.error({ error: err.message }, 'Failed to get Apple signing key');
          reject(AppError.unauthorized('Failed to verify Apple token', ERROR_CODES.OAUTH_VERIFICATION_FAILED));
          return;
        }

        if (!key) {
          reject(AppError.unauthorized('Apple signing key not found', ERROR_CODES.OAUTH_INVALID_TOKEN));
          return;
        }

        const publicKey = 'publicKey' in key ? key.publicKey : key.rsaPublicKey;
        resolve(publicKey);
      });
    });
  }

  /**
   * Verify JWT token with the signing key
   */
  private verifyToken(idToken: string, signingKey: string): Promise<AppleTokenPayload> {
    return new Promise((resolve, reject) => {
      jwt.verify(
        idToken,
        signingKey,
        {
          algorithms: ['RS256'],
          issuer: APPLE_ISSUER,
          audience: env.APPLE_CLIENT_ID,
        },
        (err, decoded) => {
          if (err) {
            reject(err);
            return;
          }
          resolve(decoded as AppleTokenPayload);
        }
      );
    });
  }

  /**
   * Validate token payload
   */
  private validatePayload(payload: AppleTokenPayload): void {
    // Check issuer
    if (payload.iss !== APPLE_ISSUER) {
      throw AppError.unauthorized('Invalid Apple token issuer', ERROR_CODES.OAUTH_INVALID_TOKEN);
    }

    // Check audience
    if (payload.aud !== env.APPLE_CLIENT_ID) {
      throw AppError.unauthorized('Invalid Apple token audience', ERROR_CODES.OAUTH_INVALID_TOKEN);
    }

    // Check expiration
    if (payload.exp < Math.floor(Date.now() / 1000)) {
      throw AppError.unauthorized('Apple token has expired', ERROR_CODES.OAUTH_TOKEN_EXPIRED);
    }

    // Check subject
    if (!payload.sub) {
      throw AppError.unauthorized('Apple token missing subject', ERROR_CODES.OAUTH_INVALID_TOKEN);
    }
  }

  /**
   * Parse boolean values from Apple's response
   * Apple sometimes returns "true"/"false" strings
   */
  private parseBoolean(value: string | boolean | undefined): boolean {
    if (value === undefined) return false;
    if (typeof value === 'boolean') return value;
    return value === 'true';
  }

  /**
   * Generate client secret for Apple OAuth
   * Required for token exchange
   */
  generateClientSecret(): string {
    const now = Math.floor(Date.now() / 1000);
    const expiry = now + 15777000; // ~6 months

    const payload = {
      iss: env.APPLE_TEAM_ID,
      iat: now,
      exp: expiry,
      aud: APPLE_ISSUER,
      sub: env.APPLE_CLIENT_ID,
    };

    // Sign with Apple's private key
    const clientSecret = jwt.sign(payload, env.APPLE_PRIVATE_KEY, {
      algorithm: 'ES256',
      header: {
        alg: 'ES256',
        kid: env.APPLE_KEY_ID,
      },
    });

    return clientSecret;
  }

  /**
   * Exchange authorization code for tokens
   */
  async exchangeCode(
    code: string,
    redirectUri: string
  ): Promise<{ accessToken: string; idToken: string; refreshToken?: string }> {
    try {
      const clientSecret = this.generateClientSecret();

      const params = new URLSearchParams();
      if (env.APPLE_CLIENT_ID) params.append('client_id', env.APPLE_CLIENT_ID);
      params.append('client_secret', clientSecret);
      params.append('code', code);
      params.append('grant_type', 'authorization_code');
      params.append('redirect_uri', redirectUri);

      const response = await fetch(APPLE_TOKEN_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });

      if (!response.ok) {
        const error = await response.json();
        this.fastify.log.error({ error }, 'Apple token exchange failed');
        throw new Error(error.error || 'Token exchange failed');
      }

      const data = await response.json();

      return {
        accessToken: data.access_token,
        idToken: data.id_token,
        refreshToken: data.refresh_token,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.fastify.log.error({ error: message }, 'Failed to exchange Apple auth code');
      throw AppError.unauthorized('Failed to exchange authorization code', ERROR_CODES.OAUTH_VERIFICATION_FAILED);
    }
  }

  /**
   * Refresh access token
   */
  async refreshAccessToken(refreshToken: string): Promise<{ accessToken: string; idToken?: string }> {
    try {
      const clientSecret = this.generateClientSecret();

      const params = new URLSearchParams();
      if (env.APPLE_CLIENT_ID) params.append('client_id', env.APPLE_CLIENT_ID);
      params.append('client_secret', clientSecret);
      params.append('grant_type', 'refresh_token');
      params.append('refresh_token', refreshToken);

      const response = await fetch(APPLE_TOKEN_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });

      if (!response.ok) {
        throw new Error('Token refresh failed');
      }

      const data = await response.json();

      return {
        accessToken: data.access_token,
        idToken: data.id_token,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.fastify.log.error({ error: message }, 'Failed to refresh Apple access token');
      throw AppError.unauthorized('Failed to refresh access token', ERROR_CODES.OAUTH_TOKEN_EXPIRED);
    }
  }

  /**
   * Revoke tokens (for account deletion compliance)
   */
  async revokeTokens(token: string, tokenType: 'access_token' | 'refresh_token'): Promise<void> {
    try {
      const clientSecret = this.generateClientSecret();

      const params = new URLSearchParams();
      if (env.APPLE_CLIENT_ID) params.append('client_id', env.APPLE_CLIENT_ID);
      params.append('client_secret', clientSecret);
      params.append('token', token);
      params.append('token_type_hint', tokenType);

      const response = await fetch('https://appleid.apple.com/auth/revoke', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });

      if (!response.ok) {
        throw new Error('Token revocation failed');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.fastify.log.error({ error: message }, 'Failed to revoke Apple tokens');
      // Don't throw - revocation failure shouldn't block logout
    }
  }
}
