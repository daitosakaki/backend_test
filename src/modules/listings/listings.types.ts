// listings.types.ts
import { ObjectId } from 'mongoose';

// ==================== ENUMS ====================
export enum ListingStatus {
  ACTIVE = 'active',
  SOLD = 'sold',
  EXPIRED = 'expired',
  DELETED = 'deleted',
  HIDDEN = 'hidden',
}

export enum ModerationStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

export enum PriceType {
  FIXED = 'fixed',
  NEGOTIABLE = 'negotiable',
  FREE = 'free',
  CONTACT = 'contact',
}

export enum PromotionType {
  FEATURED = 'featured',
  URGENT = 'urgent',
  TOP = 'top',
}

export enum MediaType {
  IMAGE = 'image',
  VIDEO = 'video',
}

export enum AttributeType {
  TEXT = 'text',
  NUMBER = 'number',
  SELECT = 'select',
  MULTISELECT = 'multiselect',
  BOOLEAN = 'boolean',
}

// ==================== INTERFACES ====================
export interface IListingMedia {
  type: MediaType;
  url: string;
  thumbnailUrl?: string;
  order: number;
  isMain: boolean;
}

export interface IListingLocation {
  type: 'Point';
  coordinates: [number, number]; // [longitude, latitude]
  city: string;
  district?: string;
  neighborhood?: string;
}

export interface IListingPrice {
  amount: number;
  currency: string;
  isNegotiable: boolean;
  priceType: PriceType;
}

export interface IListingCategory {
  main: string;
  sub?: string;
  path: string;
}

export interface IListingContact {
  showPhone: boolean;
  phone?: string;
  whatsapp: boolean;
}

export interface IListingStats {
  viewsCount: number;
  favoritesCount: number;
  messagesCount: number;
}

export interface IListingPromotion {
  isPromoted: boolean;
  promotedUntil?: Date;
  promotionType?: PromotionType;
}

export interface IListing {
  _id: ObjectId;
  sellerId: ObjectId;
  category: IListingCategory;
  title: string;
  description: string;
  price: IListingPrice;
  media: IListingMedia[];
  location: IListingLocation;
  attributes: Map<string, unknown>;
  contact: IListingContact;
  stats: IListingStats;
  promotion: IListingPromotion;
  status: ListingStatus;
  moderationStatus: ModerationStatus;
  expiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== DTOs ====================
export interface CreateListingDto {
  categoryPath: string;
  title: string;
  description: string;
  price: {
    amount: number;
    currency?: string;
    isNegotiable?: boolean;
    priceType?: PriceType;
  };
  location: {
    coordinates: [number, number];
    city: string;
    district?: string;
    neighborhood?: string;
  };
  attributes?: Record<string, unknown>;
  contact?: {
    showPhone?: boolean;
    phone?: string;
    whatsapp?: boolean;
  };
}

export interface UpdateListingDto {
  title?: string;
  description?: string;
  price?: Partial<CreateListingDto['price']>;
  location?: {
    coordinates?: [number, number];
    city?: string;
    district?: string;
    neighborhood?: string;
  };
  attributes?: Record<string, unknown>;
  contact?: Partial<CreateListingDto['contact']>;
  status?: ListingStatus;
  media?: Array<{
    type?: 'image' | 'video';
    url?: string;
    thumbnailUrl?: string;
    order?: number;
    isMain?: boolean;
  }>;
}

export interface ListingQueryParams {
  cursor?: string;
  limit?: number;
  category?: string;
  city?: string;
  district?: string;
  minPrice?: number;
  maxPrice?: number;
  sellerId?: string;
  status?: ListingStatus;
  sort?: 'newest' | 'oldest' | 'price_asc' | 'price_desc';
  q?: string; // search query
  lat?: number;
  lng?: number;
  radius?: number; // km
}

export interface ListingResponse {
  id: string;
  sellerId: string;
  seller?: {
    id: string;
    username: string;
    avatar?: string;
    isVerified: boolean;
  };
  category: IListingCategory;
  title: string;
  description: string;
  price: IListingPrice;
  media: IListingMedia[];
  location: {
    city: string;
    district?: string;
    neighborhood?: string;
  };
  attributes: Record<string, unknown>;
  stats: IListingStats;
  promotion: {
    isPromoted: boolean;
    promotedUntil?: string;
    promotionType?: PromotionType;
  };
  status: ListingStatus;
  isFavorited?: boolean;
  expiresAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedListingsResponse {
  data: ListingResponse[];
  pagination: {
    hasMore: boolean;
    nextCursor: string | null;
  };
}
