// favorites/favorites.service.ts
import { Types } from 'mongoose';
import { ListingFavorite, IListingFavoriteDocument } from './favorites.model.js';
import { Listing } from '../listings.model.js';
import { ListingResponse, ListingStatus, ModerationStatus } from '../listings.types.js';
import { CacheService } from '../../../shared/cache/cache.service.js';
import { AppError } from '../../../shared/errors/app-error.js';

export interface FavoriteResponse {
  id: string;
  listingId: string;
  listing?: ListingResponse;
  createdAt: string;
}

export interface PaginatedFavoritesResponse {
  data: FavoriteResponse[];
  pagination: {
    total: number;
    hasMore: boolean;
    offset: number;
    limit: number;
  };
}

export class FavoritesService {
  private readonly CACHE_TTL = 300; // 5 minutes
  private readonly CACHE_PREFIX = 'favorites:';

  constructor(private readonly cacheService: CacheService) {}

  // ==================== ADD FAVORITE ====================
  async addFavorite(userId: string, listingId: string): Promise<FavoriteResponse> {
    // Check if listing exists and is active
    const listing = await Listing.findOne({
      _id: new Types.ObjectId(listingId),
      status: ListingStatus.ACTIVE,
      moderationStatus: ModerationStatus.APPROVED,
    });

    if (!listing) {
      throw new AppError('Listing not found or not available', 404);
    }

    // Check if user is the owner
    if (listing.sellerId.toString() === userId) {
      throw new AppError('Cannot favorite your own listing', 400);
    }

    // Check if already favorited
    const existing = await ListingFavorite.findOne({
      userId: new Types.ObjectId(userId),
      listingId: new Types.ObjectId(listingId),
    });

    if (existing) {
      throw new AppError('Listing already in favorites', 400);
    }

    // Create favorite
    const favorite = new ListingFavorite({
      userId: new Types.ObjectId(userId),
      listingId: new Types.ObjectId(listingId),
    });

    await favorite.save();

    // Increment listing favorites count
    await listing.incrementFavorites(1);

    // Invalidate cache
    await this.invalidateUserCache(userId);

    return {
      id: favorite._id.toString(),
      listingId: favorite.listingId.toString(),
      createdAt: favorite.createdAt.toISOString(),
    };
  }

  // ==================== REMOVE FAVORITE ====================
  async removeFavorite(userId: string, listingId: string): Promise<void> {
    const favorite = await ListingFavorite.findOneAndDelete({
      userId: new Types.ObjectId(userId),
      listingId: new Types.ObjectId(listingId),
    });

    if (!favorite) {
      throw new AppError('Favorite not found', 404);
    }

    // Decrement listing favorites count
    const listing = await Listing.findById(listingId);
    if (listing) {
      await listing.incrementFavorites(-1);
    }

    // Invalidate cache
    await this.invalidateUserCache(userId);
  }

  // ==================== GET USER FAVORITES ====================
  async getUserFavorites(
    userId: string,
    limit = 20,
    offset = 0
  ): Promise<PaginatedFavoritesResponse> {
    // Try cache for first page
    if (offset === 0) {
      const cacheKey = `${this.CACHE_PREFIX}user:${userId}:page:0`;
      const cached = await this.cacheService.get<PaginatedFavoritesResponse>(cacheKey);
      if (cached) {
        return cached;
      }
    }

    // Get favorites with populated listings
    const favorites = await ListingFavorite.findByUser(userId, limit + 1, offset);
    const total = await ListingFavorite.countByUser(userId);

    const hasMore = favorites.length > limit;
    const data = hasMore ? favorites.slice(0, limit) : favorites;

    const response: PaginatedFavoritesResponse = {
      data: data.map((fav) => this.toResponse(fav)),
      pagination: {
        total,
        hasMore,
        offset,
        limit,
      },
    };

    // Cache first page
    if (offset === 0) {
      const cacheKey = `${this.CACHE_PREFIX}user:${userId}:page:0`;
      await this.cacheService.set(cacheKey, response, this.CACHE_TTL);
    }

    return response;
  }

