// backend/src/config/constants.ts

/**
 * Application-wide constants
 */

// ==================== APP INFO ====================
export const APP = {
  NAME: 'SuperApp',
  VERSION: '1.0.0',
  DESCRIPTION: 'Social + Messaging + Marketplace + Dating Super App',
} as const;

// ==================== LIMITS ====================
export const LIMITS = {
  // Posts
  POST_TEXT_MAX: 2000,
  POST_MEDIA_MAX: 5,
  POST_HASHTAGS_MAX: 10,
  POLL_OPTIONS_MAX: 4,
  POLL_OPTION_TEXT_MAX: 100,

  // Comments
  COMMENT_TEXT_MAX: 500,
  COMMENT_DEPTH_MAX: 3,

  // Users
  USERNAME_MIN: 3,
  USERNAME_MAX: 20,
  DISPLAY_NAME_MAX: 50,
  BIO_MAX: 500,
  PASSWORD_MIN: 8,
  PASSWORD_MAX: 128,

  // Media
  IMAGE_MAX_SIZE: 10 * 1024 * 1024, // 10MB
  VIDEO_MAX_SIZE: 100 * 1024 * 1024, // 100MB
  AVATAR_MAX_SIZE: 5 * 1024 * 1024, // 5MB
  VOICE_MESSAGE_MAX_SIZE: 10 * 1024 * 1024, // 10MB
  VOICE_MAX_SIZE: 10 * 1024 * 1024, // 10MB

  // Pagination
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 100,

  // Messaging
  MESSAGE_TEXT_MAX: 5000,
  GROUP_MEMBERS_MAX: 100,

  // Listings
  LISTING_TITLE_MAX: 100,
  LISTING_DESCRIPTION_MAX: 5000,
  LISTING_MEDIA_MAX: 20,
  SAVED_SEARCHES_MAX: 20,

  // Dating
  DATING_PHOTOS_MAX: 9,
  DATING_BIO_MAX: 500,
  DATING_DAILY_LIKES_FREE: 10,
  DATING_DAILY_LIKES_PREMIUM: 100,
} as const;

// ==================== CACHE TTL (seconds) ====================
export const CACHE_TTL = {
  USER: 5 * 60, // 5 min
  USER_PROFILE: 5 * 60,
  USER_SETTINGS: 5 * 60,
  POST: 5 * 60,
  FEED: 60, // 1 min
  TRENDING: 5 * 60,
  FLAGS: 60,
  FOLLOWING: 5 * 60,
  ONLINE_STATUS: 60,
  CATEGORIES: 60 * 60, // 1 hour
  LISTING: 5 * 60,
  SESSION: 24 * 60 * 60, // 24 hours
  UNREAD_COUNT: 60, // 1 min
} as const;

// ==================== SECURITY ====================
export const BCRYPT_ROUNDS = 12;

export const SECURITY = {
  BCRYPT_ROUNDS: 12,
  OTP_LENGTH: 6,
  OTP_EXPIRY_MINUTES: 10,
  RESET_TOKEN_EXPIRY_HOURS: 24,
  REFRESH_TOKEN_LENGTH: 64,
} as const;

// ==================== TOKEN TYPES ====================
export const TOKEN_TYPES = {
  ACCESS: 'access',
  REFRESH: 'refresh',
} as const;

// ==================== STATUS ENUMS ====================
export const USER_STATUS = {
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  BANNED: 'banned',
  DELETED: 'deleted',
} as const;

export const POST_STATUS = {
  ACTIVE: 'active',
  DELETED: 'deleted',
  HIDDEN: 'hidden',
} as const;

export const POST_VISIBILITY = {
  PUBLIC: 'public',
  PRIVATE: 'private',
  FOLLOWERS: 'followers',
} as const;

export const SUBSCRIPTION_PLANS = {
  FREE: 'free',
  PREMIUM: 'premium',
  BUSINESS: 'business',
} as const;

// ==================== REDIS KEYS ====================
export const REDIS_KEYS = {
  // User related
  USER: 'user',
  USER_SESSION: 'session',
  USER_SETTINGS: 'settings',
  
  // Online status
  ONLINE: 'online',
  SOCKET: 'socket',
  TYPING: 'typing',
  
  // Rate limiting
  RATE_LIMIT: 'rate',
  
  // Cache
  CACHE: 'cache',
  
  // Blacklist
  BLACKLIST: 'blacklist',
  
  // Feature flags
  FLAGS: 'flags',
  
  // Queues
  QUEUE: 'queue',
} as const;

// ==================== RATE LIMITS ====================
export const RATE_LIMITS = {
  // API endpoints
  API_DEFAULT: { max: 100, window: 60 * 1000 }, // 100 per minute
  API_AUTH: { max: 10, window: 15 * 60 * 1000 }, // 10 per 15 min
  API_UPLOAD: { max: 30, window: 60 * 1000 }, // 30 per minute
  
  // WebSocket
  WS_TYPING: { max: 30, window: 60 * 1000 }, // 30 per minute
  WS_MESSAGE: { max: 60, window: 60 * 1000 }, // 60 per minute
} as const;

