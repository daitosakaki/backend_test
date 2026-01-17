// backend/src/shared/events/handlers/index.ts

/**
 * Event Handlers Initializer
 * Registers all event handlers on application startup
 */

import { FastifyInstance } from 'fastify';
import { initNotificationHandlers } from './notification.handler.js';
import { initCacheHandlers } from './cache.handler.js';

/**
 * Initialize all event handlers
 * Call this function during application startup
 */
export function initEventHandlers(fastify: FastifyInstance): void {
  fastify.log.info('Initializing event handlers...');

  // Initialize notification handlers
  initNotificationHandlers(fastify);

  // Initialize cache invalidation handlers
  initCacheHandlers(fastify);

  // Add more handler initializers here as needed
  // initStatsHandlers(fastify);
  // initSearchIndexHandlers(fastify);

  fastify.log.info('All event handlers initialized');
}

export { initNotificationHandlers } from './notification.handler.js';
export { initCacheHandlers } from './cache.handler.js';
