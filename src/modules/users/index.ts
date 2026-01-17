// backend/src/modules/users/index.ts

/**
 * Users Module
 * Fastify plugin that handles all user management functionality
 *
 * Features:
 * - User profile management
 * - User settings (privacy, content, display)
 * - Follow/Unfollow system with pending requests
 * - Block/Mute functionality
 * - Public key management for E2EE
 * - User search
 * - Multi-device session management
 */

import { FastifyPluginAsync } from 'fastify';
import { usersRoutes } from './users.routes.js';

// ==================== MODULE PLUGIN ====================

export const usersModule: FastifyPluginAsync = async (fastify) => {
  // Register user routes
  await fastify.register(usersRoutes);

  // Log module registration
  fastify.log.info('Users module registered');
};

// ==================== RE-EXPORTS ====================

// Service
export { UsersService } from './users.service.js';

// Types (from schemas - Zod inferred types)
export {
  LIMITS,
  usernameSchema,
  updateProfileBodySchema,
  updateSettingsBodySchema,
  updateLocationBodySchema,
  uploadPublicKeyBodySchema,
  registerFCMTokenBodySchema,
  searchUsersParamsSchema,
  paginationParamsSchema,
  type UpdateProfileBody,
  type UpdateSettingsBody,
  type UpdateLocationBody,
  type UploadPublicKeyBody,
  type RegisterFCMTokenBody,
  type SearchUsersParams,
  type PaginationParams,
} from './users.schema.js';

// Additional types (excluding duplicates from schema)
export type {
  UserProfile,
  UserStats,
  UserSubscription,
  UserVerification,
  UserModules,
  PublicUserProfile,
  UserSettings,
  PrivacySettings,
  ContentSettings,
  DisplaySettings,
  NotificationPreferences,
  LocationSettings,
  FollowResult,
  FollowRelationship,
  FollowerInfo,
  FollowRequest,
  BlockedUserInfo,
  MutedUserInfo,
  UserPublicKey,
  UserSearchResult,
  PaginatedResult,
  UserUpdatedEvent,
  UserFollowedEvent,
  UserBlockedEvent,
  UserUnblockedEvent,
} from './users.types.js';

// Models
export { User, UserDocument, IUser } from './users.model.js';
export { UserSettings as UserSettingsModel, UserSettingsDocument, IUserSettings } from './user-settings.model.js';
export { UserKey, UserKeyDocument, IUserKey } from './user-keys.model.js';
export { Session, SessionDocument, ISession } from './sessions.model.js';
export { Follow, FollowDocument, IFollow } from './follows.model.js';
export { Block, BlockDocument, IBlock, Mute, MuteDocument, IMute } from './blocks.model.js';
