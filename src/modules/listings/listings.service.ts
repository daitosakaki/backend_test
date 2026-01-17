// listings.service.ts
import { FilterQuery, Types } from 'mongoose';
import { Listing, IListingDocument } from './listings.model.js';
import {
  CreateListingDto,
  UpdateListingDto,
  ListingQueryParams,
  ListingResponse,
  PaginatedListingsResponse,
  ListingStatus,
  ModerationStatus,
  IListingMedia,
} from './listings.types.js';
import { CacheService } from '../../shared/cache/cache.service.js';
import { FavoritesService } from './favorites/favorites.service.js';
import { AppError } from '../../shared/errors/app-error.js';
import {
  encodeCursor,
  decodeCursor,
  createPaginatedResult,
  CursorData as BaseCursorData,
} from '../../shared/utils/pagination.js';

interface CursorData extends BaseCursorData {
  id: string;
  createdAt: string;
  price?: number;
}

// Event emitter interface for listings
interface IListingsEventEmitter {
  emit(event: string, data: any): boolean;
  on(event: string, listener: (data: any) => void): any;
}

export class ListingsService {
  private readonly CACHE_TTL = 300; // 5 minutes
  private readonly CACHE_PREFIX = 'listing:';

  constructor(
    private readonly cacheService: CacheService,
    private readonly eventEmitter: IListingsEventEmitter,
    private readonly favoritesService: FavoritesService
  ) {}

  // ==================== CREATE ====================
  async createListing(
    sellerId: string,
    dto: CreateListingDto,
    mediaFiles?: IListingMedia[]
  ): Promise<ListingResponse> {
    const listing = new Listing({
      sellerId: new Types.ObjectId(sellerId),
      category: {
        path: dto.categoryPath,
        main: dto.categoryPath.split('/')[0],
        sub: dto.categoryPath.split('/')[1],
      },
      title: dto.title,
      description: dto.description,
      price: {
        amount: dto.price.amount,
        currency: dto.price.currency || 'TRY',
        isNegotiable: dto.price.isNegotiable || false,
        priceType: dto.price.priceType || 'fixed',
      },
      location: {
        type: 'Point',
        coordinates: dto.location.coordinates,
        city: dto.location.city,
        district: dto.location.district,
        neighborhood: dto.location.neighborhood,
      },
      attributes: dto.attributes ? new Map(Object.entries(dto.attributes)) : new Map(),
      contact: dto.contact || {},
      media: mediaFiles || [],
    });

    await listing.save();

    // Emit event for further processing (moderation, indexing, etc.)
    this.eventEmitter.emit('listing:created', {
      listingId: listing._id.toString(),
      sellerId,
      category: dto.categoryPath,
    });

    // Invalidate seller's listings cache
    await this.invalidateSellerCache(sellerId);

    return this.toResponse(listing);
  }

  // ==================== READ ====================
  async getListingById(
    id: string,
    userId?: string,
    incrementViews = true
  ): Promise<ListingResponse> {
    // Try cache first
    const cacheKey = `${this.CACHE_PREFIX}${id}`;
    const cached = await this.cacheService.get<IListingDocument>(cacheKey);

    let listing: IListingDocument | null;

    if (cached) {
      listing = cached;
    } else {
      listing = await Listing.findById(id).populate('sellerId', 'username avatar isVerified');

      if (!listing) {
        throw new AppError('Listing not found', 404);
      }

      // Cache the listing
      await this.cacheService.set(cacheKey, listing, this.CACHE_TTL);
    }

    // Increment views (fire and forget)
    if (incrementViews && listing.status === ListingStatus.ACTIVE) {
      listing.incrementViews().catch(console.error);
    }

    // Check if user has favorited
    let isFavorited = false;
    if (userId) {
      isFavorited = await this.favoritesService.isFavorited(userId, id);
    }

    return this.toResponse(listing, isFavorited);
  }

