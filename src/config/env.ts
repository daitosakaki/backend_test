import { z } from 'zod';
import 'dotenv/config';

const envSchema = z.object({
  // App
  NODE_ENV: z.enum(['development', 'staging', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default('0.0.0.0'),
  API_VERSION: z.string().default('v1'),
  APP_NAME: z.string().default('SuperApp'),

  // Database
  MONGODB_URI: z.string().url(),
  MONGODB_DB_NAME: z.string().default('superapp'),
  REDIS_URL: z.string().url(),
  REDIS_KEY_PREFIX: z.string().default('superapp:'),

  // JWT
  JWT_SECRET: z.string().min(32),
  JWT_ACCESS_EXPIRES: z.string().default('15m'),
  JWT_REFRESH_EXPIRES: z.string().default('7d'),
  JWT_ISSUER: z.string().default('superapp'),
  ADMIN_JWT_SECRET: z.string().min(32).optional(), // Admin panel için ayrı secret

  // Google Cloud Storage
  GCS_BUCKET: z.string().optional(),
  GCS_PROJECT_ID: z.string().optional(),
  GCP_PROJECT_ID: z.string().optional(), // Alias for GCS_PROJECT_ID
  GCS_KEY_FILE: z.string().optional(), // Service account key file path
  GOOGLE_APPLICATION_CREDENTIALS: z.string().optional(),
  CDN_BASE_URL: z.string().url().optional(), // CDN URL for media files

  // Firebase
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.string().email().optional(),
  FIREBASE_SERVICE_ACCOUNT: z.string().optional(), // JSON string of service account

  // OAuth
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  APPLE_CLIENT_ID: z.string().optional(),
  APPLE_TEAM_ID: z.string().optional(),
  APPLE_KEY_ID: z.string().optional(),
  APPLE_PRIVATE_KEY: z.string().optional(),

  // Rate Limit
  RATE_LIMIT_MAX: z.coerce.number().default(100),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(60000),

  // CORS
  CORS_ORIGINS: z.string().default('*'),
  CORS_CREDENTIALS: z.coerce.boolean().default(true),

  // Logging
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

  // Feature Toggles
  ENABLE_SOCKET: z.coerce.boolean().default(true),
  ENABLE_SWAGGER: z.coerce.boolean().default(true),
  ENABLE_WORKERS: z.coerce.boolean().default(true),
  ENABLE_LISTINGS: z.coerce.boolean().default(false), // Faz 2
  ENABLE_DATING: z.coerce.boolean().default(false), // Faz 3

  // Email - SMTP (Optional)
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().email().optional(),

  // Email - Services (Optional, alternatives to SMTP)
  SENDGRID_API_KEY: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().email().optional(), // Default from address for all email services
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:');
  console.error(JSON.stringify(parsed.error.flatten().fieldErrors, null, 2));
  process.exit(1);
}

export const env = parsed.data;

// Helpers
export const isProd = env.NODE_ENV === 'production';
export const isDev = env.NODE_ENV === 'development';
export const isStaging = env.NODE_ENV === 'staging';
export const isTest = env.NODE_ENV === 'test';

// Parsed helpers
export const getCorsOrigins = (): string[] | string => {
  if (env.CORS_ORIGINS === '*') return '*';
  return env.CORS_ORIGINS.split(',').map((origin) => origin.trim());
};

export type Env = z.infer<typeof envSchema>;
