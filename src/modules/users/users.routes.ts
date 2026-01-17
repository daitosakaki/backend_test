// backend/src/modules/users/users.routes.ts

/**
 * Users Routes
 * HTTP endpoint handlers for user management
 */

import { FastifyPluginAsync } from 'fastify';
import { UsersService } from './users.service.js';
import {
  updateProfileBodySchema,
  updateSettingsBodySchema,
  uploadPublicKeyBodySchema,
  searchUsersParamsSchema,
  paginationParamsSchema,
  UpdateProfileBody,
  UpdateSettingsBody,
  UploadPublicKeyBody,
  SearchUsersParams,
  PaginationParams,
} from './users.schema.js';
import {
  getMeSchema,
  getUserSchema,
  updateProfileSchema,
  getSettingsSchema,
  getFollowListSchema,
  followUserSchema,
  searchUsersSchema,
  getPublicKeysSchema,
  getBlockedUsersSchema,
} from './users.schema.js';

// ==================== ROUTE PLUGIN ====================

export const usersRoutes: FastifyPluginAsync = async (fastify) => {
  const usersService = new UsersService(fastify);

  // ==================== PROFILE ROUTES ====================

  /**
   * GET /users/me
   * Get current user's profile
   */
  fastify.get(
    '/me',
    {
      onRequest: [fastify.authenticate],
      schema: getMeSchema,
    },
    async (request) => {
      const user = await usersService.getProfile(request.user.userId);
      return { success: true, data: user };
    }
  );

  /**
   * PATCH /users/me
   * Update current user's profile
   */
  fastify.patch<{ Body: UpdateProfileBody }>(
    '/me',
    {
      onRequest: [fastify.authenticate],
      schema: updateProfileSchema,
    },
    async (request) => {
      const body = updateProfileBodySchema.parse(request.body);
      const user = await usersService.updateProfile(request.user.userId, body);
      return { success: true, data: user };
    }
  );

  /**
   * GET /users/me/settings
   * Get current user's settings
   */
  fastify.get(
    '/me/settings',
    {
      onRequest: [fastify.authenticate],
      schema: getSettingsSchema,
    },
    async (request) => {
      const settings = await usersService.getSettings(request.user.userId);
      return { success: true, data: settings };
    }
  );

  /**
   * PATCH /users/me/settings
   * Update current user's settings
   */
  fastify.patch<{ Body: UpdateSettingsBody }>(
    '/me/settings',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const body = updateSettingsBodySchema.parse(request.body);
      const settings = await usersService.updateSettings(request.user.userId, body);
      return { success: true, data: settings };
    }
  );

  // ==================== PUBLIC KEY ROUTES (E2EE) ====================

  /**
   * POST /users/me/keys
   * Upload/Update public key for E2EE
   */
  fastify.post<{ Body: UploadPublicKeyBody }>(
    '/me/keys',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const body = uploadPublicKeyBodySchema.parse(request.body);
      const key = await usersService.uploadPublicKey(
        request.user.userId,
        body.publicKey,
        body.deviceId,
        body.deviceName,
        body.platform
      );
      return reply.code(201).send({ success: true, data: key });
    }
  );

  /**
   * DELETE /users/me/keys/:deviceId
   * Deactivate a device's public key
   */
  fastify.delete<{ Params: { deviceId: string } }>(
    '/me/keys/:deviceId',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      await usersService.deactivatePublicKey(request.user.userId, request.params.deviceId);
      return { success: true };
    }
  );

  /**
   * GET /users/:id/keys
   * Get user's public keys
   */
  fastify.get<{ Params: { id: string } }>(
    '/:id/keys',
    {
      onRequest: [fastify.authenticate],
      schema: getPublicKeysSchema,
    },
    async (request) => {
      const keys = await usersService.getPublicKeys(request.params.id);
      return { success: true, data: keys };
    }
  );

  // ==================== USER LOOKUP ROUTES ====================

  /**
   * GET /users/search
   * Search users
   */
  fastify.get<{ Querystring: SearchUsersParams }>(
    '/search',
    {
      onRequest: [fastify.authenticate],
      schema: searchUsersSchema,
    },
    async (request) => {
      const params = searchUsersParamsSchema.parse(request.query);
      const users = await usersService.searchUsers(
        params.q,
        request.user.userId,
        params.limit
      );
      return { success: true, data: users };
    }
  );

  /**
   * GET /users/blocked
   * Get blocked users list
   */
  fastify.get(
    '/blocked',
    {
      onRequest: [fastify.authenticate],
      schema: getBlockedUsersSchema,
    },
    async (request) => {
      const users = await usersService.getBlockedUsers(request.user.userId);
      return { success: true, data: users };
    }
  );

  /**
   * GET /users/username/:username
   * Get user by username
   */
  fastify.get<{ Params: { username: string } }>(
    '/username/:username',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const user = await usersService.getByUsername(
        request.params.username,
        request.user.userId
      );
      return { success: true, data: user };
    }
  );

  /**
   * GET /users/:id
   * Get user by ID
   */
  fastify.get<{ Params: { id: string } }>(
    '/:id',
    {
      onRequest: [fastify.authenticate],
      schema: getUserSchema,
    },
    async (request) => {
      const user = await usersService.getPublicProfile(
        request.params.id,
        request.user.userId
      );
      return { success: true, data: user };
    }
  );

  // ==================== FOLLOW ROUTES ====================

  /**
   * GET /users/:id/followers
   * Get user's followers
   */
  fastify.get<{ Params: { id: string }; Querystring: PaginationParams }>(
    '/:id/followers',
    {
      onRequest: [fastify.authenticate],
      schema: getFollowListSchema,
    },
    async (request) => {
      const params = paginationParamsSchema.parse(request.query);
      const result = await usersService.getFollowers(
        request.params.id,
        request.user.userId,
        params
      );
      return { success: true, ...result };
    }
  );

  /**
   * GET /users/:id/following
   * Get user's following list
   */
  fastify.get<{ Params: { id: string }; Querystring: PaginationParams }>(
    '/:id/following',
    {
      onRequest: [fastify.authenticate],
      schema: getFollowListSchema,
    },
    async (request) => {
      const params = paginationParamsSchema.parse(request.query);
      const result = await usersService.getFollowing(
        request.params.id,
        request.user.userId,
        params
      );
      return { success: true, ...result };
    }
  );

  /**
   * POST /users/:id/follow
   * Follow a user
   */
  fastify.post<{ Params: { id: string } }>(
    '/:id/follow',
    {
      onRequest: [fastify.authenticate],
      schema: followUserSchema,
    },
    async (request) => {
      const result = await usersService.followUser(
        request.user.userId,
        request.params.id
      );
      return { success: true, data: result };
    }
  );

  /**
   * DELETE /users/:id/follow
   * Unfollow a user
   */
  fastify.delete<{ Params: { id: string } }>(
    '/:id/follow',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      await usersService.unfollowUser(request.user.userId, request.params.id);
      return { success: true };
    }
  );

  /**
   * POST /users/:id/follow/accept
   * Accept a follow request
   */
  fastify.post<{ Params: { id: string } }>(
    '/:id/follow/accept',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      await usersService.acceptFollowRequest(request.user.userId, request.params.id);
      return { success: true };
    }
  );

  /**
   * POST /users/:id/follow/reject
   * Reject a follow request
   */
  fastify.post<{ Params: { id: string } }>(
    '/:id/follow/reject',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      await usersService.rejectFollowRequest(request.user.userId, request.params.id);
      return { success: true };
    }
  );

  // ==================== BLOCK ROUTES ====================

  /**
   * POST /users/:id/block
   * Block a user
   */
  fastify.post<{ Params: { id: string } }>(
    '/:id/block',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      await usersService.blockUser(request.user.userId, request.params.id);
      return { success: true };
    }
  );

  /**
   * DELETE /users/:id/block
   * Unblock a user
   */
  fastify.delete<{ Params: { id: string } }>(
    '/:id/block',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      await usersService.unblockUser(request.user.userId, request.params.id);
      return { success: true };
    }
  );
};