  async getListings(
    params: ListingQueryParams,
    userId?: string
  ): Promise<PaginatedListingsResponse> {
    const {
      cursor,
      limit = 20,
      category,
      city,
      district,
      minPrice,
      maxPrice,
      sellerId,
      status,
      sort = 'newest',
      q,
      lat,
      lng,
      radius,
    } = params;

    // Build query
    const query: FilterQuery<IListingDocument> = {
      status: status || ListingStatus.ACTIVE,
      moderationStatus: ModerationStatus.APPROVED,
    };

    // Category filter
    if (category) {
      query['category.path'] = { $regex: `^${category}` };
    }

    // Location filters
    if (city) {
      query['location.city'] = city;
    }
    if (district) {
      query['location.district'] = district;
    }

    // Geo query
    if (lat !== undefined && lng !== undefined && radius) {
      query['location'] = {
        $nearSphere: {
          $geometry: {
            type: 'Point',
            coordinates: [lng, lat],
          },
          $maxDistance: radius * 1000, // Convert km to meters
        },
      };
    }

    // Price filters
    if (minPrice !== undefined || maxPrice !== undefined) {
      query['price.amount'] = {};
      if (minPrice !== undefined) {
        query['price.amount'].$gte = minPrice;
      }
      if (maxPrice !== undefined) {
        query['price.amount'].$lte = maxPrice;
      }
    }

    // Seller filter
    if (sellerId) {
      query.sellerId = new Types.ObjectId(sellerId);
    }

    // Text search
    if (q) {
      query.$text = { $search: q };
    }

    // Cursor pagination
    const cursorData = cursor ? decodeCursor<CursorData>(cursor) : null;
    if (cursorData) {
      const cursorQuery = this.buildCursorQuery(cursorData, sort);
      Object.assign(query, cursorQuery);
    }

    // Sort configuration
    const sortConfig = this.getSortConfig(sort);

    // Execute query
    const listings = await Listing.find(query)
      .sort(sortConfig)
      .limit(limit + 1)
      .populate('sellerId', 'username avatar isVerified')
      .lean();

    // Check favorites if user is authenticated
    let favoritedIds: Set<string> = new Set();
    if (userId && listings.length > 0) {
      const listingIds = listings.map((l) => l._id.toString());
      favoritedIds = await this.favoritesService.getFavoritedIds(userId, listingIds);
    }

    // Build paginated response
    const hasMore = listings.length > limit;
    const data = hasMore ? listings.slice(0, limit) : listings;

    const lastItem = data[data.length - 1];
    const nextCursor =
      hasMore && lastItem
        ? encodeCursor({
            id: lastItem._id.toString(),
            createdAt: lastItem.createdAt.toISOString(),
            price: lastItem.price?.amount,
          })
        : null;

    return {
      data: data.map((l) =>
        this.toResponse(l as IListingDocument, favoritedIds.has(l._id.toString()))
      ),
      pagination: {
        hasMore,
        nextCursor,
      },
    };
  }

  async getMyListings(
    userId: string,
    params: ListingQueryParams
  ): Promise<PaginatedListingsResponse> {
    return this.getListings({ ...params, sellerId: userId }, userId);
  }

  // ==================== UPDATE ====================
  async updateListing(
    id: string,
    sellerId: string,
    dto: UpdateListingDto
  ): Promise<ListingResponse> {
    const listing = await Listing.findById(id);

    if (!listing) {
      throw new AppError('Listing not found', 404);
    }

    if (listing.sellerId.toString() !== sellerId) {
      throw new AppError('Not authorized to update this listing', 403);
    }

    if (listing.status === ListingStatus.DELETED) {
      throw new AppError('Cannot update deleted listing', 400);
    }

    // Update fields
    if (dto.title) listing.title = dto.title;
    if (dto.description) listing.description = dto.description;

    if (dto.price) {
      if (dto.price.amount !== undefined) listing.price.amount = dto.price.amount;
      if (dto.price.currency) listing.price.currency = dto.price.currency;
      if (dto.price.isNegotiable !== undefined)
        listing.price.isNegotiable = dto.price.isNegotiable;
      if (dto.price.priceType) listing.price.priceType = dto.price.priceType;
    }

    if (dto.location) {
      if (dto.location.coordinates)
        listing.location.coordinates = dto.location.coordinates;
      if (dto.location.city) listing.location.city = dto.location.city;
      if (dto.location.district) listing.location.district = dto.location.district;
      if (dto.location.neighborhood)
        listing.location.neighborhood = dto.location.neighborhood;
    }

    if (dto.attributes) {
      listing.attributes = new Map(Object.entries(dto.attributes));
    }

    if (dto.contact) {
      Object.assign(listing.contact, dto.contact);
    }

    if (dto.status) {
      listing.status = dto.status;
    }

    await listing.save();

    // Invalidate cache
    await this.invalidateListingCache(id);
    await this.invalidateSellerCache(sellerId);

    // Emit event
    this.eventEmitter.emit('listing:updated', {
      listingId: id,
      sellerId,
      changes: Object.keys(dto),
    });

    return this.toResponse(listing);
  }

  // ==================== DELETE ====================
  async deleteListing(id: string, sellerId: string): Promise<void> {
    const listing = await Listing.findById(id);

    if (!listing) {
      throw new AppError('Listing not found', 404);
    }

    if (listing.sellerId.toString() !== sellerId) {
      throw new AppError('Not authorized to delete this listing', 403);
    }

    // Soft delete
    listing.status = ListingStatus.DELETED;
    await listing.save();

    // Invalidate cache
    await this.invalidateListingCache(id);
    await this.invalidateSellerCache(sellerId);

    // Emit event
    this.eventEmitter.emit('listing:deleted', {
      listingId: id,
      sellerId,
    });
  }

  // ==================== MARK AS SOLD ====================
  async markAsSold(id: string, sellerId: string): Promise<ListingResponse> {
    return this.updateListing(id, sellerId, { status: ListingStatus.SOLD });
  }

