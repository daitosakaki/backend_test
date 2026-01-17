// backend/src/plugins/index.ts

/**
 * Plugins Module Exports
 */

export { databasePlugin } from './database.js';
export { redisPlugin } from './redis.js';
export { jwtPlugin } from './jwt.js';
export { corsPlugin } from './cors.js';
export { rateLimitPlugin, getRateLimitConfig, createRateLimit } from './rate-limit.js';
export { multipartPlugin, getFileCategory, getSizeLimit } from './multipart.js';
export { swaggerPlugin } from './swagger.js';
export { socketPlugin, emitToUser, emitToConversation, isUserOnline } from './socket.js';
export { errorHandlerPlugin } from './error-handler.js';

// Type exports
export type { JwtPayload } from './jwt.js';
export type { SocketUser, AuthenticatedSocket } from './socket.js';
