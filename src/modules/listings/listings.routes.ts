// listings.routes.ts
import { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify';
import { ListingsService } from './listings.service.js';
import {
  createListingJsonSchema,
  updateListingJsonSchema,
  getListingsJsonSchema,
  getListingJsonSchema,
  deleteListingJsonSchema,
  createListingSchema,
  updateListingSchema,
  listingQuerySchema,
  CreateListingInput,
  UpdateListingInput,
  ListingQueryInput,
  ListingIdParams,
} from './listings.schema.js';
import { CreateListingDto, UpdateListingDto } from './listings.types.js';

interface ListingRoutesDependencies {
  listingsService: ListingsService;
}

export const listingsRoutes = (
  deps: ListingRoutesDependencies
): FastifyPluginAsync => {
  const { listingsService } = deps;

  return async (fastify) => {
    // ==================== GET LISTINGS ====================
    fastify.get<{
      Querystring: ListingQueryInput;
    }>(
      '/',
      {
        schema: getListingsJsonSchema,
        preHandler: [fastify.optionalAuth],
      },
      async (request, reply) => {
        const userId = request.user?.userId;
        const result = await listingsService.getListings(request.query, userId);

        return reply.send({
          success: true,
          ...result,
        });
      }
    );

    // ==================== GET MY LISTINGS ====================
    fastify.get<{
      Querystring: ListingQueryInput;
    }>(
      '/me',
      {
        schema: getListingsJsonSchema,
        preHandler: [fastify.authenticate],
      },
      async (request, reply) => {
        const userId = request.user.userId;
        const result = await listingsService.getMyListings(userId, request.query);

        return reply.send({
          success: true,
          ...result,
        });
      }
    );

    // ==================== GET LISTING BY ID ====================
    fastify.get<{
      Params: ListingIdParams;
    }>(
      '/:id',
      {
        schema: getListingJsonSchema,
        preHandler: [fastify.optionalAuth],
      },
      async (request, reply) => {
        const userId = request.user?.userId;
        const listing = await listingsService.getListingById(
          request.params.id,
          userId
        );

        return reply.send({
          success: true,
          data: listing,
        });
      }
    );

    // ==================== CREATE LISTING ====================
    fastify.post<{
      Body: CreateListingInput;
    }>(
      '/',
      {
        schema: createListingJsonSchema,
        preHandler: [fastify.authenticate],
      },
      async (request, reply) => {
        const userId = request.user.userId;
        // Parse and validate with Zod to ensure required fields
        const validatedBody = createListingSchema.parse(request.body);
        const listing = await listingsService.createListing(userId, validatedBody as CreateListingDto);

        return reply.status(201).send({
          success: true,
          data: listing,
        });
      }
    );

    // ==================== UPDATE LISTING ====================
    fastify.patch<{
      Params: ListingIdParams;
      Body: UpdateListingInput;
    }>(
      '/:id',
      {
        schema: updateListingJsonSchema,
        preHandler: [fastify.authenticate],
      },
      async (request, reply) => {
        const userId = request.user.userId;
        // Parse and validate with Zod
        const validatedBody = updateListingSchema.parse(request.body);
        const listing = await listingsService.updateListing(
          request.params.id,
          userId,
          validatedBody as UpdateListingDto
        );

        return reply.send({
          success: true,
          data: listing,
        });
      }
    );

    // ==================== DELETE LISTING ====================
    fastify.delete<{
      Params: ListingIdParams;
    }>(
      '/:id',
      {
        schema: deleteListingJsonSchema,
        preHandler: [fastify.authenticate],
      },
      async (request, reply) => {
        const userId = request.user.userId;
        await listingsService.deleteListing(request.params.id, userId);

        return reply.send({
          success: true,
          message: 'Listing deleted successfully',
        });
      }
    );

    // ==================== MARK AS SOLD ====================
    fastify.post<{
      Params: ListingIdParams;
    }>(
      '/:id/sold',
      {
        schema: getListingJsonSchema,
        preHandler: [fastify.authenticate],
      },
      async (request, reply) => {
        const userId = request.user.userId;
        const listing = await listingsService.markAsSold(
          request.params.id,
          userId
        );

        return reply.send({
          success: true,
          data: listing,
        });
      }
    );

    // ==================== CONTACT SELLER ====================
    fastify.post<{
      Params: ListingIdParams;
    }>(
      '/:id/contact',
      {
        schema: getListingJsonSchema,
        preHandler: [fastify.authenticate],
      },
      async (request, reply) => {
        const userId = request.user.userId;
        const sellerId = await listingsService.contactSeller(
          request.params.id,
          userId
        );

        return reply.send({
          success: true,
          data: {
            sellerId,
            message: 'Conversation initiated',
          },
        });
      }
    );
  };
};