  // ==================== CONTACT SELLER ====================
  async contactSeller(listingId: string, buyerId: string): Promise<string> {
    const listing = await Listing.findById(listingId);

    if (!listing) {
      throw new AppError('Listing not found', 404);
    }

    if (listing.sellerId.toString() === buyerId) {
      throw new AppError('Cannot contact yourself', 400);
    }

    if (listing.status !== ListingStatus.ACTIVE) {
      throw new AppError('Listing is not available', 400);
    }

    // Increment messages count
    await listing.updateOne({ $inc: { 'stats.messagesCount': 1 } });

    // Emit event to create conversation
    this.eventEmitter.emit('listing:contact', {
      listingId,
      sellerId: listing.sellerId.toString(),
      buyerId,
      listingTitle: listing.title,
    });

    return listing.sellerId.toString();
  }

  // ==================== HELPERS ====================
  private toResponse(
    listing: IListingDocument | Record<string, unknown>,
    isFavorited = false
  ): ListingResponse {
    const doc = listing as IListingDocument & { sellerId: { _id: Types.ObjectId; username: string; avatar?: string; isVerified: boolean } };

    return {
      id: doc._id?.toString() || (doc as Record<string, unknown>)['_id']?.toString(),
      sellerId: typeof doc.sellerId === 'object' && doc.sellerId._id
        ? doc.sellerId._id.toString()
        : doc.sellerId?.toString(),
      seller: typeof doc.sellerId === 'object' && doc.sellerId._id
        ? {
            id: doc.sellerId._id.toString(),
            username: doc.sellerId.username,
            avatar: doc.sellerId.avatar,
            isVerified: doc.sellerId.isVerified || false,
          }
        : undefined,
      category: {
        main: doc.category.main,
        sub: doc.category.sub,
        path: doc.category.path,
      },
      title: doc.title,
      description: doc.description,
      price: {
        amount: doc.price.amount,
        currency: doc.price.currency,
        isNegotiable: doc.price.isNegotiable,
        priceType: doc.price.priceType,
      },
      media: doc.media || [],
      location: {
        city: doc.location.city,
        district: doc.location.district,
        neighborhood: doc.location.neighborhood,
      },
      attributes: doc.attributes instanceof Map
        ? Object.fromEntries(doc.attributes)
        : (doc.attributes || {}),
      stats: {
        viewsCount: doc.stats?.viewsCount || 0,
        favoritesCount: doc.stats?.favoritesCount || 0,
        messagesCount: doc.stats?.messagesCount || 0,
      },
      promotion: {
        isPromoted: doc.promotion?.isPromoted || false,
        promotedUntil: doc.promotion?.promotedUntil?.toISOString(),
        promotionType: doc.promotion?.promotionType,
      },
      status: doc.status,
      isFavorited,
      expiresAt: doc.expiresAt?.toISOString(),
      createdAt: doc.createdAt?.toISOString() || new Date().toISOString(),
      updatedAt: doc.updatedAt?.toISOString() || new Date().toISOString(),
    };
  }

  private buildCursorQuery(
    cursorData: CursorData,
    sort: string
  ): FilterQuery<IListingDocument> {
    const { id, createdAt, price } = cursorData;

    switch (sort) {
      case 'oldest':
        return {
          $or: [
            { createdAt: { $gt: new Date(createdAt) } },
            { createdAt: new Date(createdAt), _id: { $gt: new Types.ObjectId(id) } },
          ],
        };
      case 'price_asc':
        return {
          $or: [
            { 'price.amount': { $gt: price } },
            { 'price.amount': price, _id: { $gt: new Types.ObjectId(id) } },
          ],
        };
      case 'price_desc':
        return {
          $or: [
            { 'price.amount': { $lt: price } },
            { 'price.amount': price, _id: { $lt: new Types.ObjectId(id) } },
          ],
        };
      case 'newest':
      default:
        return {
          $or: [
            { createdAt: { $lt: new Date(createdAt) } },
            { createdAt: new Date(createdAt), _id: { $lt: new Types.ObjectId(id) } },
          ],
        };
    }
  }

  private getSortConfig(sort: string): Record<string, 1 | -1> {
    switch (sort) {
      case 'oldest':
        return { createdAt: 1, _id: 1 };
      case 'price_asc':
        return { 'price.amount': 1, _id: 1 };
      case 'price_desc':
        return { 'price.amount': -1, _id: -1 };
      case 'newest':
      default:
        return { 'promotion.isPromoted': -1, createdAt: -1, _id: -1 };
    }
  }

  private async invalidateListingCache(listingId: string): Promise<void> {
    await this.cacheService.del(`${this.CACHE_PREFIX}${listingId}`);
  }

  private async invalidateSellerCache(sellerId: string): Promise<void> {
    await this.cacheService.delPattern(`${this.CACHE_PREFIX}seller:${sellerId}:*`);
  }
}
