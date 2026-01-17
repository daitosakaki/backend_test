// listings.schema.ts
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { PriceType, ListingStatus } from './listings.types.js';

// ==================== COMMON SCHEMAS ====================
const coordinatesSchema = z.tuple([
  z.number().min(-180).max(180), // longitude
  z.number().min(-90).max(90),   // latitude
]);

const priceSchema = z.object({
  amount: z.number().min(0),
  currency: z.string().default('TRY'),
  isNegotiable: z.boolean().default(false),
  priceType: z.nativeEnum(PriceType).default(PriceType.FIXED),
});

const locationSchema = z.object({
  coordinates: coordinatesSchema,
  city: z.string().min(1).max(100),
  district: z.string().max(100).optional(),
  neighborhood: z.string().max(100).optional(),
});

const contactSchema = z.object({
  showPhone: z.boolean().default(true),
  phone: z.string().max(20).optional(),
  whatsapp: z.boolean().default(false),
});

const mediaItemSchema = z.object({
  type: z.enum(['image', 'video']).default('image'),
  url: z.string().url(),
  thumbnailUrl: z.string().url().optional(),
  order: z.number().int().min(0).default(0),
  isMain: z.boolean().default(false),
});

// ==================== REQUEST SCHEMAS ====================
export const createListingSchema = z.object({
  categoryPath: z.string().min(1).max(200),
  title: z.string().min(3).max(100).trim(),
  description: z.string().min(10).max(5000).trim(),
  price: priceSchema.partial().required({ amount: true }),
  location: locationSchema,
  attributes: z.record(z.unknown()).optional(),
  contact: contactSchema.partial().optional(),
  media: z.array(mediaItemSchema).max(20).optional(),
});

export const updateListingSchema = z.object({
  title: z.string().min(3).max(100).trim().optional(),
  description: z.string().min(10).max(5000).trim().optional(),
  price: priceSchema.partial().optional(),
  location: locationSchema.partial().optional(),
  attributes: z.record(z.unknown()).optional(),
  contact: contactSchema.partial().optional(),
  status: z.enum([ListingStatus.ACTIVE, ListingStatus.SOLD, ListingStatus.HIDDEN]).optional(),
  media: z.array(mediaItemSchema).max(20).optional(),
});

export const listingQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  category: z.string().optional(),
  city: z.string().optional(),
  district: z.string().optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sellerId: z.string().optional(),
  status: z.nativeEnum(ListingStatus).optional(),
  sort: z.enum(['newest', 'oldest', 'price_asc', 'price_desc']).default('newest'),
  q: z.string().max(200).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radius: z.coerce.number().min(1).max(500).default(50).optional(), // km
});

export const listingIdParamSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid listing ID'),
});

// ==================== RESPONSE SCHEMAS ====================
export const listingResponseSchema = z.object({
  id: z.string(),
  sellerId: z.string(),
  seller: z.object({
    id: z.string(),
    username: z.string(),
    avatar: z.string().optional(),
    isVerified: z.boolean(),
  }).optional(),
  category: z.object({
    main: z.string(),
    sub: z.string().optional(),
    path: z.string(),
  }),
  title: z.string(),
  description: z.string(),
  price: priceSchema,
  media: z.array(mediaItemSchema),
  location: z.object({
    city: z.string(),
    district: z.string().optional(),
    neighborhood: z.string().optional(),
  }),
  attributes: z.record(z.unknown()),
  stats: z.object({
    viewsCount: z.number(),
    favoritesCount: z.number(),
    messagesCount: z.number(),
  }),
  promotion: z.object({
    isPromoted: z.boolean(),
    promotedUntil: z.string().optional(),
    promotionType: z.string().optional(),
  }),
  status: z.nativeEnum(ListingStatus),
  isFavorited: z.boolean().optional(),
  expiresAt: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const paginatedListingsResponseSchema = z.object({
  data: z.array(listingResponseSchema),
  pagination: z.object({
    hasMore: z.boolean(),
    nextCursor: z.string().nullable(),
  }),
});

// ==================== JSON SCHEMAS FOR FASTIFY ====================
export const createListingJsonSchema = {
  body: zodToJsonSchema(createListingSchema, 'createListingSchema'),
};

export const updateListingJsonSchema = {
  body: zodToJsonSchema(updateListingSchema, 'updateListingSchema'),
  params: zodToJsonSchema(listingIdParamSchema, 'listingIdParamSchema'),
};

export const getListingsJsonSchema = {
  querystring: zodToJsonSchema(listingQuerySchema, 'listingQuerySchema'),
};

export const getListingJsonSchema = {
  params: zodToJsonSchema(listingIdParamSchema, 'listingIdParamSchema'),
};

export const deleteListingJsonSchema = {
  params: zodToJsonSchema(listingIdParamSchema, 'listingIdParamSchema'),
};

// ==================== TYPE EXPORTS ====================
export type CreateListingInput = z.infer<typeof createListingSchema>;
export type UpdateListingInput = z.infer<typeof updateListingSchema>;
export type ListingQueryInput = z.infer<typeof listingQuerySchema>;
export type ListingIdParams = z.infer<typeof listingIdParamSchema>;
