// backend/test/helpers/factories/index.ts

/**
 * Test Factories Index
 * Export all test data factories
 */

export * from './user.factory.js';
export * from './post.factory.js';
export * from './message.factory.js';

// ==================== RESET ALL COUNTERS ====================

import { resetUserCounter } from './user.factory.js';
import { resetPostCounter } from './post.factory.js';
import { resetMessageCounter, resetConversationCounter } from './message.factory.js';

/**
 * Reset all factory counters
 * Call this in beforeEach to ensure consistent IDs across tests
 */
export function resetAllFactories(): void {
  resetUserCounter();
  resetPostCounter();
  resetMessageCounter();
  resetConversationCounter();
}
