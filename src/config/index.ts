// backend/src/config/index.ts

/**
 * Config module - Central export for all configurations
 */

// ==================== ENVIRONMENT ====================
export {
  env,
  isProd,
  isDev,
  isStaging,
  isTest,
  getCorsOrigins,
  type Env,
} from './env.js';

// ==================== CONSTANTS ====================
export {
  // App info
  APP,
  
  // Limits
  LIMITS,
  
  // Cache TTL
  CACHE_TTL,
  
  // Security
  BCRYPT_ROUNDS,
  SECURITY,
  
  // Token types
  TOKEN_TYPES,
  
  // Status enums
  USER_STATUS,
  POST_STATUS,
  POST_VISIBILITY,
  SUBSCRIPTION_PLANS,
  
  // Redis keys
  REDIS_KEYS,
  
  // Rate limits
  RATE_LIMITS,
  
  // Error codes
  ERROR_CODES,
  
  // HTTP Status
  HTTP_STATUS,
  
  // WebSocket events
  WS_EVENTS,
  
  // Queue names
  QUEUES,
  
  // MIME types
  MIME_TYPES,
  
  // Notification types
  NOTIFICATION_TYPES,
  
  // Report reasons
  REPORT_REASONS,
  
  // Types
  type ErrorCode,
  type HttpStatus,
  type WsEvent,
  type QueueName,
  type NotificationType,
  type ReportReason,
} from './constants.js';