  // ==================== CHECK IF FAVORITED ====================
  async isFavorited(userId: string, listingId: string): Promise<boolean> {
    const cacheKey = `${this.CACHE_PREFIX}check:${userId}:${listingId}`;
    const cached = await this.cacheService.get<boolean>(cacheKey);

    if (cached !== null) {
      return cached;
    }

    const result = await ListingFavorite.isFavorited(userId, listingId);
    await this.cacheService.set(cacheKey, result, this.CACHE_TTL);

    return result;
  }

  // ==================== GET FAVORITED IDS ====================
  async getFavoritedIds(userId: string, listingIds: string[]): Promise<Set<string>> {
    if (listingIds.length === 0) {
      return new Set();
    }

    const favorites = await ListingFavorite.find({
      userId: new Types.ObjectId(userId),
      listingId: { $in: listingIds.map((id) => new Types.ObjectId(id)) },
    }).select('listingId');

    return new Set(favorites.map((f) => f.listingId.toString()));
  }

  // ==================== GET FAVORITES COUNT ====================
  async getFavoritesCount(userId: string): Promise<number> {
    const cacheKey = `${this.CACHE_PREFIX}count:${userId}`;
    const cached = await this.cacheService.get<number>(cacheKey);

    if (cached !== null) {
      return cached;
    }

    const count = await ListingFavorite.countByUser(userId);
    await this.cacheService.set(cacheKey, count, this.CACHE_TTL);

    return count;
  }

  // ==================== HELPERS ====================
  private toResponse(favorite: IListingFavoriteDocument): FavoriteResponse {
    const listing = (favorite as IListingFavoriteDocument & { listing?: Record<string, unknown> })
      .listing;

    const response: FavoriteResponse = {
      id: favorite._id.toString(),
      listingId: favorite.listingId.toString(),
      createdAt: favorite.createdAt.toISOString(),
    };

    if (listing) {
      response.listing = this.listingToResponse(listing);
    }

    return response;
  }

  private listingToResponse(listing: Record<string, unknown>): ListingResponse {
    const seller = listing.sellerId as Record<string, unknown> | undefined;

    return {
      id: (listing._id as Types.ObjectId).toString(),
      sellerId: seller?._id?.toString() || (listing.sellerId as Types.ObjectId)?.toString(),
      seller: seller
        ? {
            id: (seller._id as Types.ObjectId).toString(),
            username: seller.username as string,
            avatar: seller.avatar as string | undefined,
            isVerified: (seller.isVerified as boolean) || false,
          }
        : undefined,
      category: listing.category as ListingResponse['category'],
      title: listing.title as string,
      description: listing.description as string,
      price: listing.price as ListingResponse['price'],
      media: (listing.media as ListingResponse['media']) || [],
      location: {
        city: (listing.location as Record<string, unknown>)?.city as string,
        district: (listing.location as Record<string, unknown>)?.district as string | undefined,
        neighborhood: (listing.location as Record<string, unknown>)?.neighborhood as
          | string
          | undefined,
      },
      attributes:
        listing.attributes instanceof Map
          ? Object.fromEntries(listing.attributes)
          : (listing.attributes as Record<string, unknown>) || {},
      stats: (listing.stats as ListingResponse['stats']) || {
        viewsCount: 0,
        favoritesCount: 0,
        messagesCount: 0,
      },
      promotion: (listing.promotion as ListingResponse['promotion']) || { isPromoted: false },
      status: listing.status as ListingStatus,
      isFavorited: true,
      expiresAt: (listing.expiresAt as Date)?.toISOString(),
      createdAt: (listing.createdAt as Date)?.toISOString() || new Date().toISOString(),
      updatedAt: (listing.updatedAt as Date)?.toISOString() || new Date().toISOString(),
    };
  }

  private async invalidateUserCache(userId: string): Promise<void> {
    await this.cacheService.delPattern(`${this.CACHE_PREFIX}user:${userId}:*`);
    await this.cacheService.delPattern(`${this.CACHE_PREFIX}check:${userId}:*`);
    await this.cacheService.del(`${this.CACHE_PREFIX}count:${userId}`);
  }
}
