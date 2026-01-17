// backend/src/modules/dating/index.ts

/**
 * Dating Module
 * Tinder/Bumble-like matching system
 *
 * Features:
 * - Dating profile management
 *   - Photo gallery (max 6)
 *   - Bio & prompts
 *   - Basic info (height, education, work)
 *   - Lifestyle preferences (smoking, drinking, pets, children)
 *   - Interest tags
 * - Discover/Matching
 *   - Location-based discovery
 *   - Age & distance filters
 *   - Gender preferences
 *   - Boost (profile highlighting)
 *   - Top picks (premium)
 * - Swipe system
 *   - Like / Pass / Super Like
 *   - Daily limits (free vs premium)
 *   - Rewind (premium)
 * - Match management
 *   - Mutual like = match
 *   - Unmatch
 *   - Match conversation creation
 * - Premium features
 *   - Unlimited likes
 *   - See who liked you
 *   - Rewind
 *   - Advanced filters
 *   - Incognito mode
 *   - Top picks
 * - Privacy settings
 *   - Hide age
 *   - Hide distance
 *   - Incognito mode
 *   - Show me toggle
 */

import { FastifyPluginAsync } from 'fastify';
import { datingRoutes } from './dating.routes.js';

// ==================== MODULE PLUGIN ====================

export const datingModule: FastifyPluginAsync = async (fastify) => {
  // Register dating routes
  await fastify.register(datingRoutes);

  fastify.log.info('Dating module registered');
};

// ==================== EXPORTS ====================

// Types
export * from './dating.types.js';

// Schemas
export * from './dating.schema.js';

// Models
export {
  DatingProfile,
  DatingProfileDocument,
  DatingProfileModel,
} from './profiles/dating-profiles.model.js';

export {
  Swipe,
  SwipeDocument,
  SwipeModel,
} from './swipes/swipes.model.js';

export {
  Match,
  MatchDocument,
  MatchModel,
} from './matches/matches.model.js';

// Services
export {
  datingService,
  DatingService,
} from './dating.service.js';

export {
  profilesService,
  ProfilesService,
} from './profiles/profiles.service.js';

export {
  discoverService,
  DiscoverService,
} from './discover/discover.service.js';

export {
  swipesService,
  SwipesService,
} from './swipes/swipes.service.js';

export {
  matchesService,
  MatchesService,
} from './matches/matches.service.js';