// ==================== ERROR CODES ====================
export const ERROR_CODES = {
  // Authentication
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  INVALID_TOKEN: 'INVALID_TOKEN',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  USERNAME_TAKEN: 'USERNAME_TAKEN',
  ACCOUNT_DISABLED: 'ACCOUNT_DISABLED',
  ACCOUNT_BANNED: 'ACCOUNT_BANNED',
  INVALID_OTP: 'INVALID_OTP',
  OTP_EXPIRED: 'OTP_EXPIRED',
  TOO_MANY_ATTEMPTS: 'TOO_MANY_ATTEMPTS',

  // Validation
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  INVALID_INPUT: 'INVALID_INPUT',
  MISSING_FIELD: 'MISSING_FIELD',

  // Resources
  NOT_FOUND: 'NOT_FOUND',
  USER_NOT_FOUND: 'USER_NOT_FOUND',
  POST_NOT_FOUND: 'POST_NOT_FOUND',
  LISTING_NOT_FOUND: 'LISTING_NOT_FOUND',
  CONVERSATION_NOT_FOUND: 'CONVERSATION_NOT_FOUND',

  // Actions
  ALREADY_EXISTS: 'ALREADY_EXISTS',
  ALREADY_FOLLOWING: 'ALREADY_FOLLOWING',
  NOT_FOLLOWING: 'NOT_FOLLOWING',
  BLOCKED: 'BLOCKED',
  SELF_ACTION: 'SELF_ACTION',
  LIMIT_EXCEEDED: 'LIMIT_EXCEEDED',
  RATE_LIMITED: 'RATE_LIMITED',

  // Media
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  INVALID_FILE_TYPE: 'INVALID_FILE_TYPE',
  UPLOAD_FAILED: 'UPLOAD_FAILED',

  // Server
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  DATABASE_ERROR: 'DATABASE_ERROR',
} as const;

// ==================== HTTP STATUS ====================
export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
} as const;

// ==================== WEBSOCKET EVENTS ====================
export const WS_EVENTS = {
  // Connection
  CONNECT: 'connect',
  DISCONNECT: 'disconnect',
  AUTHENTICATED: 'authenticated',

  // Messaging
  MESSAGE_NEW: 'message:new',
  MESSAGE_UPDATED: 'message:updated',
  MESSAGE_DELETED: 'message:deleted',
  MESSAGE_READ: 'message:read',
  TYPING_START: 'typing:start',
  TYPING_STOP: 'typing:stop',
  TYPING_UPDATE: 'typing:update',

  // Presence
  USER_ONLINE: 'user:online',
  USER_OFFLINE: 'user:offline',
  PRESENCE_UPDATE: 'presence:update',

  // Notifications
  NOTIFICATION_NEW: 'notification:new',

  // Conversations
  CONVERSATION_JOIN: 'conversation:join',
  CONVERSATION_LEAVE: 'conversation:leave',

  // Dating
  MATCH_NEW: 'match:new',
  LIKE_RECEIVED: 'like:received',
} as const;

// ==================== QUEUE NAMES ====================
export const QUEUES = {
  EMAIL: 'email',
  NOTIFICATION: 'notification',
  MEDIA: 'media',
  TRENDING: 'trending',
  CLEANUP: 'cleanup',
} as const;

// ==================== MIME TYPES ====================
export const MIME_TYPES = {
  IMAGES: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
  VIDEOS: ['video/mp4', 'video/quicktime', 'video/webm'],
  AUDIO: ['audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/webm'],
} as const;

export const ALLOWED_MIME_TYPES = {
  IMAGE: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
  VIDEO: ['video/mp4', 'video/quicktime', 'video/webm'],
  AUDIO: ['audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/webm'],
} as const;

// ==================== NOTIFICATION TYPES ====================
export const NOTIFICATION_TYPES = {
  LIKE: 'like',
  COMMENT: 'comment',
  MENTION: 'mention',
  FOLLOW: 'follow',
  MESSAGE: 'message',
  MATCH: 'match',
  SYSTEM: 'system',
} as const;

// ==================== REPORT REASONS ====================
export const REPORT_REASONS = {
  SPAM: 'spam',
  HARASSMENT: 'harassment',
  HATE_SPEECH: 'hate_speech',
  VIOLENCE: 'violence',
  NUDITY: 'nudity',
  SCAM: 'scam',
  OTHER: 'other',
} as const;

// ==================== TYPE EXPORTS ====================
export type ErrorCode = keyof typeof ERROR_CODES;
export type HttpStatus = (typeof HTTP_STATUS)[keyof typeof HTTP_STATUS];
export type WsEvent = (typeof WS_EVENTS)[keyof typeof WS_EVENTS];
export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];
export type NotificationType = (typeof NOTIFICATION_TYPES)[keyof typeof NOTIFICATION_TYPES];
export type ReportReason = (typeof REPORT_REASONS)[keyof typeof REPORT_REASONS];
